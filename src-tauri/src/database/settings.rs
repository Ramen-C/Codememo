use super::*;

impl Database {
    pub fn get_settings(&self) -> AppResult<AppSettings> {
        let conn = self.connection()?;
        conn.query_row(
            r#"
            SELECT
                daily_new_limit,
                daily_review_limit,
                next_day_start,
                learning_steps,
                relearning_steps,
                desired_retention,
                cache_ttl_hours,
                prefer_cache,
                auto_open_draft_after_analysis,
                default_gap_limit
            FROM app_settings
            WHERE id = 1
            "#,
            [],
            |row| {
                Ok(AppSettings {
                    daily_new_limit: row.get(0)?,
                    daily_review_limit: row.get(1)?,
                    next_day_start: row.get(2)?,
                    learning_steps: row.get(3)?,
                    relearning_steps: row.get(4)?,
                    desired_retention: row.get(5)?,
                    cache_ttl_hours: row.get(6)?,
                    prefer_cache: row.get::<_, i64>(7)? != 0,
                    auto_open_draft_after_analysis: row.get::<_, i64>(8)? != 0,
                    default_gap_limit: row.get(9)?,
                })
            },
        )
        .map_err(Into::into)
    }

    pub fn update_settings(&self, input: UpdateSettingsInput) -> AppResult<AppSettings> {
        if input.daily_new_limit < 0 || input.daily_review_limit < 0 {
            return Err(AppError::Validation(
                "每日新卡上限和每日复习上限不能为负数。".into(),
            ));
        }
        let normalized_next_day_start = normalize_next_day_start(&input.next_day_start)?;
        let normalized_learning_steps = normalize_interval_series(&input.learning_steps);
        let normalized_relearning_steps = normalize_interval_series(&input.relearning_steps);
        if parse_interval_series(&normalized_learning_steps)?.is_empty() {
            return Err(AppError::Validation(
                "初学间隔至少需要填写一个有效间隔。".into(),
            ));
        }
        parse_interval_series(&normalized_relearning_steps)?;
        validate_desired_retention(input.desired_retention)?;
        validate_analysis_settings(input.default_gap_limit)?;
        if input.cache_ttl_hours <= 0 {
            return Err(AppError::Validation(
                "题面缓存有效期必须大于 0 小时。".into(),
            ));
        }

        let conn = self.connection()?;
        conn.execute(
            r#"
            UPDATE app_settings
            SET daily_new_limit = ?,
                daily_review_limit = ?,
                next_day_start = ?,
                learning_steps = ?,
                relearning_steps = ?,
                desired_retention = ?,
                cache_ttl_hours = ?,
                prefer_cache = ?,
                auto_open_draft_after_analysis = ?,
                default_gap_limit = ?
            WHERE id = 1
            "#,
            params![
                input.daily_new_limit,
                input.daily_review_limit,
                normalized_next_day_start,
                normalized_learning_steps,
                normalized_relearning_steps,
                input.desired_retention,
                input.cache_ttl_hours,
                i64::from(input.prefer_cache),
                i64::from(input.auto_open_draft_after_analysis),
                input.default_gap_limit,
            ],
        )?;
        conn.execute(
            "UPDATE review_cards SET desired_retention = ?",
            [input.desired_retention],
        )?;
        self.get_settings()
    }
}
