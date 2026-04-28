import type {
  CardState,
  CreateMaterialInput,
  CreateMemoryUnitInput,
  CreateProjectInput,
  ImportSource,
  ReviewRating,
  SourceCapabilities,
  UpdateSettingsInput,
} from "@/types";

export type OnlineImportMode = "collection" | "single";

export const ratingLabels: Record<ReviewRating, { title: string; note: string }> = {
  again: { title: "忘记", note: "需要尽快重新安排" },
  hard: { title: "困难", note: "记起来了，但代价很高" },
  good: { title: "记得", note: "能回忆，状态还可以" },
  easy: { title: "简单", note: "流畅完成，适合拉长间隔" },
};

export const cardStateLabels: Record<CardState, string> = {
  new: "新卡",
  learning: "初学阶段",
  review: "复习阶段",
};

export const importSourceOptions: Array<{ id: ImportSource; label: string; note: string }> = [
  { id: "luogu", label: "洛谷", note: "支持题单导入和题号导入" },
  { id: "leetcode", label: "LeetCode", note: "支持官方题单和题目链接 / slug 导入" },
  { id: "custom", label: "自定义", note: "手动填写题号和题目描述，保存自己的代码材料" },
];

export const emptyProjectForm: CreateProjectInput = {
  name: "",
  primaryLanguage: "C++",
  description: "",
};

export const emptyMaterialForm: Omit<CreateMaterialInput, "projectId"> = {
  title: "",
  sourceType: "code",
  language: "",
  rawContent: "",
};

export const emptyUnitForm: Omit<CreateMemoryUnitInput, "projectId"> = {
  materialId: null,
  title: "",
  prompt: "",
  answer: "",
  explanation: "",
  codeSnippet: "",
  language: "C++",
  hint: "",
  tags: [],
  gaps: [],
  sourceStartLine: 1,
  sourceEndLine: 1,
};

export const defaultSettings: UpdateSettingsInput = {
  dailyNewLimit: 10,
  dailyReviewLimit: 100,
  nextDayStart: "00:00",
  learningSteps: "1m 10m",
  relearningSteps: "10m",
  desiredRetention: 0.9,
  cacheTtlHours: 24,
  preferCache: true,
  autoOpenDraftAfterAnalysis: true,
  defaultGapLimit: 3,
};

export const currentCalendarYear = new Date().getFullYear();

export const customSourceCapabilities: SourceCapabilities = {
  supportsCollectionImport: false,
  supportsProblemIdImport: true,
  supportsSlugImport: false,
};
