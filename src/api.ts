import { invoke } from "@tauri-apps/api/core";

import type {
  AnalyzeMaterialInput,
  AppSettings,
  CreateMaterialFromProblemInput,
  CreateMaterialInput,
  CreateMemoryUnitInput,
  CreateProjectInput,
  DashboardStats,
  FsrsEvaluation,
  FsrsOptimizationResult,
  FsrsStatus,
  GeneratedClozeDraftBatch,
  ImportCollection,
  ImportCacheClearResult,
  LeetcodeAuthStatus,
  LeetcodeLatestAcceptedSubmission,
  LearningAnalytics,
  Material,
  MemoryUnit,
  ProblemBrief,
  ProblemDetail,
  ProjectSummary,
  ReviewOutcome,
  ReviewQueue,
  ReviewSubmission,
  SourceCapabilities,
  StudyActivity,
  UpdateSettingsInput,
  UpdateMaterialInput,
  UpdateMemoryUnitInput,
  UpdateProjectInput,
} from "./types";

export function getDashboardStats() {
  return invoke<DashboardStats>("get_dashboard_stats");
}

export function getLearningAnalytics() {
  return invoke<LearningAnalytics>("get_learning_analytics");
}

export function getStudyActivity(year: number) {
  return invoke<StudyActivity>("get_study_activity", { year });
}

export function getSettings() {
  return invoke<AppSettings>("get_settings");
}

export function updateSettings(input: UpdateSettingsInput) {
  return invoke<AppSettings>("update_settings", { input });
}

export function getDatabasePath() {
  return invoke<string>("get_database_path");
}

export function exportDatabaseBackup() {
  return invoke<string>("export_database_backup");
}

export function restoreDatabaseBackup(backupPath: string) {
  return invoke<string>("restore_database_backup", { backupPath });
}

export function clearImportCaches() {
  return invoke<ImportCacheClearResult>("clear_import_caches");
}

export function getLeetcodeAuthStatus() {
  return invoke<LeetcodeAuthStatus>("get_leetcode_auth_status");
}

export function openLeetcodeAuthWindow() {
  return invoke<void>("open_leetcode_auth_window");
}

export function clearLeetcodeAuth() {
  return invoke<LeetcodeAuthStatus>("clear_leetcode_auth");
}

export function importLatestLeetcodeSubmission(slug: string) {
  return invoke<LeetcodeLatestAcceptedSubmission>(
    "import_latest_leetcode_submission",
    { slug },
  );
}

export function getFsrsStatus() {
  return invoke<FsrsStatus>("get_fsrs_status");
}

export function optimizeFsrsParameters() {
  return invoke<FsrsOptimizationResult>("optimize_fsrs_parameters");
}

export function evaluateFsrsParameters() {
  return invoke<FsrsEvaluation>("evaluate_fsrs_parameters");
}

export function resetFsrsParameters() {
  return invoke<FsrsStatus>("reset_fsrs_parameters");
}

export function analyzeMaterial(input: AnalyzeMaterialInput) {
  return invoke<GeneratedClozeDraftBatch>("analyze_material", { input });
}

export function getSourceCapabilities(source: string) {
  return invoke<SourceCapabilities>("get_source_capabilities", { source });
}

export function listSourceCollections(source: string, forceRefresh = false) {
  return invoke<ImportCollection[]>("list_source_collections", {
    source,
    forceRefresh,
  });
}

export function listCollectionProblems(
  source: string,
  collectionId: string,
  forceRefresh = false,
) {
  return invoke<ProblemBrief[]>("list_collection_problems", {
    source,
    collectionId,
    forceRefresh,
  });
}

export function fetchProblemDetail(
  source: string,
  key: string,
  forceRefresh = false,
) {
  return invoke<ProblemDetail>("fetch_problem_detail", {
    source,
    key,
    forceRefresh,
  });
}

export function listProjects() {
  return invoke<ProjectSummary[]>("list_projects");
}

export function createProject(input: CreateProjectInput) {
  return invoke<ProjectSummary>("create_project", { input });
}

export function updateProject(input: UpdateProjectInput) {
  return invoke<ProjectSummary>("update_project", { input });
}

export function deleteProject(id: number) {
  return invoke<void>("delete_project", { id });
}

export function listMaterials(projectId: number) {
  return invoke<Material[]>("list_materials", { projectId });
}

export function createMaterial(input: CreateMaterialInput) {
  return invoke<Material>("create_material", { input });
}

export function createMaterialFromProblem(input: CreateMaterialFromProblemInput) {
  return invoke<Material>("create_material_from_problem", { input });
}

export function updateMaterial(input: UpdateMaterialInput) {
  return invoke<Material>("update_material", { input });
}

export function deleteMaterial(id: number) {
  return invoke<void>("delete_material", { id });
}

export function listMemoryUnits(projectId: number) {
  return invoke<MemoryUnit[]>("list_memory_units", { projectId });
}

export function createMemoryUnit(input: CreateMemoryUnitInput) {
  return invoke<MemoryUnit>("create_memory_unit", { input });
}

export function updateMemoryUnit(input: UpdateMemoryUnitInput) {
  return invoke<MemoryUnit>("update_memory_unit", { input });
}

export function deleteMemoryUnit(id: number) {
  return invoke<void>("delete_memory_unit", { id });
}

export function getReviewQueue(limit = 20) {
  return invoke<ReviewQueue>("get_review_queue", { limit });
}

export function submitReview(submission: ReviewSubmission) {
  return invoke<ReviewOutcome>("submit_review", { submission });
}
