use super::*;

fn normalize_interval_spec(value: &str) -> String {
    value.trim().to_ascii_lowercase().replace(' ', "")
}

pub(super) fn normalize_interval_series(value: &str) -> String {
    value
        .split_whitespace()
        .map(normalize_interval_spec)
        .filter(|item| !item.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
}

fn parse_interval_spec(value: &str) -> AppResult<Duration> {
    let normalized = normalize_interval_spec(value);
    let split_at = normalized
        .chars()
        .position(|ch| !ch.is_ascii_digit())
        .ok_or_else(|| {
            AppError::Validation("间隔格式必须包含单位，例如 1m、10m、1h、2d。".into())
        })?;
    let (number_text, unit) = normalized.split_at(split_at);
    if number_text.is_empty() || unit.is_empty() {
        return Err(AppError::Validation(
            "间隔格式必须包含数字和单位，例如 1m、10m、1h、2d。".into(),
        ));
    }
    let value = number_text
        .parse::<i64>()
        .map_err(|_| AppError::Validation("间隔时间的数字部分无效。".into()))?;
    if value <= 0 {
        return Err(AppError::Validation("间隔时间必须大于 0。".into()));
    }

    let duration = match unit {
        "s" => Duration::seconds(value),
        "m" => Duration::minutes(value),
        "h" => Duration::hours(value),
        "d" => Duration::days(value),
        _ => {
            return Err(AppError::Validation(
                "暂只支持 s、m、h、d 四种间隔单位。".into(),
            ));
        }
    };
    Ok(duration)
}

pub(super) fn parse_interval_series(value: &str) -> AppResult<Vec<Duration>> {
    let normalized = normalize_interval_series(value);
    if normalized.is_empty() {
        return Ok(vec![]);
    }

    normalized
        .split_whitespace()
        .map(parse_interval_spec)
        .collect()
}

pub(super) fn first_step_duration(steps: &[Duration]) -> AppResult<Duration> {
    steps
        .first()
        .copied()
        .ok_or_else(|| AppError::Validation("当前设置缺少至少一个有效的学习间隔。".into()))
}

pub(super) fn current_step_duration(
    steps: &[Duration],
    learning_step: usize,
) -> AppResult<Duration> {
    if steps.is_empty() {
        return Err(AppError::Validation(
            "当前设置缺少至少一个有效的学习间隔。".into(),
        ));
    }

    Ok(steps
        .get(learning_step)
        .copied()
        .unwrap_or_else(|| *steps.last().expect("non-empty checked above")))
}

pub(super) fn validate_desired_retention(value: f32) -> AppResult<()> {
    if !(0.7..=0.99).contains(&value) {
        return Err(AppError::Validation(
            "目标记忆保留率需要介于 0.70 到 0.99 之间。".into(),
        ));
    }
    Ok(())
}

pub(super) fn parse_next_day_start(value: &str) -> AppResult<NaiveTime> {
    NaiveTime::parse_from_str(value.trim(), "%H:%M").map_err(|_| {
        AppError::Validation("次日起点需要使用 24 小时制 HH:mm 格式，例如 04:00。".into())
    })
}

pub(super) fn normalize_next_day_start(value: &str) -> AppResult<String> {
    Ok(parse_next_day_start(value)?.format("%H:%M").to_string())
}

pub(super) fn validate_analysis_settings(default_gap_limit: i64) -> AppResult<()> {
    if !(1..=3).contains(&default_gap_limit) {
        return Err(AppError::Validation(
            "默认空位数上限必须在 1 到 3 之间。".into(),
        ));
    }
    Ok(())
}

pub(super) fn schedule_review_datetime(now: DateTime<Utc>, interval_days: f32) -> DateTime<Utc> {
    let whole_days = interval_days.max(1.0).round() as i64;
    now + Duration::days(whole_days.max(1))
}

pub(super) fn study_day_sql(expr: &str, next_day_start: NaiveTime) -> String {
    let total_minutes = i64::from(next_day_start.hour()) * 60 + i64::from(next_day_start.minute());
    if total_minutes == 0 {
        return format!("date({expr}, 'localtime')");
    }

    let hours = total_minutes / 60;
    let minutes = total_minutes % 60;
    match (hours, minutes) {
        (0, minutes) => format!("date({expr}, 'localtime', '-{minutes} minutes')"),
        (hours, 0) => format!("date({expr}, 'localtime', '-{hours} hours')"),
        (hours, minutes) => {
            format!("date({expr}, 'localtime', '-{hours} hours', '-{minutes} minutes')")
        }
    }
}

pub(super) fn study_day_for_local(value: DateTime<Local>, next_day_start: NaiveTime) -> NaiveDate {
    let offset_minutes = i64::from(next_day_start.hour()) * 60 + i64::from(next_day_start.minute());
    (value - Duration::minutes(offset_minutes)).date_naive()
}

pub(super) fn study_day_for_utc(value: DateTime<Utc>, next_day_start: NaiveTime) -> NaiveDate {
    study_day_for_local(value.with_timezone(&Local), next_day_start)
}

pub(super) fn due_now_condition(alias: &str, next_day_start: NaiveTime) -> String {
    let due_day_sql = study_day_sql(&format!("{alias}.due_at"), next_day_start);
    let current_day_sql = study_day_sql("'now'", next_day_start);
    format!(
        "(({alias}.card_state = 'review' AND {due_day_sql} <= {current_day_sql}) OR ({alias}.card_state != 'review' AND {alias}.due_at <= ?))"
    )
}

pub(super) fn upcoming_review_condition(alias: &str, next_day_start: NaiveTime) -> String {
    let due_day_sql = study_day_sql(&format!("{alias}.due_at"), next_day_start);
    let current_day_sql = study_day_sql("'now'", next_day_start);
    let week_day_sql = study_day_sql("?", next_day_start);
    format!(
        "(({alias}.card_state = 'review' AND {due_day_sql} > {current_day_sql} AND {due_day_sql} <= {week_day_sql}) OR ({alias}.card_state != 'review' AND {alias}.due_at > ? AND {alias}.due_at <= ?))"
    )
}

pub(super) fn format_review_due_date(value: DateTime<Utc>, next_day_start: NaiveTime) -> String {
    study_day_for_utc(value, next_day_start)
        .format("%Y-%m-%d")
        .to_string()
}

pub(super) fn format_interval(duration: Duration) -> String {
    if duration.num_days() >= 1 {
        format!("{} 天后", duration.num_days())
    } else if duration.num_hours() >= 1 {
        format!("{} 小时后", duration.num_hours())
    } else if duration.num_minutes() >= 1 {
        format!("{} 分钟后", duration.num_minutes())
    } else {
        format!("{} 秒后", duration.num_seconds().max(1))
    }
}

pub(super) fn suggest_rating(submission: &ReviewSubmission) -> ReviewRating {
    let total_count = submission.total_count.max(0);
    let matched_count = submission.matched_count.clamp(0, total_count.max(submission.matched_count));
    let match_ratio = if total_count > 0 {
        matched_count as f32 / total_count as f32
    } else if submission.is_correct {
        1.0
    } else {
        0.0
    };
    let nearly_remembered = total_count > 0 && match_ratio >= (2.0 / 3.0);
    let partially_remembered = total_count > 0 && match_ratio >= 0.5;

    if !submission.is_correct && !partially_remembered {
        return ReviewRating::Again;
    }

    let mut score = if submission.is_correct {
        3
    } else if nearly_remembered {
        3
    } else {
        2
    };

    if submission.is_correct
        && submission.hint_count == 0
        && submission.edit_count <= 1
        && submission.elapsed_seconds <= 60
    {
        score = 4;
    }

    if submission.hint_count > 0 {
        score = score.min(if submission.is_correct { 3 } else { 2 });
    }

    if submission.elapsed_seconds >= 300 {
        score = score.min(2);
    } else if submission.elapsed_seconds >= 180 {
        score = score.min(if submission.is_correct { 3 } else { 2 });
    }

    if submission.edit_count >= 10 {
        score = score.min(2);
    } else if submission.edit_count >= 5 {
        score = score.min(if submission.is_correct { 3 } else { 2 });
    }

    ReviewRating::from_score(score)
}
