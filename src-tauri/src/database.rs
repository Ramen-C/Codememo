use std::path::PathBuf;

use crate::analysis::{generate_cloze_drafts, AnalysisConfig};
use crate::imports::{
    capabilities_for, fetch_problem_detail as fetch_problem_detail_remote,
    list_collection_problems as list_collection_problems_remote,
    list_collections as list_collections_remote, ProblemSource,
};
use chrono::{DateTime, Datelike, Duration, Local, NaiveDate, NaiveTime, Timelike, Utc};
use fsrs::{
    current_retrievability, ComputeParametersInput, FSRSItem, FSRSReview, MemoryState,
    DEFAULT_PARAMETERS, FSRS, FSRS6_DEFAULT_DECAY,
};
use rusqlite::{params, types::Type, Connection, OptionalExtension, Row, Transaction};

use crate::error::{AppError, AppResult};
use crate::models::{
    AnalyzeMaterialInput, AppSettings, CardState, ClozeGap, CreateMaterialFromProblemInput,
    CreateMaterialInput, CreateMemoryUnitInput, CreateProjectInput, DashboardStats,
    DistributionBucket, FsrsEvaluation, FsrsOptimizationResult, FsrsStatus,
    GeneratedClozeDraftBatch, ImportCacheClearResult, ImportCollection, LearningAnalytics,
    Material, MemoryUnit, ProblemBrief, ProblemDetail, ProjectSummary, RetentionBucket,
    RetrievabilityPoint, ReviewOutcome, ReviewQueue, ReviewRating, ReviewSubmission, StudyActivity,
    StudyActivityPoint, UnitType, UpdateMaterialInput, UpdateMemoryUnitInput, UpdateProjectInput,
    UpdateSettingsInput,
};

mod analysis_bridge;
mod content;
mod fsrs_admin;
mod maintenance;
mod mapping;
mod review;
mod schema;
mod settings;
mod shared;
mod sources;
mod stats;
mod time_utils;
mod units;

use mapping::{map_memory_unit_row, unit_select_sql, ReviewCardRow};
use shared::{
    is_cache_fresh, normalized_problem_cache_key, now_string, parse_utc, settings_from_tx,
    to_sql_error, validate_non_empty,
};
use time_utils::{
    current_step_duration, due_now_condition, first_step_duration, format_interval,
    format_review_due_date, normalize_interval_series, normalize_next_day_start,
    parse_interval_series, parse_next_day_start, schedule_review_datetime, study_day_for_utc,
    study_day_sql, suggest_rating, upcoming_review_condition, validate_analysis_settings,
    validate_desired_retention,
};

#[derive(Debug, Clone)]
pub struct Database {
    path: PathBuf,
}

impl Database {
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }

    fn connection(&self) -> AppResult<Connection> {
        let conn = Connection::open(&self.path)?;
        conn.pragma_update(None, "foreign_keys", true)?;
        Ok(conn)
    }
}

#[cfg(test)]
mod tests {
    use std::{
        path::PathBuf,
        sync::atomic::{AtomicU64, Ordering},
        time::{SystemTime, UNIX_EPOCH},
    };

    use super::{format_review_due_date, parse_next_day_start, suggest_rating, Database};
    use crate::{
        error::AppResult,
        models::{
            AnalyzeMaterialInput, ClozeGap, CreateMaterialInput, CreateMemoryUnitInput,
            CreateProjectInput, ReviewRating, ReviewSubmission, UpdateMemoryUnitInput,
        },
    };
    use chrono::{Datelike, Duration, Local, TimeZone, Utc};
    use fsrs::FSRS;
    use rusqlite::params;

    struct TestDatabase {
        db: Database,
        path: PathBuf,
    }

    impl TestDatabase {
        fn new() -> Self {
            static COUNTER: AtomicU64 = AtomicU64::new(0);

            let unique = COUNTER.fetch_add(1, Ordering::Relaxed);
            let timestamp = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .expect("system clock should be after unix epoch")
                .as_nanos();
            let path = std::env::temp_dir().join(format!(
                "codememo-test-{}-{}-{}.sqlite3",
                std::process::id(),
                timestamp,
                unique
            ));
            let db = Database::new(path.clone());
            db.init().expect("test database should initialize");

            Self { db, path }
        }
    }

    impl Drop for TestDatabase {
        fn drop(&mut self) {
            let _ = std::fs::remove_file(&self.path);
        }
    }

    #[test]
    fn fsrs_next_states_works_with_default_parameters() {
        let fsrs = FSRS::new(Some(&[])).expect("default parameters should be available");
        let next_states = fsrs
            .next_states(None, 0.9, 0)
            .expect("new cards should be schedulable");

        assert!(next_states.good.interval.is_finite());
        assert!(next_states.easy.interval.is_finite());
    }

    #[test]
    fn suggested_rating_comes_from_behavior_not_user_choice() {
        let suggestion_from_easy = suggest_rating(&ReviewSubmission {
            unit_id: 1,
            self_rating: ReviewRating::Easy,
            is_correct: true,
            matched_count: 1,
            total_count: 1,
            hint_count: 0,
            edit_count: 0,
            answer_revealed: false,
            elapsed_seconds: 150,
        });
        let suggestion_from_again = suggest_rating(&ReviewSubmission {
            unit_id: 1,
            self_rating: ReviewRating::Again,
            is_correct: true,
            matched_count: 1,
            total_count: 1,
            hint_count: 0,
            edit_count: 0,
            answer_revealed: false,
            elapsed_seconds: 150,
        });

        assert_eq!(suggestion_from_easy, ReviewRating::Good);
        assert_eq!(suggestion_from_again, ReviewRating::Good);
    }

    #[test]
    fn suggested_rating_is_not_lowered_only_because_answer_was_revealed() {
        let suggestion = suggest_rating(&ReviewSubmission {
            unit_id: 1,
            self_rating: ReviewRating::Easy,
            is_correct: true,
            matched_count: 1,
            total_count: 1,
            hint_count: 0,
            edit_count: 0,
            answer_revealed: true,
            elapsed_seconds: 12,
        });

        assert_eq!(suggestion, ReviewRating::Easy);
    }

    #[test]
    fn suggested_rating_is_more_lenient_for_partial_recall() {
        let hard_suggestion = suggest_rating(&ReviewSubmission {
            unit_id: 1,
            self_rating: ReviewRating::Again,
            is_correct: false,
            matched_count: 1,
            total_count: 2,
            hint_count: 0,
            edit_count: 2,
            answer_revealed: false,
            elapsed_seconds: 90,
        });
        let good_suggestion = suggest_rating(&ReviewSubmission {
            unit_id: 1,
            self_rating: ReviewRating::Again,
            is_correct: false,
            matched_count: 2,
            total_count: 3,
            hint_count: 0,
            edit_count: 1,
            answer_revealed: false,
            elapsed_seconds: 80,
        });

        assert_eq!(hard_suggestion, ReviewRating::Hard);
        assert_eq!(good_suggestion, ReviewRating::Good);
    }

    #[test]
    fn fsrs_evaluation_ignores_same_day_follow_up_reviews() -> AppResult<()> {
        let test_db = TestDatabase::new();
        let db = &test_db.db;
        let project = db.create_project(CreateProjectInput {
            name: "FSRS 同日复习过滤".into(),
            primary_language: "Python".into(),
            description: "验证评估时会忽略跨天后追加的同日复习".into(),
        })?;
        let material = db.create_material(CreateMaterialInput {
            project_id: project.id,
            title: "同日追加复习样本".into(),
            source_type: "code".into(),
            language: "Python".into(),
            raw_content: "def solve(x):\n    return x * 2\n".into(),
        })?;
        let unit = db.create_memory_unit(CreateMemoryUnitInput {
            project_id: project.id,
            material_id: Some(material.id),
            title: "样本卡片".into(),
            prompt: "补全关键语句".into(),
            answer: "return x * 2".into(),
            explanation: "用于验证 FSRS 评估样本过滤".into(),
            code_snippet: "def solve(x):\n    return {{1}}\n".into(),
            language: "Python".into(),
            hint: "".into(),
            tags: vec!["测试".into()],
            gaps: vec![ClozeGap {
                index: 1,
                placeholder: "{{1}}".into(),
                answer: "x * 2".into(),
                line: 2,
                start_column: 11,
                end_column: 16,
                label: "关键返回".into(),
            }],
            source_start_line: 1,
            source_end_line: 2,
        })?;

        let conn = db.connection()?;
        for (reviewed_at, rating) in [
            ("2026-04-08T10:00:00Z", 2),
            ("2026-04-22T10:00:00Z", 3),
            ("2026-04-22T10:30:00Z", 3),
        ] {
            conn.execute(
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
                ) VALUES (?, ?, ?, ?, 1, 0, 0, 0, 18)
                "#,
                params![unit.id, reviewed_at, rating, rating],
            )?;
        }

        let evaluation = db.evaluate_fsrs_parameters()?;
        assert_eq!(evaluation.review_log_count, 3);
        assert_eq!(evaluation.long_term_review_count, 1);
        assert_eq!(evaluation.fsrs_item_count, 1);
        assert!(matches!(evaluation.active_log_loss, Some(value) if value.is_finite()));
        assert!(matches!(evaluation.default_log_loss, Some(value) if value.is_finite()));

        Ok(())
    }

    #[test]
    fn study_day_boundary_respects_next_day_start() {
        let next_day_start = parse_next_day_start("04:00").expect("valid next day start");
        let before_boundary = Local
            .with_ymd_and_hms(2026, 1, 15, 3, 59, 0)
            .single()
            .expect("local time should be valid");
        let after_boundary = Local
            .with_ymd_and_hms(2026, 1, 15, 4, 0, 0)
            .single()
            .expect("local time should be valid");

        assert_eq!(
            super::time_utils::study_day_for_local(before_boundary, next_day_start).to_string(),
            "2026-01-14"
        );
        assert_eq!(
            super::time_utils::study_day_for_local(after_boundary, next_day_start).to_string(),
            "2026-01-15"
        );
    }

    #[test]
    fn review_due_label_uses_study_day_boundary() {
        let next_day_start = parse_next_day_start("04:00").expect("valid next day start");
        let local_due = Local
            .with_ymd_and_hms(2026, 1, 15, 3, 30, 0)
            .single()
            .expect("local time should be valid");

        assert_eq!(
            format_review_due_date(local_due.with_timezone(&Utc), next_day_start),
            "2026-01-14"
        );
    }

    #[test]
    fn retention_analytics_use_self_rating_only() -> AppResult<()> {
        let test_db = TestDatabase::new();
        let db = &test_db.db;

        let project = db.create_project(CreateProjectInput {
            name: "保留率口径测试".into(),
            primary_language: "Python".into(),
            description: "验证保留率只看 self_rating".into(),
        })?;
        let material = db.create_material(CreateMaterialInput {
            project_id: project.id,
            title: "二分查找".into(),
            source_type: "code".into(),
            language: "Python".into(),
            raw_content: "def solve(nums, target):\n    return -1\n".into(),
        })?;
        let unit = db.create_memory_unit(CreateMemoryUnitInput {
            project_id: project.id,
            material_id: Some(material.id),
            title: "二分模板".into(),
            prompt: "补全返回语句".into(),
            answer: "return -1".into(),
            explanation: "用于验证保留率统计口径".into(),
            code_snippet: "def solve(nums, target):\n    return {{1}}\n".into(),
            language: "Python".into(),
            hint: "".into(),
            tags: vec!["测试".into()],
            gaps: vec![ClozeGap {
                index: 1,
                placeholder: "{{1}}".into(),
                answer: "-1".into(),
                line: 2,
                start_column: 11,
                end_column: 13,
                label: "默认返回".into(),
            }],
            source_start_line: 1,
            source_end_line: 2,
        })?;

        let conn = db.connection()?;
        for (offset_days, rating) in [(5, 1), (2, 3), (0, 2)] {
            let reviewed_at = (Utc::now() - Duration::days(offset_days)).to_rfc3339();
            conn.execute(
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
                ) VALUES (?, ?, ?, ?, 0, 0, 0, 0, 15)
                "#,
                params![unit.id, reviewed_at, rating, rating],
            )?;
        }

        let analytics = db.get_learning_analytics()?;
        let overall = analytics
            .retention_table
            .iter()
            .find(|bucket| bucket.label == ">=1天总体")
            .expect("overall retention bucket should exist");
        let short_term = analytics
            .retention_table
            .iter()
            .find(|bucket| bucket.label == "1-2天")
            .expect("1-2 day retention bucket should exist");
        let medium_term = analytics
            .retention_table
            .iter()
            .find(|bucket| bucket.label == "3-7天")
            .expect("3-7 day retention bucket should exist");

        assert_eq!(overall.attempts, 2);
        assert_eq!(overall.passed, 2);
        assert!((overall.pass_rate - 1.0).abs() < f32::EPSILON);
        assert_eq!(short_term.attempts, 1);
        assert_eq!(short_term.passed, 1);
        assert_eq!(medium_term.attempts, 1);
        assert_eq!(medium_term.passed, 1);

        Ok(())
    }

    #[test]
    fn project_material_unit_review_flow_runs_end_to_end() -> AppResult<()> {
        let test_db = TestDatabase::new();
        let db = &test_db.db;

        let project = db.create_project(CreateProjectInput {
            name: "图论模板".into(),
            primary_language: "C++".into(),
            description: "用于验证主流程".into(),
        })?;
        let material = db.create_material(CreateMaterialInput {
            project_id: project.id,
            title: "并查集路径压缩".into(),
            source_type: "code".into(),
            language: "C++".into(),
            raw_content:
                "int find(int x) {\n  return parent[x] == x ? x : parent[x] = find(parent[x]);\n}"
                    .into(),
        })?;

        let draft_batch = db.analyze_material(AnalyzeMaterialInput {
            material_id: material.id,
        })?;
        assert!(!draft_batch.drafts.is_empty());
        let draft = draft_batch.drafts[0].clone();
        assert!((1..=3).contains(&draft.gaps.len()));
        assert_eq!(draft.material_id, material.id);

        let unit = db.create_memory_unit(CreateMemoryUnitInput {
            project_id: project.id,
            material_id: Some(material.id),
            title: draft.title,
            prompt: draft.prompt,
            answer: draft.answer,
            explanation: draft.explanation,
            code_snippet: draft.code_snippet,
            language: draft.language,
            hint: draft.hint,
            tags: draft.tags,
            gaps: draft.gaps,
            source_start_line: draft.source_start_line,
            source_end_line: draft.source_end_line,
        })?;

        let dashboard = db.get_dashboard_stats()?;
        assert_eq!(dashboard.total_projects, 1);
        assert_eq!(dashboard.total_materials, 1);
        assert_eq!(dashboard.total_units, 1);
        assert_eq!(dashboard.due_now, 1);

        let initial_queue = db.get_review_queue(10)?;
        assert_eq!(initial_queue.total_due, 1);
        assert_eq!(initial_queue.items[0].id, unit.id);

        let first_review = db.submit_review(ReviewSubmission {
            unit_id: unit.id,
            self_rating: ReviewRating::Good,
            is_correct: true,
            matched_count: 1,
            total_count: 1,
            hint_count: 0,
            edit_count: 0,
            answer_revealed: false,
            elapsed_seconds: 18,
        })?;
        assert_eq!(first_review.applied_rating, ReviewRating::Good);

        let second_review = db.submit_review(ReviewSubmission {
            unit_id: unit.id,
            self_rating: ReviewRating::Good,
            is_correct: true,
            matched_count: 1,
            total_count: 1,
            hint_count: 0,
            edit_count: 1,
            answer_revealed: false,
            elapsed_seconds: 24,
        })?;
        assert_eq!(second_review.applied_rating, ReviewRating::Good);

        let units = db.list_memory_units(project.id)?;
        assert_eq!(units.len(), 1);
        assert_eq!(units[0].material_id, Some(material.id));
        assert!(units[0].reps >= 2);

        let analytics = db.get_learning_analytics()?;
        assert_eq!(analytics.retrievability_chart.len(), 1);

        let activity = db.get_study_activity(Local::now().year())?;
        assert!(activity.points.iter().any(|point| point.count >= 2));

        let queue_after_reviews = db.get_review_queue(10)?;
        assert_eq!(queue_after_reviews.total_due, 0);

        Ok(())
    }

    #[test]
    fn prevents_creating_second_card_for_same_material() -> AppResult<()> {
        let test_db = TestDatabase::new();
        let db = &test_db.db;

        let project = db.create_project(CreateProjectInput {
            name: "单材料单卡片".into(),
            primary_language: "C++".into(),
            description: "验证一份材料只能保留一张卡片".into(),
        })?;
        let material = db.create_material(CreateMaterialInput {
            project_id: project.id,
            title: "单调栈模板".into(),
            source_type: "code".into(),
            language: "C++".into(),
            raw_content:
                "vector<int> solve(const vector<int>& nums) {\n  vector<int> st;\n  for (int x : nums) {\n    while (!st.empty() && st.back() > x) {\n      st.pop_back();\n    }\n    st.push_back(x);\n  }\n  return st;\n}\n"
                    .into(),
        })?;

        let draft = db
            .analyze_material(AnalyzeMaterialInput {
                material_id: material.id,
            })?
            .drafts
            .into_iter()
            .next()
            .expect("expected at least one generated draft");

        let create_input = CreateMemoryUnitInput {
            project_id: project.id,
            material_id: Some(material.id),
            title: draft.title.clone(),
            prompt: draft.prompt.clone(),
            answer: draft.answer.clone(),
            explanation: draft.explanation.clone(),
            code_snippet: draft.code_snippet.clone(),
            language: draft.language.clone(),
            hint: draft.hint.clone(),
            tags: draft.tags.clone(),
            gaps: draft.gaps.clone(),
            source_start_line: draft.source_start_line,
            source_end_line: draft.source_end_line,
        };

        db.create_memory_unit(CreateMemoryUnitInput {
            project_id: create_input.project_id,
            material_id: create_input.material_id,
            title: create_input.title.clone(),
            prompt: create_input.prompt.clone(),
            answer: create_input.answer.clone(),
            explanation: create_input.explanation.clone(),
            code_snippet: create_input.code_snippet.clone(),
            language: create_input.language.clone(),
            hint: create_input.hint.clone(),
            tags: create_input.tags.clone(),
            gaps: create_input.gaps.clone(),
            source_start_line: create_input.source_start_line,
            source_end_line: create_input.source_end_line,
        })?;
        let duplicate_error = db
            .create_memory_unit(create_input)
            .expect_err("expected second card creation for the same material to be rejected");

        assert!(duplicate_error.to_string().contains("这份材料已经绑定卡片"));

        Ok(())
    }

    #[test]
    fn reanalyzing_material_removes_existing_cards_and_review_logs() -> AppResult<()> {
        let test_db = TestDatabase::new();
        let db = &test_db.db;

        let project = db.create_project(CreateProjectInput {
            name: "重新分析清理".into(),
            primary_language: "Python".into(),
            description: "验证重新分析时会清理旧卡片".into(),
        })?;
        let material = db.create_material(CreateMaterialInput {
            project_id: project.id,
            title: "双指针模板".into(),
            source_type: "code".into(),
            language: "Python".into(),
            raw_content:
                "def solve(nums):\n    left = 0\n    right = len(nums) - 1\n    while left < right:\n        left += 1\n    return left\n"
                    .into(),
        })?;

        let unit = db.create_memory_unit(CreateMemoryUnitInput {
            project_id: project.id,
            material_id: Some(material.id),
            title: "双指针移动".into(),
            prompt: "补全双指针循环中的关键移动。".into(),
            answer: "left += 1".into(),
            explanation: "用于验证重新分析时的旧卡片清理。".into(),
            code_snippet:
                "def solve(nums):\n    left = 0\n    right = len(nums) - 1\n    while left < right:\n        {{1}}\n    return left\n"
                    .into(),
            language: "Python".into(),
            hint: "".into(),
            tags: vec!["双指针".into()],
            gaps: vec![ClozeGap {
                index: 1,
                placeholder: "{{1}}".into(),
                answer: "left += 1".into(),
                line: 5,
                start_column: 9,
                end_column: 18,
                label: "移动左指针".into(),
            }],
            source_start_line: 1,
            source_end_line: 6,
        })?;

        db.submit_review(ReviewSubmission {
            unit_id: unit.id,
            self_rating: ReviewRating::Good,
            is_correct: true,
            matched_count: 1,
            total_count: 1,
            hint_count: 0,
            edit_count: 0,
            answer_revealed: false,
            elapsed_seconds: 15,
        })?;

        let draft_batch = db.analyze_material(AnalyzeMaterialInput {
            material_id: material.id,
        })?;
        assert!(!draft_batch.drafts.is_empty());

        let units = db.list_memory_units(project.id)?;
        assert!(units.is_empty());

        let conn = db.connection()?;
        let remaining_review_cards: i64 = conn.query_row(
            "SELECT COUNT(*) FROM review_cards WHERE unit_id = ?",
            [unit.id],
            |row| row.get(0),
        )?;
        let remaining_review_logs: i64 = conn.query_row(
            "SELECT COUNT(*) FROM review_logs WHERE unit_id = ?",
            [unit.id],
            |row| row.get(0),
        )?;
        assert_eq!(remaining_review_cards, 0);
        assert_eq!(remaining_review_logs, 0);

        Ok(())
    }

    #[test]
    fn allows_creating_card_with_long_code_snippet() -> AppResult<()> {
        let test_db = TestDatabase::new();
        let db = &test_db.db;

        let project = db.create_project(CreateProjectInput {
            name: "长源码导入".into(),
            primary_language: "C++".into(),
            description: "验证长代码片段也可以保存为卡片".into(),
        })?;
        let long_material = (1..=24)
            .map(|line| format!("line_{line};"))
            .collect::<Vec<_>>()
            .join("\n");
        let code_snippet = (1..=24)
            .map(|line| {
                if line == 12 {
                    "return {{1}};".to_string()
                } else {
                    format!("line_{line};")
                }
            })
            .collect::<Vec<_>>()
            .join("\n");

        let material = db.create_material(CreateMaterialInput {
            project_id: project.id,
            title: "超长源码材料".into(),
            source_type: "code".into(),
            language: "C++".into(),
            raw_content: long_material,
        })?;

        let unit = db.create_memory_unit(CreateMemoryUnitInput {
            project_id: project.id,
            material_id: Some(material.id),
            title: "长代码卡片".into(),
            prompt: "补全长代码片段中的关键返回语句。".into(),
            answer: "return value".into(),
            explanation: "验证 20 行以上的代码片段也可以直接保存。".into(),
            code_snippet,
            language: "C++".into(),
            hint: "".into(),
            tags: vec!["长代码".into()],
            gaps: vec![ClozeGap {
                index: 1,
                placeholder: "{{1}}".into(),
                answer: "value".into(),
                line: 12,
                start_column: 8,
                end_column: 13,
                label: "关键返回值".into(),
            }],
            source_start_line: 1,
            source_end_line: 24,
        })?;

        assert_eq!(unit.source_end_line, 24);
        assert_eq!(unit.gaps.len(), 1);

        Ok(())
    }

    #[test]
    fn updating_card_syncs_linked_source_title() -> AppResult<()> {
        let test_db = TestDatabase::new();
        let db = &test_db.db;

        let project = db.create_project(CreateProjectInput {
            name: "卡片同步底稿".into(),
            primary_language: "C++".into(),
            description: "验证改卡片标题会同步到底稿".into(),
        })?;
        let material = db.create_material(CreateMaterialInput {
            project_id: project.id,
            title: "旧标题".into(),
            source_type: "code".into(),
            language: "C++".into(),
            raw_content: "int solve() {\n  return 1;\n}\n".into(),
        })?;

        let unit = db.create_memory_unit(CreateMemoryUnitInput {
            project_id: project.id,
            material_id: Some(material.id),
            title: "旧标题".into(),
            prompt: "旧题面".into(),
            answer: "return 1;".into(),
            explanation: "".into(),
            code_snippet: "int solve() {\n  {{1}}\n}\n".into(),
            language: "C++".into(),
            hint: "".into(),
            tags: vec![],
            gaps: vec![ClozeGap {
                index: 1,
                placeholder: "{{1}}".into(),
                answer: "return 1;".into(),
                line: 2,
                start_column: 3,
                end_column: 12,
                label: "返回语句".into(),
            }],
            source_start_line: 1,
            source_end_line: 3,
        })?;

        let updated = db.update_memory_unit(UpdateMemoryUnitInput {
            id: unit.id,
            project_id: project.id,
            material_id: unit.material_id,
            title: "新标题".into(),
            prompt: "新题面".into(),
            answer: unit.answer.clone(),
            explanation: unit.explanation.clone(),
            code_snippet: unit.code_snippet.clone(),
            language: unit.language.clone(),
            hint: unit.hint.clone(),
            tags: unit.tags.clone(),
            gaps: unit.gaps.clone(),
            source_start_line: unit.source_start_line,
            source_end_line: unit.source_end_line,
        })?;

        let linked_material = db
            .get_material(material.id)?
            .expect("linked source record should still exist after update");

        assert_eq!(updated.title, "新标题");
        assert_eq!(linked_material.title, "新标题");

        Ok(())
    }

    #[test]
    fn deleting_card_removes_linked_source_record() -> AppResult<()> {
        let test_db = TestDatabase::new();
        let db = &test_db.db;

        let project = db.create_project(CreateProjectInput {
            name: "删除卡片清理底稿".into(),
            primary_language: "Python".into(),
            description: "验证删卡片时会一起清理底稿".into(),
        })?;
        let material = db.create_material(CreateMaterialInput {
            project_id: project.id,
            title: "链表模板".into(),
            source_type: "code".into(),
            language: "Python".into(),
            raw_content: "def solve(head):\n    return head\n".into(),
        })?;
        let unit = db.create_memory_unit(CreateMemoryUnitInput {
            project_id: project.id,
            material_id: Some(material.id),
            title: "链表模板".into(),
            prompt: "补全返回语句".into(),
            answer: "return head".into(),
            explanation: "".into(),
            code_snippet: "def solve(head):\n    {{1}}\n".into(),
            language: "Python".into(),
            hint: "".into(),
            tags: vec![],
            gaps: vec![ClozeGap {
                index: 1,
                placeholder: "{{1}}".into(),
                answer: "return head".into(),
                line: 2,
                start_column: 5,
                end_column: 16,
                label: "返回头结点".into(),
            }],
            source_start_line: 1,
            source_end_line: 2,
        })?;

        db.delete_memory_unit(unit.id)?;

        assert!(db.get_memory_unit(unit.id)?.is_none());
        assert!(db.get_material(material.id)?.is_none());

        Ok(())
    }

    #[test]
    fn fsrs_optimization_and_evaluation_work_with_review_history() -> AppResult<()> {
        let test_db = TestDatabase::new();
        let db = &test_db.db;
        let project = db.create_project(CreateProjectInput {
            name: "FSRS 优化测试".into(),
            primary_language: "Python".into(),
            description: "验证参数优化与评估".into(),
        })?;

        let conn = db.connection()?;
        for unit_index in 0..3 {
            let material = db.create_material(CreateMaterialInput {
                project_id: project.id,
                title: format!("记忆曲线样本 {}", unit_index + 1),
                source_type: "code".into(),
                language: "Python".into(),
                raw_content: "def solve(x):\n    return x * 2\n".into(),
            })?;
            let unit = db.create_memory_unit(CreateMemoryUnitInput {
                project_id: project.id,
                material_id: Some(material.id),
                title: format!("样本单元 {}", unit_index + 1),
                prompt: "补全关键语句".into(),
                answer: "return x * 2".into(),
                explanation: "用于构造复习日志".into(),
                code_snippet: "def solve(x):\n    return {{1}}\n".into(),
                language: "Python".into(),
                hint: "".into(),
                tags: vec!["测试".into()],
                gaps: vec![ClozeGap {
                    index: 1,
                    placeholder: "{{1}}".into(),
                    answer: "x * 2".into(),
                    line: 2,
                    start_column: 11,
                    end_column: 16,
                    label: "关键返回".into(),
                }],
                source_start_line: 1,
                source_end_line: 2,
            })?;

            for (offset_days, rating) in [(0, 3), (2, 3), (5, 4), (12, 3)] {
                let reviewed_at = (Utc::now() - Duration::days(offset_days)).to_rfc3339();
                conn.execute(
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
                    ) VALUES (?, ?, ?, ?, 1, 0, 0, 0, 18)
                    "#,
                    params![unit.id, reviewed_at, rating, rating],
                )?;
            }
        }

        let optimization = db.optimize_fsrs_parameters()?;
        assert_eq!(optimization.strategy, "initialized_only");
        assert_eq!(optimization.parameters.len(), 21);
        assert_eq!(optimization.status.active_parameter_source, "optimized");
        assert!(optimization.status.has_optimized_parameters);

        let evaluation = db.evaluate_fsrs_parameters()?;
        assert_eq!(evaluation.active_parameter_source, "optimized");
        assert_eq!(evaluation.review_log_count, 12);
        assert_eq!(evaluation.fsrs_item_count, 9);
        assert!(matches!(evaluation.active_log_loss, Some(value) if value.is_finite()));
        assert!(matches!(evaluation.active_rmse_bins, Some(value) if value.is_finite()));

        let reset_status = db.reset_fsrs_parameters()?;
        assert_eq!(reset_status.active_parameter_source, "default");
        assert!(!reset_status.has_optimized_parameters);
        assert!(reset_status.last_evaluation.is_none());

        Ok(())
    }
}
