use super::*;

impl Database {
    pub fn get_dashboard_stats(&self) -> AppResult<DashboardStats> {
        let conn = self.connection()?;
        let settings = self.get_settings()?;
        let next_day_start = parse_next_day_start(&settings.next_day_start)?;
        let now = now_string();
        let week = (Utc::now() + Duration::days(7)).to_rfc3339();
        let due_now_sql = format!(
            "SELECT COUNT(*) FROM review_cards review_cards JOIN memory_units mu ON mu.id = review_cards.unit_id WHERE mu.unit_type = 'cloze' AND {}",
            due_now_condition("review_cards", next_day_start)
        );
        let upcoming_sql = format!(
            "SELECT COUNT(*) FROM review_cards review_cards JOIN memory_units mu ON mu.id = review_cards.unit_id WHERE mu.unit_type = 'cloze' AND {}",
            upcoming_review_condition("review_cards", next_day_start)
        );
        let reviewed_today_sql = format!(
            "SELECT COUNT(*) FROM review_logs WHERE {} = {}",
            study_day_sql("reviewed_at", next_day_start),
            study_day_sql("?", next_day_start),
        );

        let total_projects: i64 =
            conn.query_row("SELECT COUNT(*) FROM projects", [], |row| row.get(0))?;
        let total_materials: i64 =
            conn.query_row("SELECT COUNT(*) FROM materials", [], |row| row.get(0))?;
        let total_units: i64 = conn.query_row(
            "SELECT COUNT(*) FROM memory_units WHERE unit_type = 'cloze'",
            [],
            |row| row.get(0),
        )?;
        let due_now: i64 = conn.query_row(&due_now_sql, [now.as_str()], |row| row.get(0))?;
        let reviewed_today: i64 =
            conn.query_row(&reviewed_today_sql, [now.as_str()], |row| row.get(0))?;
        let upcoming_this_week: i64 =
            conn.query_row(&upcoming_sql, params![week, now, week], |row| row.get(0))?;

        Ok(DashboardStats {
            total_projects,
            total_materials,
            total_units,
            due_now,
            reviewed_today,
            upcoming_this_week,
        })
    }

    pub fn get_learning_analytics(&self) -> AppResult<LearningAnalytics> {
        let conn = self.connection()?;
        let settings = self.get_settings()?;
        let fsrs_decay = super::fsrs_admin::active_fsrs_decay_from_conn(&conn)?;
        let mut retention_stmt = conn.prepare(
            r#"
            WITH ordered_reviews AS (
                SELECT
                    unit_id,
                    reviewed_at,
                    self_rating,
                    julianday(reviewed_at) - julianday(
                        LAG(reviewed_at) OVER (PARTITION BY unit_id ORDER BY reviewed_at)
                    ) AS elapsed_days
                FROM review_logs
                WHERE unit_id IN (SELECT id FROM memory_units WHERE unit_type = 'cloze')
            ),
            filtered AS (
                SELECT
                    elapsed_days,
                    CASE WHEN self_rating = 1 THEN 0 ELSE 1 END AS retained
                FROM ordered_reviews
                WHERE elapsed_days >= 1.0
            )
            SELECT label, attempts, passed
            FROM (
                SELECT '>=1天总体' AS label, COUNT(*) AS attempts, COALESCE(SUM(retained), 0) AS passed
                FROM filtered
                UNION ALL
                SELECT '1-2天', COUNT(*), COALESCE(SUM(retained), 0)
                FROM filtered
                WHERE elapsed_days >= 1.0 AND elapsed_days < 3.0
                UNION ALL
                SELECT '3-7天', COUNT(*), COALESCE(SUM(retained), 0)
                FROM filtered
                WHERE elapsed_days >= 3.0 AND elapsed_days < 8.0
                UNION ALL
                SELECT '8天以上', COUNT(*), COALESCE(SUM(retained), 0)
                FROM filtered
                WHERE elapsed_days >= 8.0
            )
            "#,
        )?;
        let retention_table = retention_stmt
            .query_map([], |row| {
                let attempts: i64 = row.get(1)?;
                let passed: i64 = row.get(2)?;
                let pass_rate = if attempts > 0 {
                    passed as f32 / attempts as f32
                } else {
                    0.0
                };
                Ok(RetentionBucket {
                    label: row.get(0)?,
                    attempts,
                    passed,
                    pass_rate,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        let now = Utc::now();
        let mut retrievability_stmt = conn.prepare(
            r#"
            SELECT
                mu.id,
                mu.title,
                rc.last_review_at,
                rc.stability,
                rc.difficulty
            FROM memory_units mu
            JOIN review_cards rc ON rc.unit_id = mu.id
            WHERE mu.unit_type = 'cloze'
              AND rc.card_state = 'review'
              AND rc.last_review_at IS NOT NULL
              AND rc.stability IS NOT NULL
              AND rc.difficulty IS NOT NULL
            ORDER BY rc.due_at ASC, mu.updated_at DESC
            "#,
        )?;
        let mut retrievability_values = Vec::new();
        let mut retrievability_chart = retrievability_stmt
            .query_map([], |row| {
                let last_review_at: String = row.get(2)?;
                let reviewed_at = parse_utc(&last_review_at).map_err(to_sql_error)?;
                let days_elapsed =
                    ((now - reviewed_at).num_seconds().max(0) as f32 / 86_400.0).max(0.0);
                let probability = current_retrievability(
                    MemoryState {
                        stability: row.get(3)?,
                        difficulty: row.get(4)?,
                    },
                    days_elapsed,
                    fsrs_decay,
                )
                .clamp(0.0, 1.0);
                retrievability_values.push(probability);
                Ok(RetrievabilityPoint {
                    unit_id: row.get(0)?,
                    title: row.get(1)?,
                    probability,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        retrievability_chart.sort_by(|left, right| left.probability.total_cmp(&right.probability));
        retrievability_chart.truncate(8);

        let mut stability_stmt = conn.prepare(
            r#"
            SELECT rc.stability
            FROM review_cards rc
            JOIN memory_units mu ON mu.id = rc.unit_id
            WHERE mu.unit_type = 'cloze'
              AND rc.stability IS NOT NULL
            "#,
        )?;
        let stability_values = stability_stmt
            .query_map([], |row| row.get::<_, f32>(0))?
            .collect::<Result<Vec<_>, _>>()?;

        let mut difficulty_stmt = conn.prepare(
            r#"
            SELECT rc.difficulty
            FROM review_cards rc
            JOIN memory_units mu ON mu.id = rc.unit_id
            WHERE mu.unit_type = 'cloze'
              AND rc.difficulty IS NOT NULL
            "#,
        )?;
        let difficulty_values = difficulty_stmt
            .query_map([], |row| row.get::<_, f32>(0))?
            .collect::<Result<Vec<_>, _>>()?;

        let mut rating_stmt = conn.prepare(
            r#"
            SELECT log.self_rating
            FROM review_logs log
            JOIN memory_units mu ON mu.id = log.unit_id
            WHERE mu.unit_type = 'cloze'
            "#,
        )?;
        let rating_values = rating_stmt
            .query_map([], |row| row.get::<_, i32>(0))?
            .collect::<Result<Vec<_>, _>>()?;

        let target_retention = settings.desired_retention.clamp(0.0, 1.0);
        let retrievability_below_target_count = retrievability_values
            .iter()
            .filter(|&&value| value < target_retention)
            .count() as i64;

        Ok(LearningAnalytics {
            target_retention,
            retention_table,
            retrievability_chart,
            retrievability_distribution: build_percentage_distribution(&retrievability_values),
            average_retrievability: average_of(&retrievability_values),
            retrievability_below_target_count,
            stability_distribution: build_stability_distribution(&stability_values),
            average_stability_days: average_of(&stability_values),
            difficulty_distribution: build_difficulty_distribution(&difficulty_values),
            average_difficulty: average_of(
                &difficulty_values
                    .iter()
                    .map(|value| normalize_difficulty(*value))
                    .collect::<Vec<_>>(),
            ),
            rating_distribution: build_review_rating_distribution(&rating_values),
        })
    }

    pub fn get_study_activity(&self, year: i32) -> AppResult<StudyActivity> {
        let conn = self.connection()?;
        let settings = self.get_settings()?;
        let next_day_start = parse_next_day_start(&settings.next_day_start)?;
        let review_day_sql = study_day_sql("reviewed_at", next_day_start);
        let review_year_sql = format!("CAST(strftime('%Y', {review_day_sql}) AS INTEGER)");
        let years_query = format!(
            r#"
            SELECT DISTINCT {review_year_sql} AS year
            FROM review_logs
            WHERE reviewed_at IS NOT NULL
            ORDER BY year DESC
            "#
        );
        let mut years_stmt = conn.prepare(&years_query)?;
        let mut available_years = years_stmt
            .query_map([], |row| row.get::<_, i32>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        let current_year = study_day_for_utc(Utc::now(), next_day_start).year();
        if !available_years.contains(&current_year) {
            available_years.push(current_year);
            available_years.sort_by(|left, right| right.cmp(left));
        }

        let points_query = format!(
            r#"
            SELECT
                {review_day_sql} AS review_date,
                COUNT(*) AS review_count
            FROM review_logs
            WHERE {review_year_sql} = ?
            GROUP BY review_date
            ORDER BY review_date ASC
            "#,
        );
        let mut points_stmt = conn.prepare(&points_query)?;
        let points = points_stmt
            .query_map([year], |row| {
                Ok(StudyActivityPoint {
                    date: row.get(0)?,
                    count: row.get(1)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(StudyActivity {
            year,
            available_years,
            points,
        })
    }
}

fn average_of(values: &[f32]) -> Option<f32> {
    if values.is_empty() {
        return None;
    }

    Some(values.iter().sum::<f32>() / values.len() as f32)
}

fn build_percentage_distribution(values: &[f32]) -> Vec<DistributionBucket> {
    let labels = ["0-20%", "20-40%", "40-60%", "60-80%", "80-100%"];
    let mut counts = [0_i64; 5];

    for value in values {
        let index = if *value < 0.2 {
            0
        } else if *value < 0.4 {
            1
        } else if *value < 0.6 {
            2
        } else if *value < 0.8 {
            3
        } else {
            4
        };
        counts[index] += 1;
    }

    labels
        .into_iter()
        .enumerate()
        .map(|(index, label)| DistributionBucket {
            label: label.into(),
            count: counts[index],
        })
        .collect()
}

fn build_stability_distribution(values: &[f32]) -> Vec<DistributionBucket> {
    let labels = ["1天内", "1-3天", "3-7天", "1-4周", "1月以上"];
    let mut counts = [0_i64; 5];

    for value in values {
        let index = if *value < 1.0 {
            0
        } else if *value < 3.0 {
            1
        } else if *value < 7.0 {
            2
        } else if *value < 28.0 {
            3
        } else {
            4
        };
        counts[index] += 1;
    }

    labels
        .into_iter()
        .enumerate()
        .map(|(index, label)| DistributionBucket {
            label: label.into(),
            count: counts[index],
        })
        .collect()
}

fn build_difficulty_distribution(values: &[f32]) -> Vec<DistributionBucket> {
    let normalized = values
        .iter()
        .map(|value| normalize_difficulty(*value))
        .collect::<Vec<_>>();
    build_percentage_distribution(&normalized)
}

fn normalize_difficulty(value: f32) -> f32 {
    (value / 10.0).clamp(0.0, 1.0)
}

fn build_review_rating_distribution(values: &[i32]) -> Vec<DistributionBucket> {
    let labels = ["忘记", "困难", "记得", "简单"];
    let mut counts = [0_i64; 4];

    for value in values {
        match *value {
            1 => counts[0] += 1,
            2 => counts[1] += 1,
            3 => counts[2] += 1,
            4 => counts[3] += 1,
            _ => {}
        }
    }

    labels
        .into_iter()
        .enumerate()
        .map(|(index, label)| DistributionBucket {
            label: label.into(),
            count: counts[index],
        })
        .collect()
}
