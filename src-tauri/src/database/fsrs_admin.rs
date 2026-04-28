use super::*;

impl Database {
    pub fn get_fsrs_status(&self) -> AppResult<FsrsStatus> {
        let conn = self.connection()?;
        fsrs_status_from_conn(&conn)
    }

    pub fn optimize_fsrs_parameters(&self) -> AppResult<FsrsOptimizationResult> {
        let conn = self.connection()?;
        let dataset = load_fsrs_dataset(&conn)?;
        if dataset.fsrs_item_count == 0 {
            return Err(AppError::Validation(
                "至少需要一条跨天复习记录，才能开始优化 FSRS 参数。".into(),
            ));
        }

        let settings = self.get_settings()?;
        let relearning_steps = parse_interval_series(&settings.relearning_steps)?;
        let strategy = if dataset.items.len() < 8 {
            "default_fallback"
        } else if dataset.items.len() < 64 {
            "initialized_only"
        } else {
            "trained"
        };

        if strategy == "default_fallback" {
            clear_fsrs_optimization_state(&conn, true)?;
            let evaluation = evaluate_fsrs_with_parameters(
                &conn,
                None,
                dataset.review_log_count,
                dataset.fsrs_item_count,
                dataset.long_term_review_count,
            )?;
            persist_fsrs_evaluation(&conn, &evaluation)?;
            return Ok(FsrsOptimizationResult {
                status: fsrs_status_from_conn(&conn)?,
                strategy: strategy.into(),
                parameters: DEFAULT_PARAMETERS.to_vec(),
            });
        }

        let trainer = FSRS::new(Some(&[]))?;
        let parameters = trainer.compute_parameters(ComputeParametersInput {
            train_set: dataset.items.clone(),
            enable_short_term: true,
            num_relearning_steps: Some(relearning_steps.len().max(1)),
            progress: None,
        })?;
        persist_optimized_fsrs_parameters(&conn, &parameters)?;
        let evaluation = evaluate_fsrs_with_parameters(
            &conn,
            Some(&parameters),
            dataset.review_log_count,
            dataset.fsrs_item_count,
            dataset.long_term_review_count,
        )?;
        persist_fsrs_evaluation(&conn, &evaluation)?;

        Ok(FsrsOptimizationResult {
            status: fsrs_status_from_conn(&conn)?,
            strategy: strategy.into(),
            parameters,
        })
    }

    pub fn evaluate_fsrs_parameters(&self) -> AppResult<FsrsEvaluation> {
        let conn = self.connection()?;
        let dataset = load_fsrs_dataset(&conn)?;
        if dataset.fsrs_item_count == 0 {
            return Err(AppError::Validation(
                "至少需要一条跨天复习记录，才能评估 FSRS 参数。".into(),
            ));
        }

        let parameters = load_optimized_fsrs_parameters(&conn)?;
        let evaluation = evaluate_fsrs_with_parameters(
            &conn,
            parameters.as_deref(),
            dataset.review_log_count,
            dataset.fsrs_item_count,
            dataset.long_term_review_count,
        )?;
        persist_fsrs_evaluation(&conn, &evaluation)?;
        Ok(evaluation)
    }

    pub fn reset_fsrs_parameters(&self) -> AppResult<FsrsStatus> {
        let conn = self.connection()?;
        clear_fsrs_optimization_state(&conn, true)?;
        fsrs_status_from_conn(&conn)
    }
}

#[derive(Debug, Default)]
struct FsrsDatasetSummary {
    review_log_count: i64,
    fsrs_item_count: i64,
    long_term_review_count: i64,
    items: Vec<FSRSItem>,
}

pub(super) fn active_fsrs_instance_from_tx(tx: &Transaction<'_>) -> AppResult<FSRS> {
    let parameters = tx
        .query_row(
            "SELECT fsrs_parameters_json FROM app_settings WHERE id = 1",
            [],
            |row| row.get::<_, Option<String>>(0),
        )
        .map_err(AppError::from)
        .and_then(parse_fsrs_parameters_json)?;
    fsrs_instance_with_parameters(parameters.as_deref())
}

pub(super) fn active_fsrs_decay_from_conn(conn: &Connection) -> AppResult<f32> {
    let parameters = load_optimized_fsrs_parameters(conn)?;
    Ok(parameters
        .as_deref()
        .and_then(|items| items.last().copied())
        .unwrap_or(FSRS6_DEFAULT_DECAY))
}

fn load_optimized_fsrs_parameters(conn: &Connection) -> AppResult<Option<Vec<f32>>> {
    let raw = conn.query_row(
        "SELECT fsrs_parameters_json FROM app_settings WHERE id = 1",
        [],
        |row| row.get::<_, Option<String>>(0),
    )?;
    parse_fsrs_parameters_json(raw)
}

fn parse_fsrs_parameters_json(raw: Option<String>) -> AppResult<Option<Vec<f32>>> {
    raw.filter(|value| !value.trim().is_empty())
        .map(|value| serde_json::from_str::<Vec<f32>>(&value).map_err(AppError::from))
        .transpose()
}

fn fsrs_instance_with_parameters(parameters: Option<&[f32]>) -> AppResult<FSRS> {
    match parameters {
        Some(parameters) => FSRS::new(Some(parameters)).map_err(Into::into),
        None => FSRS::new(Some(&[])).map_err(Into::into),
    }
}

fn fsrs_status_from_conn(conn: &Connection) -> AppResult<FsrsStatus> {
    conn.query_row(
        r#"
        SELECT
            fsrs_parameters_json,
            fsrs_last_optimized_at,
            fsrs_last_evaluated_at,
            fsrs_last_review_log_count,
            fsrs_last_fsrs_item_count,
            fsrs_last_long_term_review_count,
            fsrs_last_active_log_loss,
            fsrs_last_active_rmse_bins,
            fsrs_last_default_log_loss,
            fsrs_last_default_rmse_bins
        FROM app_settings
        WHERE id = 1
        "#,
        [],
        |row| {
            let parameters_json: Option<String> = row.get(0)?;
            let has_optimized_parameters = parameters_json
                .as_deref()
                .map(|value| !value.trim().is_empty())
                .unwrap_or(false);
            let last_evaluated_at: Option<String> = row.get(2)?;
            let last_evaluation = if let Some(evaluated_at) = last_evaluated_at {
                Some(FsrsEvaluation {
                    active_parameter_source: if has_optimized_parameters {
                        "optimized".into()
                    } else {
                        "default".into()
                    },
                    review_log_count: row.get::<_, Option<i64>>(3)?.unwrap_or(0),
                    fsrs_item_count: row.get::<_, Option<i64>>(4)?.unwrap_or(0),
                    long_term_review_count: row.get::<_, Option<i64>>(5)?.unwrap_or(0),
                    active_log_loss: row.get(6)?,
                    active_rmse_bins: row.get(7)?,
                    default_log_loss: row.get(8)?,
                    default_rmse_bins: row.get(9)?,
                    evaluated_at,
                })
            } else {
                None
            };

            Ok(FsrsStatus {
                active_parameter_source: if has_optimized_parameters {
                    "optimized".into()
                } else {
                    "default".into()
                },
                has_optimized_parameters,
                last_optimized_at: row.get(1)?,
                last_evaluation,
            })
        },
    )
    .map_err(Into::into)
}

fn load_fsrs_dataset(conn: &Connection) -> AppResult<FsrsDatasetSummary> {
    let mut stmt = conn.prepare(
        r#"
        SELECT
            log.unit_id,
            log.reviewed_at,
            log.self_rating
        FROM review_logs log
        JOIN memory_units mu ON mu.id = log.unit_id
        WHERE mu.unit_type = 'cloze'
        ORDER BY log.unit_id ASC, log.reviewed_at ASC, log.id ASC
        "#,
    )?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, i64>(2)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut summary = FsrsDatasetSummary {
        review_log_count: rows.len() as i64,
        ..FsrsDatasetSummary::default()
    };
    let mut current_unit_id: Option<i64> = None;
    let mut current_history = Vec::new();
    let mut last_reviewed_at = None;

    for (unit_id, reviewed_at_text, self_rating) in rows {
        if current_unit_id != Some(unit_id) {
            current_unit_id = Some(unit_id);
            current_history.clear();
            last_reviewed_at = None;
        }

        let reviewed_at = parse_utc(&reviewed_at_text)?;
        let delta_t = last_reviewed_at
            .map(|previous: DateTime<Utc>| (reviewed_at - previous).num_days().max(0) as u32)
            .unwrap_or(0);
        if delta_t > 0 {
            summary.long_term_review_count += 1;
        }

        let rating = normalize_fsrs_training_rating(self_rating)?;
        current_history.push(FSRSReview { rating, delta_t });
        let item = FSRSItem {
            reviews: current_history.clone(),
        };
        if delta_t > 0 {
            summary.items.push(item);
        }
        last_reviewed_at = Some(reviewed_at);
    }

    summary.fsrs_item_count = summary.items.len() as i64;
    Ok(summary)
}

fn persist_optimized_fsrs_parameters(conn: &Connection, parameters: &[f32]) -> AppResult<()> {
    let serialized = serde_json::to_string(parameters)?;
    conn.execute(
        r#"
        UPDATE app_settings
        SET fsrs_parameters_json = ?,
            fsrs_last_optimized_at = ?
        WHERE id = 1
        "#,
        params![serialized, now_string()],
    )?;
    Ok(())
}

fn evaluate_fsrs_with_parameters(
    conn: &Connection,
    parameters: Option<&[f32]>,
    review_log_count: i64,
    fsrs_item_count: i64,
    long_term_review_count: i64,
) -> AppResult<FsrsEvaluation> {
    let dataset = load_fsrs_dataset(conn)?;
    if dataset.items.is_empty() {
        return Err(AppError::Validation(
            "至少需要一条跨天复习记录，才能评估 FSRS 参数。".into(),
        ));
    }

    let active_model = fsrs_instance_with_parameters(parameters)?;
    let default_model = FSRS::new(Some(&[]))?;
    let active_metrics = active_model.evaluate(dataset.items.clone(), |_| true)?;
    let default_metrics = default_model.evaluate(dataset.items, |_| true)?;

    Ok(FsrsEvaluation {
        active_parameter_source: if parameters.is_some() {
            "optimized".into()
        } else {
            "default".into()
        },
        review_log_count,
        fsrs_item_count,
        long_term_review_count,
        active_log_loss: finite_fsrs_metric(active_metrics.log_loss),
        active_rmse_bins: finite_fsrs_metric(active_metrics.rmse_bins),
        default_log_loss: finite_fsrs_metric(default_metrics.log_loss),
        default_rmse_bins: finite_fsrs_metric(default_metrics.rmse_bins),
        evaluated_at: now_string(),
    })
}

fn persist_fsrs_evaluation(conn: &Connection, evaluation: &FsrsEvaluation) -> AppResult<()> {
    conn.execute(
        r#"
        UPDATE app_settings
        SET fsrs_last_evaluated_at = ?,
            fsrs_last_review_log_count = ?,
            fsrs_last_fsrs_item_count = ?,
            fsrs_last_long_term_review_count = ?,
            fsrs_last_active_log_loss = ?,
            fsrs_last_active_rmse_bins = ?,
            fsrs_last_default_log_loss = ?,
            fsrs_last_default_rmse_bins = ?
        WHERE id = 1
        "#,
        params![
            evaluation.evaluated_at,
            evaluation.review_log_count,
            evaluation.fsrs_item_count,
            evaluation.long_term_review_count,
            evaluation.active_log_loss,
            evaluation.active_rmse_bins,
            evaluation.default_log_loss,
            evaluation.default_rmse_bins
        ],
    )?;
    Ok(())
}

fn clear_fsrs_optimization_state(
    conn: &Connection,
    clear_last_optimized_at: bool,
) -> AppResult<()> {
    let optimized_at = if clear_last_optimized_at {
        "fsrs_last_optimized_at = NULL,"
    } else {
        ""
    };
    conn.execute(
        &format!(
            r#"
            UPDATE app_settings
            SET fsrs_parameters_json = NULL,
                {optimized_at}
                fsrs_last_evaluated_at = NULL,
                fsrs_last_review_log_count = NULL,
                fsrs_last_fsrs_item_count = NULL,
                fsrs_last_long_term_review_count = NULL,
                fsrs_last_active_log_loss = NULL,
                fsrs_last_active_rmse_bins = NULL,
                fsrs_last_default_log_loss = NULL,
                fsrs_last_default_rmse_bins = NULL
            WHERE id = 1
            "#
        ),
        [],
    )?;
    Ok(())
}

fn normalize_fsrs_training_rating(value: i64) -> AppResult<u32> {
    match value {
        1..=4 => Ok(value as u32),
        _ => Err(AppError::Validation(
            "复习日志里存在无效的评分记录，无法训练 FSRS 参数。".into(),
        )),
    }
}

fn finite_fsrs_metric(value: f32) -> Option<f32> {
    value.is_finite().then_some(value)
}
