mod analysis;
mod database;
mod error;
mod imports;
mod leetcode;
mod models;

use std::path::PathBuf;

use database::Database;
use models::{
    AnalyzeMaterialInput, AppSettings, CreateMaterialFromProblemInput, CreateMaterialInput,
    CreateMemoryUnitInput, CreateProjectInput, DashboardStats, FsrsEvaluation,
    FsrsOptimizationResult, FsrsStatus, GeneratedClozeDraftBatch, ImportCacheClearResult,
    ImportCollection, LearningAnalytics, LeetcodeAuthStatus,
    LeetcodeLatestAcceptedSubmission, Material, MemoryUnit, ProblemBrief, ProblemDetail,
    ProjectSummary, ReviewOutcome, ReviewQueue, ReviewSubmission, SourceCapabilities,
    StudyActivity, UpdateMaterialInput, UpdateMemoryUnitInput, UpdateProjectInput,
    UpdateSettingsInput,
};
use tauri::{AppHandle, Manager, State, WebviewWindow};

#[derive(Clone)]
struct AppState {
    database: Database,
}

const DATABASE_FILENAME: &str = "codememo.sqlite3";
const LEGACY_DATABASE_FILENAME: &str = "memory-note.sqlite3";

#[tauri::command]
fn get_dashboard_stats(state: State<'_, AppState>) -> Result<DashboardStats, String> {
    state
        .database
        .get_dashboard_stats()
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn get_learning_analytics(state: State<'_, AppState>) -> Result<LearningAnalytics, String> {
    state
        .database
        .get_learning_analytics()
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn get_study_activity(state: State<'_, AppState>, year: i32) -> Result<StudyActivity, String> {
    state
        .database
        .get_study_activity(year)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> Result<AppSettings, String> {
    state
        .database
        .get_settings()
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn update_settings(
    state: State<'_, AppState>,
    input: UpdateSettingsInput,
) -> Result<AppSettings, String> {
    state
        .database
        .update_settings(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn get_database_path(state: State<'_, AppState>) -> Result<String, String> {
    Ok(state.database.database_path())
}

#[tauri::command]
fn export_database_backup(state: State<'_, AppState>) -> Result<String, String> {
    state
        .database
        .export_database_backup()
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn restore_database_backup(
    state: State<'_, AppState>,
    backup_path: String,
) -> Result<String, String> {
    state
        .database
        .restore_database_backup(&backup_path)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn clear_import_caches(state: State<'_, AppState>) -> Result<ImportCacheClearResult, String> {
    state
        .database
        .clear_import_caches()
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn get_fsrs_status(state: State<'_, AppState>) -> Result<FsrsStatus, String> {
    state
        .database
        .get_fsrs_status()
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn optimize_fsrs_parameters(state: State<'_, AppState>) -> Result<FsrsOptimizationResult, String> {
    state
        .database
        .optimize_fsrs_parameters()
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn evaluate_fsrs_parameters(state: State<'_, AppState>) -> Result<FsrsEvaluation, String> {
    state
        .database
        .evaluate_fsrs_parameters()
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn reset_fsrs_parameters(state: State<'_, AppState>) -> Result<FsrsStatus, String> {
    state
        .database
        .reset_fsrs_parameters()
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn analyze_material(
    state: State<'_, AppState>,
    input: AnalyzeMaterialInput,
) -> Result<GeneratedClozeDraftBatch, String> {
    state
        .database
        .analyze_material(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn get_source_capabilities(source: String) -> Result<SourceCapabilities, String> {
    let source = imports::ProblemSource::parse(&source).map_err(|error| error.to_string())?;
    Ok(imports::capabilities_for(source))
}

#[tauri::command]
fn list_source_collections(
    state: State<'_, AppState>,
    source: String,
    force_refresh: Option<bool>,
) -> Result<Vec<ImportCollection>, String> {
    state
        .database
        .list_source_collections(&source, force_refresh.unwrap_or(false))
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn list_collection_problems(
    state: State<'_, AppState>,
    source: String,
    collection_id: String,
    force_refresh: Option<bool>,
) -> Result<Vec<ProblemBrief>, String> {
    state
        .database
        .list_collection_problems(&source, &collection_id, force_refresh.unwrap_or(false))
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn fetch_problem_detail(
    state: State<'_, AppState>,
    source: String,
    key: String,
    force_refresh: Option<bool>,
) -> Result<ProblemDetail, String> {
    state
        .database
        .fetch_problem_detail(&source, &key, force_refresh.unwrap_or(false))
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn get_leetcode_auth_status(
    app: AppHandle,
    leetcode_state: State<'_, leetcode::LeetcodeBridgeState>,
) -> Result<LeetcodeAuthStatus, String> {
    leetcode::get_auth_status(&app, &leetcode_state)
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn open_leetcode_auth_window(
    app: AppHandle,
    leetcode_state: State<'_, leetcode::LeetcodeBridgeState>,
) -> Result<(), String> {
    let _ = leetcode::clear_probe_submission_detail(&leetcode_state);
    leetcode::open_auth_window(&app).map_err(|error| error.to_string())
}

#[tauri::command]
async fn clear_leetcode_auth(app: AppHandle) -> Result<LeetcodeAuthStatus, String> {
    leetcode::clear_auth(&app)
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn import_latest_leetcode_submission(
    app: AppHandle,
    leetcode_state: State<'_, leetcode::LeetcodeBridgeState>,
    slug: String,
) -> Result<LeetcodeLatestAcceptedSubmission, String> {
    leetcode::import_latest_accepted_submission(&app, &leetcode_state, &slug)
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn record_leetcode_probe(
    window: WebviewWindow,
    leetcode_state: State<'_, leetcode::LeetcodeBridgeState>,
    kind: String,
    payload: serde_json::Value,
) -> Result<(), String> {
    leetcode::record_probe(window, &leetcode_state, &kind, payload)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn list_projects(state: State<'_, AppState>) -> Result<Vec<ProjectSummary>, String> {
    state
        .database
        .list_projects()
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn create_project(
    state: State<'_, AppState>,
    input: CreateProjectInput,
) -> Result<ProjectSummary, String> {
    state
        .database
        .create_project(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn update_project(
    state: State<'_, AppState>,
    input: UpdateProjectInput,
) -> Result<ProjectSummary, String> {
    state
        .database
        .update_project(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn delete_project(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    state
        .database
        .delete_project(id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn list_materials(state: State<'_, AppState>, project_id: i64) -> Result<Vec<Material>, String> {
    state
        .database
        .list_materials(project_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn create_material(
    state: State<'_, AppState>,
    input: CreateMaterialInput,
) -> Result<Material, String> {
    state
        .database
        .create_material(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn create_material_from_problem(
    state: State<'_, AppState>,
    input: CreateMaterialFromProblemInput,
) -> Result<Material, String> {
    state
        .database
        .create_material_from_problem(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn update_material(
    state: State<'_, AppState>,
    input: UpdateMaterialInput,
) -> Result<Material, String> {
    state
        .database
        .update_material(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn delete_material(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    state
        .database
        .delete_material(id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn list_memory_units(
    state: State<'_, AppState>,
    project_id: i64,
) -> Result<Vec<MemoryUnit>, String> {
    state
        .database
        .list_memory_units(project_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn create_memory_unit(
    state: State<'_, AppState>,
    input: CreateMemoryUnitInput,
) -> Result<MemoryUnit, String> {
    state
        .database
        .create_memory_unit(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn update_memory_unit(
    state: State<'_, AppState>,
    input: UpdateMemoryUnitInput,
) -> Result<MemoryUnit, String> {
    state
        .database
        .update_memory_unit(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn delete_memory_unit(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    state
        .database
        .delete_memory_unit(id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn get_review_queue(
    state: State<'_, AppState>,
    limit: Option<usize>,
) -> Result<ReviewQueue, String> {
    state
        .database
        .get_review_queue(limit.unwrap_or(20))
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn submit_review(
    state: State<'_, AppState>,
    submission: ReviewSubmission,
) -> Result<ReviewOutcome, String> {
    state
        .database
        .submit_review(submission)
        .map_err(|error| error.to_string())
}

fn init_database(app: &tauri::App) -> Result<Database, Box<dyn std::error::Error>> {
    let app_dir: PathBuf = app.path().app_data_dir()?;
    std::fs::create_dir_all(&app_dir)?;
    let database_path = app_dir.join(DATABASE_FILENAME);
    migrate_legacy_database_if_needed(&app_dir, &database_path)?;
    let database = Database::new(database_path);
    database.init()?;
    database.purge_legacy_demo_data()?;
    Ok(database)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let database = init_database(app)?;
            app.manage(AppState { database });
            app.manage(leetcode::LeetcodeBridgeState::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_dashboard_stats,
            get_learning_analytics,
            get_study_activity,
            get_settings,
            update_settings,
            get_database_path,
            export_database_backup,
            restore_database_backup,
            clear_import_caches,
            get_fsrs_status,
            optimize_fsrs_parameters,
            evaluate_fsrs_parameters,
            reset_fsrs_parameters,
            analyze_material,
            get_source_capabilities,
            list_source_collections,
            list_collection_problems,
            fetch_problem_detail,
            get_leetcode_auth_status,
            open_leetcode_auth_window,
            clear_leetcode_auth,
            import_latest_leetcode_submission,
            record_leetcode_probe,
            list_projects,
            create_project,
            update_project,
            delete_project,
            list_materials,
            create_material,
            create_material_from_problem,
            update_material,
            delete_material,
            list_memory_units,
            create_memory_unit,
            update_memory_unit,
            delete_memory_unit,
            get_review_queue,
            submit_review
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
fn migrate_legacy_database_if_needed(
    app_dir: &PathBuf,
    database_path: &PathBuf,
) -> Result<(), Box<dyn std::error::Error>> {
    if database_path.exists() {
        return Ok(());
    }

    let mut candidates = vec![app_dir.join(LEGACY_DATABASE_FILENAME)];
    if let Some(legacy_path) = candidates.into_iter().find(|path| path.exists()) {
        std::fs::copy(legacy_path, database_path)?;
    }

    Ok(())
}
