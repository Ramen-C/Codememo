export type UnitType = "cloze";

export type ReviewRating = "again" | "hard" | "good" | "easy";
export type CardState = "new" | "learning" | "review";
export type FsrsParameterSource = "default" | "optimized";
export type FsrsOptimizationStrategy =
  | "default_fallback"
  | "initialized_only"
  | "trained";

export interface DashboardStats {
  totalProjects: number;
  totalMaterials: number;
  totalUnits: number;
  dueNow: number;
  reviewedToday: number;
  upcomingThisWeek: number;
}

export interface RetentionBucket {
  label: string;
  attempts: number;
  passed: number;
  passRate: number;
}

export interface RetrievabilityPoint {
  unitId: number;
  title: string;
  probability: number;
}

export interface DistributionBucket {
  label: string;
  count: number;
}

export interface LearningAnalytics {
  targetRetention: number;
  retentionTable: RetentionBucket[];
  retrievabilityChart: RetrievabilityPoint[];
  retrievabilityDistribution: DistributionBucket[];
  averageRetrievability: number | null;
  retrievabilityBelowTargetCount: number;
  stabilityDistribution: DistributionBucket[];
  averageStabilityDays: number | null;
  difficultyDistribution: DistributionBucket[];
  averageDifficulty: number | null;
  ratingDistribution: DistributionBucket[];
}

export interface StudyActivityPoint {
  date: string;
  count: number;
}

export interface StudyActivity {
  year: number;
  availableYears: number[];
  points: StudyActivityPoint[];
}

export interface AppSettings {
  dailyNewLimit: number;
  dailyReviewLimit: number;
  nextDayStart: string;
  learningSteps: string;
  relearningSteps: string;
  desiredRetention: number;
  cacheTtlHours: number;
  preferCache: boolean;
  autoOpenDraftAfterAnalysis: boolean;
  defaultGapLimit: number;
}

export interface UpdateSettingsInput {
  dailyNewLimit: number;
  dailyReviewLimit: number;
  nextDayStart: string;
  learningSteps: string;
  relearningSteps: string;
  desiredRetention: number;
  cacheTtlHours: number;
  preferCache: boolean;
  autoOpenDraftAfterAnalysis: boolean;
  defaultGapLimit: number;
}

export interface ImportCacheClearResult {
  collections: number;
  problems: number;
  details: number;
}

export interface LeetcodeAuthStatus {
  authorized: boolean;
  username: string | null;
  userSlug: string | null;
  checkedAt: string;
}

export interface LeetcodeLatestAcceptedSubmission {
  submissionId: string;
  submissionUrl: string;
  status: string;
  language: string | null;
  code: string;
  username: string | null;
  fetchedAt: string;
}

export interface FsrsEvaluation {
  activeParameterSource: FsrsParameterSource;
  reviewLogCount: number;
  fsrsItemCount: number;
  longTermReviewCount: number;
  activeLogLoss: number | null;
  activeRmseBins: number | null;
  defaultLogLoss: number | null;
  defaultRmseBins: number | null;
  evaluatedAt: string;
}

export interface FsrsStatus {
  activeParameterSource: FsrsParameterSource;
  hasOptimizedParameters: boolean;
  lastOptimizedAt: string | null;
  lastEvaluation: FsrsEvaluation | null;
}

export interface FsrsOptimizationResult {
  status: FsrsStatus;
  strategy: FsrsOptimizationStrategy;
  parameters: number[];
}

export interface AnalyzeMaterialInput {
  materialId: number;
}

export interface ProjectSummary {
  id: number;
  name: string;
  primaryLanguage: string;
  description: string;
  createdAt: string;
  materialCount: number;
  unitCount: number;
  dueCount: number;
}

export interface Material {
  id: number;
  projectId: number;
  title: string;
  sourceType: string;
  language: string;
  rawContent: string;
  createdAt: string;
  problemSource: string | null;
  problemExternalId: string | null;
  problemDisplayId: string | null;
  problemUrl: string | null;
  collectionTitle: string | null;
  problemDescription: string | null;
  problemTags: string[];
  problemDifficulty: string | null;
}

export type BrowseMaterial = Material & {
  projectName: string;
  dueAt: string | null;
  cardState: CardState | null;
};

export type BrowseCard = MemoryUnit;

export type ImportSource = "luogu" | "leetcode" | "custom";

export interface SourceCapabilities {
  supportsCollectionImport: boolean;
  supportsProblemIdImport: boolean;
  supportsSlugImport: boolean;
}

export interface ImportCollection {
  source: string;
  externalId: string;
  title: string;
  description: string | null;
  url: string | null;
  problemCount: number | null;
}

export interface ProblemBrief {
  source: string;
  externalId: string;
  displayId: string | null;
  title: string;
  slug: string | null;
  url: string | null;
  difficulty: string | null;
  tags: string[];
}

export interface ProblemSample {
  input: string;
  output: string;
  explanation: string | null;
}

export interface ProblemDetail {
  source: string;
  externalId: string;
  displayId: string | null;
  title: string;
  slug: string | null;
  url: string | null;
  description: string;
  inputSpec: string | null;
  outputSpec: string | null;
  samples: ProblemSample[];
  tags: string[];
  difficulty: string | null;
}

export interface ClozeGap {
  index: number;
  placeholder: string;
  answer: string;
  line: number;
  startColumn: number;
  endColumn: number;
  label: string;
}

export interface MemoryUnit {
  id: number;
  projectId: number;
  projectName: string;
  materialId: number | null;
  materialTitle: string | null;
  materialSourceType: string | null;
  materialLanguage: string | null;
  materialRawContent: string | null;
  materialProblemSource: string | null;
  materialProblemExternalId: string | null;
  materialProblemDisplayId: string | null;
  materialProblemUrl: string | null;
  materialCollectionTitle: string | null;
  materialProblemDescription: string | null;
  materialProblemTags: string[];
  materialProblemDifficulty: string | null;
  unitType: UnitType;
  title: string;
  prompt: string;
  answer: string;
  explanation: string;
  codeSnippet: string;
  language: string;
  hint: string;
  tags: string[];
  gaps: ClozeGap[];
  sourceStartLine: number;
  sourceEndLine: number;
  createdAt: string;
  updatedAt: string;
  dueAt: string;
  lastReviewAt: string | null;
  stability: number | null;
  difficulty: number | null;
  reps: number;
  lapses: number;
  cardState: CardState;
  learningStep: number;
  retrievability: number | null;
}

export interface ReviewQueue {
  items: MemoryUnit[];
  totalDue: number;
  newDueCount: number;
  reviewDueCount: number;
}

export interface ReviewOutcome {
  suggestedRating: ReviewRating;
  appliedRating: ReviewRating;
  nextDueAt: string;
  nextDueLabel: string;
  remainingDueCount: number;
  scheduledState: CardState;
}

export interface GeneratedClozeUnitDraft {
  draftId: string;
  materialId: number;
  materialTitle: string;
  focusLabel: string;
  title: string;
  prompt: string;
  answer: string;
  explanation: string;
  codeSnippet: string;
  language: string;
  hint: string;
  tags: string[];
  gaps: ClozeGap[];
  sourceStartLine: number;
  sourceEndLine: number;
}

export interface GeneratedClozeDraftBatch {
  materialId: number;
  materialTitle: string;
  drafts: GeneratedClozeUnitDraft[];
}

export interface CreateProjectInput {
  name: string;
  primaryLanguage: string;
  description: string;
}

export interface UpdateProjectInput extends CreateProjectInput {
  id: number;
}

export interface CreateMaterialInput {
  projectId: number;
  title: string;
  sourceType: string;
  language: string;
  rawContent: string;
}

export interface UpdateMaterialInput extends CreateMaterialInput {
  id: number;
}

export interface CreateMaterialFromProblemInput {
  projectId: number;
  title: string;
  sourceType: string;
  language: string;
  rawContent: string;
  source: string;
  problemExternalId: string;
  problemDisplayId: string | null;
  problemUrl: string | null;
  collectionExternalId: string | null;
  collectionTitle: string | null;
  problemDescription: string | null;
  tags: string[];
  difficulty: string | null;
}

export interface CreateMemoryUnitInput {
  projectId: number;
  materialId: number | null;
  title: string;
  prompt: string;
  answer: string;
  explanation: string;
  codeSnippet: string;
  language: string;
  hint: string;
  tags: string[];
  gaps: ClozeGap[];
  sourceStartLine: number;
  sourceEndLine: number;
}

export interface UpdateMemoryUnitInput extends CreateMemoryUnitInput {
  id: number;
}

export interface ReviewSubmission {
  unitId: number;
  selfRating: ReviewRating;
  isCorrect: boolean;
  matchedCount: number;
  totalCount: number;
  hintCount: number;
  editCount: number;
  answerRevealed: boolean;
  elapsedSeconds: number;
}
