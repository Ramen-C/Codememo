use super::*;

pub(super) fn validate_non_empty(field_name: &str, value: &str) -> AppResult<()> {
    if value.trim().is_empty() {
        return Err(AppError::Validation(format!("{field_name}不能为空。")));
    }
    Ok(())
}

pub(super) fn now_string() -> String {
    Utc::now().to_rfc3339()
}

pub(super) fn parse_utc(value: &str) -> AppResult<DateTime<Utc>> {
    Ok(DateTime::parse_from_rfc3339(value)?.with_timezone(&Utc))
}

pub(super) fn is_cache_fresh(fetched_at: DateTime<Utc>, max_age_hours: i64) -> bool {
    (Utc::now() - fetched_at) <= Duration::hours(max_age_hours.max(1))
}

pub(super) fn normalized_problem_cache_key(source: ProblemSource, key: &str) -> String {
    match source {
        ProblemSource::Luogu => key.trim().to_ascii_uppercase(),
        ProblemSource::Leetcode => {
            let trimmed = key.trim();
            if let Some(index) = trimmed.find("/problems/") {
                trimmed[index + "/problems/".len()..]
                    .split('/')
                    .next()
                    .unwrap_or_default()
                    .to_string()
            } else {
                trimmed.trim_matches('/').to_string()
            }
        }
    }
}

pub(super) fn settings_from_tx(tx: &Transaction<'_>) -> AppResult<AppSettings> {
    tx.query_row(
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

pub(super) fn to_sql_error(error: AppError) -> rusqlite::Error {
    rusqlite::Error::FromSqlConversionFailure(0, Type::Text, Box::new(error))
}
