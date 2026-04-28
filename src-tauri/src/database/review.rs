use super::*;

impl Database {
    pub fn get_review_queue(&self, limit: usize) -> AppResult<ReviewQueue> {
        let conn = self.connection()?;
        let now = now_string();
        let settings = self.get_settings()?;
        let next_day_start = parse_next_day_start(&settings.next_day_start)?;
        let fsrs_decay = super::fsrs_admin::active_fsrs_decay_from_conn(&conn)?;
        let sql = format!(
            "{} WHERE mu.unit_type = 'cloze' AND {} ORDER BY rc.due_at ASC, mu.updated_at DESC",
            unit_select_sql(false),
            due_now_condition("rc", next_day_start)
        );
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt.query_map([now.as_str()], |row| map_memory_unit_row(row, fsrs_decay))?;
        let due_items = rows.collect::<Result<Vec<_>, _>>()?;

        let mut items = Vec::new();
        let mut new_due_count = 0_i64;
        let mut review_due_count = 0_i64;
        for item in due_items {
            let allow = match item.card_state {
                CardState::New => {
                    if new_due_count < settings.daily_new_limit {
                        new_due_count += 1;
                        true
                    } else {
                        false
                    }
                }
                CardState::Learning | CardState::Review => {
                    if review_due_count < settings.daily_review_limit {
                        review_due_count += 1;
                        true
                    } else {
                        false
                    }
                }
            };
            if allow {
                items.push(item);
            }
            if items.len() >= limit {
                break;
            }
        }

        Ok(ReviewQueue {
            total_due: items.len() as i64,
            items,
            new_due_count,
            review_due_count,
        })
    }

    pub fn submit_review(&self, submission: ReviewSubmission) -> AppResult<ReviewOutcome> {
        let mut conn = self.connection()?;
        let tx = conn.transaction()?;

        let card: ReviewCardRow = tx
            .query_row(
                r#"
                SELECT unit_id, due_at, last_review_at, stability, difficulty, reps, lapses, desired_retention
                       , card_state, learning_step
                FROM review_cards
                WHERE unit_id = ?
                "#,
                [submission.unit_id],
                |row| {
                    Ok(ReviewCardRow {
                        unit_id: row.get(0)?,
                        last_review_at: row.get(2)?,
                        stability: row.get(3)?,
                        difficulty: row.get(4)?,
                        reps: row.get(5)?,
                        lapses: row.get(6)?,
                        desired_retention: row.get(7)?,
                        card_state: CardState::from_db_value(&row.get::<_, String>(8)?),
                        learning_step: row.get(9)?,
                    })
                },
            )
            .optional()?
            .ok_or_else(|| AppError::Validation("未找到对应的复习卡片。".into()))?;

        let suggested_rating = suggest_rating(&submission);
        let applied_rating = submission.self_rating;
        let now = Utc::now();
        let settings = settings_from_tx(&tx)?;
        let next_day_start = parse_next_day_start(&settings.next_day_start)?;
        let learning_steps = parse_interval_series(&settings.learning_steps)?;
        let relearning_steps = parse_interval_series(&settings.relearning_steps)?;
        let elapsed_days = card
            .last_review_at
            .as_deref()
            .map(parse_utc)
            .transpose()?
            .map(|last_review| (now - last_review).num_days().max(0) as u32)
            .unwrap_or(0);

        let previous_state = match (card.stability, card.difficulty) {
            (Some(stability), Some(difficulty)) => Some(MemoryState {
                stability,
                difficulty,
            }),
            _ => None,
        };

        let fsrs = super::fsrs_admin::active_fsrs_instance_from_tx(&tx)?;
        let next_states = fsrs.next_states(previous_state, card.desired_retention, elapsed_days)?;
        let in_relearning = previous_state.is_some();
        let step_sequence = if in_relearning && !relearning_steps.is_empty() {
            &relearning_steps
        } else {
            &learning_steps
        };

        let (
            next_due,
            next_stability,
            next_difficulty,
            next_lapses,
            next_card_state,
            next_learning_step,
        ) = match card.card_state {
            CardState::New | CardState::Learning => match applied_rating {
                ReviewRating::Again => (
                    now + first_step_duration(step_sequence)?,
                    card.stability,
                    card.difficulty,
                    card.lapses,
                    CardState::Learning,
                    0,
                ),
                ReviewRating::Hard => (
                    now + current_step_duration(step_sequence, card.learning_step as usize)?,
                    card.stability,
                    card.difficulty,
                    card.lapses,
                    CardState::Learning,
                    card.learning_step,
                ),
                ReviewRating::Good => {
                    let next_step_index = card.learning_step as usize + 1;
                    if next_step_index < step_sequence.len() {
                        (
                            now + step_sequence[next_step_index],
                            card.stability,
                            card.difficulty,
                            card.lapses,
                            CardState::Learning,
                            next_step_index as i64,
                        )
                    } else {
                        let next_state = next_states.good;
                        (
                            schedule_review_datetime(now, next_state.interval),
                            Some(next_state.memory.stability),
                            Some(next_state.memory.difficulty),
                            card.lapses,
                            CardState::Review,
                            0,
                        )
                    }
                }
                ReviewRating::Easy => {
                    let next_state = next_states.easy;
                    (
                        schedule_review_datetime(now, next_state.interval),
                        Some(next_state.memory.stability),
                        Some(next_state.memory.difficulty),
                        card.lapses,
                        CardState::Review,
                        0,
                    )
                }
            },
            CardState::Review => {
                if applied_rating == ReviewRating::Again {
                    let next_state = next_states.again;
                    if relearning_steps.is_empty() {
                        (
                            schedule_review_datetime(now, next_state.interval),
                            Some(next_state.memory.stability),
                            Some(next_state.memory.difficulty),
                            card.lapses + 1,
                            CardState::Review,
                            0,
                        )
                    } else {
                        (
                            now + relearning_steps[0],
                            Some(next_state.memory.stability),
                            Some(next_state.memory.difficulty),
                            card.lapses + 1,
                            CardState::Learning,
                            0,
                        )
                    }
                } else {
                    let next_state = match applied_rating {
                        ReviewRating::Hard => next_states.hard,
                        ReviewRating::Good => next_states.good,
                        ReviewRating::Easy => next_states.easy,
                        ReviewRating::Again => unreachable!(),
                    };
                    (
                        schedule_review_datetime(now, next_state.interval),
                        Some(next_state.memory.stability),
                        Some(next_state.memory.difficulty),
                        card.lapses,
                        CardState::Review,
                        0,
                    )
                }
            }
        };

        let now_text = now.to_rfc3339();
        tx.execute(
            r#"
            UPDATE review_cards
            SET due_at = ?,
                last_review_at = ?,
                stability = ?,
                difficulty = ?,
                reps = ?,
                lapses = ?,
                card_state = ?,
                learning_step = ?
            WHERE unit_id = ?
            "#,
            params![
                next_due.to_rfc3339(),
                now_text,
                next_stability,
                next_difficulty,
                card.reps + 1,
                next_lapses,
                next_card_state.as_db_value(),
                next_learning_step,
                card.unit_id
            ],
        )?;
        tx.execute(
            "UPDATE memory_units SET updated_at = ? WHERE id = ?",
            params![now.to_rfc3339(), submission.unit_id],
        )?;
        tx.execute(
            r#"
            INSERT INTO review_logs (
                unit_id,
                reviewed_at,
                self_rating,
                mapped_rating,
                is_correct,
                hint_count,
                edit_count,
                answer_revealed,
                elapsed_seconds
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#,
            params![
                submission.unit_id,
                now.to_rfc3339(),
                submission.self_rating.score(),
                suggested_rating.score(),
                i64::from(submission.is_correct),
                submission.hint_count,
                submission.edit_count,
                i64::from(submission.answer_revealed),
                submission.elapsed_seconds
            ],
        )?;
        tx.commit()?;

        let remaining_due_count = self.get_review_queue(100)?.total_due;
        let next_due_label = match next_card_state {
            CardState::New | CardState::Learning => {
                format!("将在 {} 再次出现", format_interval(next_due - now))
            }
            CardState::Review => format!(
                "预计于 {} 再次到期",
                format_review_due_date(next_due, next_day_start)
            ),
        };
        Ok(ReviewOutcome {
            suggested_rating,
            applied_rating,
            next_due_at: next_due.to_rfc3339(),
            next_due_label,
            remaining_due_count,
            scheduled_state: next_card_state,
        })
    }
}
