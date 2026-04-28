import type {
  CreateMemoryUnitInput,
  GeneratedClozeUnitDraft,
  Material,
  MemoryUnit,
} from "@/types";

export type AnalysisDraftState = GeneratedClozeUnitDraft & {
  tagDraft: string;
};

export function isGeneratedCardPrompt(value: string) {
  const normalized = value.trim();

  return (
    normalized.startsWith("请补全下面代码中围绕") ||
    normalized.startsWith("请结合题目要求，补全下面代码中的")
  );
}

export function resolveMaterialPrompt(materialDescription: string | null | undefined) {
  return materialDescription?.trim() || "";
}

export function buildAnalysisDraftState(
  draft: GeneratedClozeUnitDraft,
  options: {
    materialTitle: string;
    prompt: string;
  },
): AnalysisDraftState {
  return {
    ...draft,
    materialTitle: options.materialTitle,
    title: options.materialTitle,
    prompt: options.prompt,
    explanation: "",
    hint: "",
    tags: [],
    tagDraft: "",
  };
}

export function getLatestUnitForMaterial(materialId: number, unitRows: MemoryUnit[]) {
  return (
    [...unitRows]
      .filter((unit) => unit.materialId === materialId)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0] ?? null
  );
}

export function buildUnitDraftFromUnit(
  unit: MemoryUnit,
): Omit<CreateMemoryUnitInput, "projectId"> {
  return {
    materialId: unit.materialId,
    title: unit.title,
    prompt: unit.prompt,
    answer: unit.answer,
    explanation: unit.explanation,
    codeSnippet: unit.codeSnippet,
    language: unit.language,
    hint: unit.hint,
    tags: unit.tags,
    gaps: unit.gaps,
    sourceStartLine: unit.sourceStartLine,
    sourceEndLine: unit.sourceEndLine,
  };
}

export function buildUnitDraftFromGeneratedDraft(
  draft: GeneratedClozeUnitDraft,
): Omit<CreateMemoryUnitInput, "projectId"> {
  return {
    materialId: draft.materialId,
    title: draft.title,
    prompt: draft.prompt,
    answer: draft.answer,
    explanation: draft.explanation,
    codeSnippet: draft.codeSnippet,
    language: draft.language,
    hint: draft.hint,
    tags: draft.tags,
    gaps: draft.gaps,
    sourceStartLine: draft.sourceStartLine,
    sourceEndLine: draft.sourceEndLine,
  };
}

export function buildUnitDraftFromMaterial(
  material: Material,
): Omit<CreateMemoryUnitInput, "projectId"> {
  const totalLines = material.rawContent.split(/\r?\n/).length;

  return {
    materialId: material.id,
    title: material.title,
    prompt: resolveMaterialPrompt(material.problemDescription),
    answer: "",
    explanation: "",
    codeSnippet: material.rawContent,
    language: material.language,
    hint: "",
    tags: [],
    gaps: [],
    sourceStartLine: 1,
    sourceEndLine: totalLines,
  };
}

export function buildUnitTagDraft(_material: Material) {
  return "";
}

export function normalizeTagDraft(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
