use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DashboardStats {
    pub total_projects: i64,
    pub total_materials: i64,
    pub total_units: i64,
    pub due_now: i64,
    pub reviewed_today: i64,
    pub upcoming_this_week: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RetentionBucket {
    pub label: String,
    pub attempts: i64,
    pub passed: i64,
    pub pass_rate: f32,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RetrievabilityPoint {
    pub unit_id: i64,
    pub title: String,
    pub probability: f32,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DistributionBucket {
    pub label: String,
    pub count: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LearningAnalytics {
    pub target_retention: f32,
    pub retention_table: Vec<RetentionBucket>,
    pub retrievability_chart: Vec<RetrievabilityPoint>,
    pub retrievability_distribution: Vec<DistributionBucket>,
    pub average_retrievability: Option<f32>,
    pub retrievability_below_target_count: i64,
    pub stability_distribution: Vec<DistributionBucket>,
    pub average_stability_days: Option<f32>,
    pub difficulty_distribution: Vec<DistributionBucket>,
    pub average_difficulty: Option<f32>,
    pub rating_distribution: Vec<DistributionBucket>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct StudyActivityPoint {
    pub date: String,
    pub count: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct StudyActivity {
    pub year: i32,
    pub available_years: Vec<i32>,
    pub points: Vec<StudyActivityPoint>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub daily_new_limit: i64,
    pub daily_review_limit: i64,
    pub next_day_start: String,
    pub learning_steps: String,
    pub relearning_steps: String,
    pub desired_retention: f32,
    pub cache_ttl_hours: i64,
    pub prefer_cache: bool,
    pub auto_open_draft_after_analysis: bool,
    pub default_gap_limit: i64,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSettingsInput {
    pub daily_new_limit: i64,
    pub daily_review_limit: i64,
    pub next_day_start: String,
    pub learning_steps: String,
    pub relearning_steps: String,
    pub desired_retention: f32,
    pub cache_ttl_hours: i64,
    pub prefer_cache: bool,
    pub auto_open_draft_after_analysis: bool,
    pub default_gap_limit: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImportCacheClearResult {
    pub collections: i64,
    pub problems: i64,
    pub details: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LeetcodeAuthStatus {
    pub authorized: bool,
    pub username: Option<String>,
    pub user_slug: Option<String>,
    pub checked_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LeetcodeLatestAcceptedSubmission {
    pub submission_id: String,
    pub submission_url: String,
    pub status: String,
    pub language: Option<String>,
    pub code: String,
    pub username: Option<String>,
    pub fetched_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FsrsEvaluation {
    pub active_parameter_source: String,
    pub review_log_count: i64,
    pub fsrs_item_count: i64,
    pub long_term_review_count: i64,
    pub active_log_loss: Option<f32>,
    pub active_rmse_bins: Option<f32>,
    pub default_log_loss: Option<f32>,
    pub default_rmse_bins: Option<f32>,
    pub evaluated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FsrsStatus {
    pub active_parameter_source: String,
    pub has_optimized_parameters: bool,
    pub last_optimized_at: Option<String>,
    pub last_evaluation: Option<FsrsEvaluation>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FsrsOptimizationResult {
    pub status: FsrsStatus,
    pub strategy: String,
    pub parameters: Vec<f32>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSummary {
    pub id: i64,
    pub name: String,
    pub primary_language: String,
    pub description: String,
    pub created_at: String,
    pub material_count: i64,
    pub unit_count: i64,
    pub due_count: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Material {
    pub id: i64,
    pub project_id: i64,
    pub title: String,
    pub source_type: String,
    pub language: String,
    pub raw_content: String,
    pub created_at: String,
    pub problem_source: Option<String>,
    pub problem_external_id: Option<String>,
    pub problem_display_id: Option<String>,
    pub problem_url: Option<String>,
    pub collection_title: Option<String>,
    pub problem_description: Option<String>,
    pub problem_tags: Vec<String>,
    pub problem_difficulty: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SourceCapabilities {
    pub supports_collection_import: bool,
    pub supports_problem_id_import: bool,
    pub supports_slug_import: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImportCollection {
    pub source: String,
    pub external_id: String,
    pub title: String,
    pub description: Option<String>,
    pub url: Option<String>,
    pub problem_count: Option<i64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProblemBrief {
    pub source: String,
    pub external_id: String,
    pub display_id: Option<String>,
    pub title: String,
    pub slug: Option<String>,
    pub url: Option<String>,
    pub difficulty: Option<String>,
    pub tags: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProblemSample {
    pub input: String,
    pub output: String,
    pub explanation: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProblemDetail {
    pub source: String,
    pub external_id: String,
    pub display_id: Option<String>,
    pub title: String,
    pub slug: Option<String>,
    pub url: Option<String>,
    pub description: String,
    pub input_spec: Option<String>,
    pub output_spec: Option<String>,
    pub samples: Vec<ProblemSample>,
    pub tags: Vec<String>,
    pub difficulty: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum UnitType {
    Cloze,
}

impl UnitType {
    pub fn as_db_value(self) -> &'static str {
        "cloze"
    }

    pub fn from_db_value(_value: &str) -> Self {
        Self::Cloze
    }
}

#[derive(Debug, Serialize, Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CardState {
    New,
    Learning,
    Review,
}

impl CardState {
    pub fn as_db_value(self) -> &'static str {
        match self {
            Self::New => "new",
            Self::Learning => "learning",
            Self::Review => "review",
        }
    }

    pub fn from_db_value(value: &str) -> Self {
        match value {
            "learning" => Self::Learning,
            "review" => Self::Review,
            _ => Self::New,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MemoryUnit {
    pub id: i64,
    pub project_id: i64,
    pub project_name: String,
    pub material_id: Option<i64>,
    pub material_title: Option<String>,
    pub material_source_type: Option<String>,
    pub material_language: Option<String>,
    pub material_raw_content: Option<String>,
    pub material_problem_source: Option<String>,
    pub material_problem_external_id: Option<String>,
    pub material_problem_display_id: Option<String>,
    pub material_problem_url: Option<String>,
    pub material_collection_title: Option<String>,
    pub material_problem_description: Option<String>,
    pub material_problem_tags: Vec<String>,
    pub material_problem_difficulty: Option<String>,
    pub unit_type: UnitType,
    pub title: String,
    pub prompt: String,
    pub answer: String,
    pub explanation: String,
    pub code_snippet: String,
    pub language: String,
    pub hint: String,
    pub tags: Vec<String>,
    pub gaps: Vec<ClozeGap>,
    pub source_start_line: i64,
    pub source_end_line: i64,
    pub created_at: String,
    pub updated_at: String,
    pub due_at: String,
    pub last_review_at: Option<String>,
    pub stability: Option<f32>,
    pub difficulty: Option<f32>,
    pub reps: i64,
    pub lapses: i64,
    pub card_state: CardState,
    pub learning_step: i64,
    pub retrievability: Option<f32>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ClozeGap {
    pub index: i64,
    pub placeholder: String,
    pub answer: String,
    pub line: i64,
    pub start_column: i64,
    pub end_column: i64,
    pub label: String,
}

#[derive(Debug, Serialize, Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ReviewRating {
    Again,
    Hard,
    Good,
    Easy,
}

impl ReviewRating {
    pub fn score(self) -> i32 {
        match self {
            Self::Again => 1,
            Self::Hard => 2,
            Self::Good => 3,
            Self::Easy => 4,
        }
    }

    pub fn from_score(score: i32) -> Self {
        match score {
            1 => Self::Again,
            2 => Self::Hard,
            3 => Self::Good,
            4 => Self::Easy,
            _ => Self::Again,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ReviewQueue {
    pub items: Vec<MemoryUnit>,
    pub total_due: i64,
    pub new_due_count: i64,
    pub review_due_count: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ReviewOutcome {
    pub suggested_rating: ReviewRating,
    pub applied_rating: ReviewRating,
    pub next_due_at: String,
    pub next_due_label: String,
    pub remaining_due_count: i64,
    pub scheduled_state: CardState,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateProjectInput {
    pub name: String,
    pub primary_language: String,
    pub description: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProjectInput {
    pub id: i64,
    pub name: String,
    pub primary_language: String,
    pub description: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateMaterialInput {
    pub project_id: i64,
    pub title: String,
    pub source_type: String,
    pub language: String,
    pub raw_content: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateMaterialInput {
    pub id: i64,
    pub project_id: i64,
    pub title: String,
    pub source_type: String,
    pub language: String,
    pub raw_content: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateMaterialFromProblemInput {
    pub project_id: i64,
    pub title: String,
    pub source_type: String,
    pub language: String,
    pub raw_content: String,
    pub source: String,
    pub problem_external_id: String,
    pub problem_display_id: Option<String>,
    pub problem_url: Option<String>,
    pub collection_external_id: Option<String>,
    pub collection_title: Option<String>,
    pub problem_description: Option<String>,
    pub tags: Vec<String>,
    pub difficulty: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateMemoryUnitInput {
    pub project_id: i64,
    pub material_id: Option<i64>,
    pub title: String,
    pub prompt: String,
    pub answer: String,
    pub explanation: String,
    pub code_snippet: String,
    pub language: String,
    pub hint: String,
    pub tags: Vec<String>,
    pub gaps: Vec<ClozeGap>,
    pub source_start_line: i64,
    pub source_end_line: i64,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateMemoryUnitInput {
    pub id: i64,
    pub project_id: i64,
    pub material_id: Option<i64>,
    pub title: String,
    pub prompt: String,
    pub answer: String,
    pub explanation: String,
    pub code_snippet: String,
    pub language: String,
    pub hint: String,
    pub tags: Vec<String>,
    pub gaps: Vec<ClozeGap>,
    pub source_start_line: i64,
    pub source_end_line: i64,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeMaterialInput {
    pub material_id: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GeneratedClozeUnitDraft {
    pub draft_id: String,
    pub material_id: i64,
    pub material_title: String,
    pub focus_label: String,
    pub title: String,
    pub prompt: String,
    pub answer: String,
    pub explanation: String,
    pub code_snippet: String,
    pub language: String,
    pub hint: String,
    pub tags: Vec<String>,
    pub gaps: Vec<ClozeGap>,
    pub source_start_line: i64,
    pub source_end_line: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GeneratedClozeDraftBatch {
    pub material_id: i64,
    pub material_title: String,
    pub drafts: Vec<GeneratedClozeUnitDraft>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewSubmission {
    pub unit_id: i64,
    pub self_rating: ReviewRating,
    pub is_correct: bool,
    pub matched_count: i32,
    pub total_count: i32,
    pub hint_count: i32,
    pub edit_count: i32,
    pub answer_revealed: bool,
    pub elapsed_seconds: i32,
}
