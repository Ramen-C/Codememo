import {
  type Dispatch,
  type FormEvent,
  type SetStateAction,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  analyzeMaterial,
  createMemoryUnit,
  deleteMaterial,
  deleteMemoryUnit,
  updateMemoryUnit,
} from "@/api";
import type { CodeSelection } from "@/components/CodeEditor";
import { emptyUnitForm } from "@/app/constants";
import {
  type AnalysisDraftState,
  buildAnalysisDraftState,
  buildUnitDraftFromGeneratedDraft,
  buildUnitDraftFromMaterial,
  buildUnitDraftFromUnit,
  buildUnitTagDraft,
  isGeneratedCardPrompt,
  normalizeTagDraft,
  resolveMaterialPrompt,
} from "@/app/unitDrafts";
import type { Tab } from "@/router/routeState";
import type {
  BrowseCard,
  BrowseMaterial,
  CardState,
  ClozeGap,
  CreateMemoryUnitInput,
  Material,
  MemoryUnit,
  UpdateSettingsInput,
} from "@/types";
import { buildBrowseCardRows } from "@/utils/browse";
import {
  buildPlaceholderHighlights,
  insertGapIntoCodeSnippet,
  removeGapFromCodeSnippet,
  syncGapMetadataFromCodeSnippet,
} from "@/utils/cloze";
import { asErrorMessage } from "@/utils/errors";

interface BrowseControllerOptions {
  materials: Material[];
  browseMaterials: BrowseMaterial[];
  browseCards: BrowseCard[];
  units: MemoryUnit[];
  selectedProjectId: number | null;
  setSelectedProjectId: Dispatch<SetStateAction<number | null>>;
  selectedBrowseMaterialId: number | null;
  setSelectedBrowseMaterialId: Dispatch<SetStateAction<number | null>>;
  selectedBrowseCardId: number | null;
  setSelectedBrowseCardId: Dispatch<SetStateAction<number | null>>;
  settingsForm: UpdateSettingsInput;
  routeBrowseCardId: number | null;
  activeTab: Tab | null;
  refreshOverview: () => Promise<void>;
  loadProjectWorkspace: (projectId: number) => Promise<void>;
  setErrorMessage: (value: string | null) => void;
  setNotice: (value: string | null) => void;
  onNavigateBrowse: (browseCardId?: number | null) => void;
  formatDueLabel: (value: string, cardState?: CardState | null) => string;
  formatProblemSource: (source: string | null) => string;
  formatDateTime: (value: string | null) => string;
}

export function useBrowseController({
  materials,
  browseMaterials,
  browseCards,
  units,
  selectedProjectId,
  setSelectedProjectId,
  selectedBrowseMaterialId,
  setSelectedBrowseMaterialId,
  selectedBrowseCardId,
  setSelectedBrowseCardId,
  settingsForm,
  routeBrowseCardId,
  activeTab,
  refreshOverview,
  loadProjectWorkspace,
  setErrorMessage,
  setNotice,
  onNavigateBrowse,
  formatDueLabel,
  formatProblemSource,
  formatDateTime,
}: BrowseControllerOptions) {
  const [contentSearch, setContentSearch] = useState("");
  const [unitForm, setUnitForm] =
    useState<Omit<CreateMemoryUnitInput, "projectId">>(emptyUnitForm);
  const [tagDraft, setTagDraft] = useState("");
  const [analysisDrafts, setAnalysisDrafts] = useState<AnalysisDraftState[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [analysisBusyId, setAnalysisBusyId] = useState<number | null>(null);
  const [sourceSelection, setSourceSelection] = useState<CodeSelection | null>(null);
  const [editingUnitId, setEditingUnitId] = useState<number | null>(null);

  function buildLinkedSourceFromCard(card: BrowseCard | null): Material | null {
    if (!card || card.materialId === null) {
      return null;
    }

    // The browse list no longer guarantees a full material snapshot per card.
    // When the heavy source text is omitted, fall back to the material lists instead.
    if (!card.materialRawContent?.trim()) {
      return null;
    }

    return {
      id: card.materialId,
      projectId: card.projectId,
      title: card.materialTitle?.trim() || card.title,
      sourceType: card.materialSourceType ?? "code",
      language: card.materialLanguage?.trim() || card.language,
      rawContent: card.materialRawContent ?? "",
      createdAt: card.createdAt,
      problemSource: card.materialProblemSource,
      problemExternalId: card.materialProblemExternalId,
      problemDisplayId: card.materialProblemDisplayId,
      problemUrl: card.materialProblemUrl,
      collectionTitle: card.materialCollectionTitle,
      problemDescription: card.materialProblemDescription,
      problemTags: card.materialProblemTags,
      problemDifficulty: card.materialProblemDifficulty,
    };
  }

  const selectedBrowseCard =
    browseCards.find((card) => card.id === selectedBrowseCardId) ?? null;
  const linkedSource =
    selectedBrowseCard?.materialId !== null && selectedBrowseCard?.materialId !== undefined
      ? buildLinkedSourceFromCard(selectedBrowseCard) ??
        browseMaterials.find((material) => material.id === selectedBrowseCard.materialId) ??
        null
      : browseMaterials.find((material) => material.id === selectedBrowseMaterialId) ?? null;
  const relatedBrowseCards =
    linkedSource === null
      ? []
      : [...browseCards]
          .filter((card) => card.materialId === linkedSource.id)
          .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  const linkedSourceDrafts =
    linkedSource === null
      ? []
      : analysisDrafts.filter((draft) => draft.materialId === linkedSource.id);
  const activeLinkedDraft =
    linkedSourceDrafts.find((draft) => draft.draftId === activeDraftId) ??
    linkedSourceDrafts[0] ??
    null;
  const hasPinnedDraftSource =
    selectedBrowseMaterialId !== null &&
    analysisDrafts.some((draft) => draft.materialId === selectedBrowseMaterialId);
  const contentSearchValue = contentSearch.trim().toLowerCase();
  const configuredGapLimit = Math.min(3, Math.max(1, settingsForm.defaultGapLimit));
  const browseRows = useMemo(
    () =>
      buildBrowseCardRows(
        browseCards.filter((card) => {
          if (!contentSearchValue) {
            return true;
          }

          const searchText = [
            card.projectName,
            card.title,
            card.prompt,
            card.hint,
            card.explanation,
            card.language,
            card.codeSnippet,
            card.materialTitle ?? "",
            card.materialLanguage ?? "",
            card.materialProblemDisplayId ?? "",
            card.materialProblemExternalId ?? "",
            card.materialProblemSource ?? "",
            ...card.tags,
          ]
            .join(" ")
            .toLowerCase();

          return searchText.includes(contentSearchValue);
        }),
      ),
    [browseCards, contentSearchValue],
  );
  const sourceHighlightRanges = buildPlaceholderHighlights(unitForm.codeSnippet);

  function getMaterialForUnit(materialId: number | null) {
    if (materialId === null) {
      return null;
    }

    const cardBackedSource = buildLinkedSourceFromCard(
      selectedBrowseCard?.materialId === materialId
        ? selectedBrowseCard
        : browseCards.find((card) => card.materialId === materialId) ?? null,
    );
    if (cardBackedSource) {
      return cardBackedSource;
    }

    return (
      browseMaterials.find((material) => material.id === materialId) ??
      materials.find((material) => material.id === materialId) ??
      null
    );
  }

  function buildPersistedUnitForm(nextValue: Omit<CreateMemoryUnitInput, "projectId">) {
    const linkedMaterial = getMaterialForUnit(nextValue.materialId);
    const normalizedTitle = nextValue.title.trim() || linkedMaterial?.title?.trim() || "未命名卡片";
    const normalizedPrompt =
      nextValue.prompt.trim() || resolveMaterialPrompt(linkedMaterial?.problemDescription);

    return {
      ...nextValue,
      title: normalizedTitle,
      prompt: normalizedPrompt,
      hint: nextValue.hint.trim(),
    };
  }

  useEffect(() => {
    setUnitForm((current) => ({
      ...current,
      materialId:
        current.materialId !== null &&
        materials.some((item) => item.id === current.materialId)
          ? current.materialId
          : materials[0]?.id ?? null,
    }));
  }, [materials]);

  useEffect(() => {
    if (selectedProjectId === null) {
      setSelectedBrowseMaterialId(null);
      setSelectedBrowseCardId(null);
      setAnalysisDrafts([]);
      setActiveDraftId(null);
      resetUnitDraft();
      return;
    }

    resetUnitDraft();
  }, [selectedProjectId]);

  useEffect(() => {
    if (routeBrowseCardId === null) {
      return;
    }

    setSelectedBrowseCardId(routeBrowseCardId);
  }, [routeBrowseCardId, setSelectedBrowseCardId]);

  useEffect(() => {
    if (browseCards.length === 0) {
      setSelectedBrowseCardId(null);
      return;
    }

    setSelectedBrowseCardId((current) => {
      if (current !== null && browseCards.some((card) => card.id === current)) {
        return current;
      }
      if (hasPinnedDraftSource) {
        return null;
      }
      return browseCards[0].id;
    });
  }, [browseCards, hasPinnedDraftSource, setSelectedBrowseCardId]);

  useEffect(() => {
    if (browseMaterials.length === 0) {
      setSelectedBrowseMaterialId(null);
      return;
    }

    setSelectedBrowseMaterialId((current) => {
      if (current !== null && browseMaterials.some((material) => material.id === current)) {
        return current;
      }
      return browseMaterials[0].id;
    });
  }, [browseMaterials, setSelectedBrowseMaterialId]);

  useEffect(() => {
    if (activeTab !== "browse") {
      return;
    }

    if (selectedBrowseCard) {
      openExistingUnit(selectedBrowseCard);
      if (selectedBrowseCard.projectId !== selectedProjectId) {
        setSelectedProjectId(selectedBrowseCard.projectId);
      }
      return;
    }

    if (linkedSource) {
      if (linkedSource.projectId !== selectedProjectId) {
        setSelectedProjectId(linkedSource.projectId);
      }
      syncUnitDraftForMaterial(linkedSource);
      return;
    }

    resetUnitDraft();
  }, [
    activeTab,
    selectedBrowseCard,
    linkedSource,
    selectedProjectId,
    setSelectedProjectId,
    units,
    analysisDrafts,
    activeDraftId,
  ]);

  function resetUnitDraft() {
    setEditingUnitId(null);
    setUnitForm((current) => ({
      ...emptyUnitForm,
      language: current.language || "C++",
      materialId: materials[0]?.id ?? null,
    }));
    setTagDraft("");
    setSourceSelection(null);
  }

  function applyAnalysisDraft(draft: AnalysisDraftState) {
    setEditingUnitId(null);
    setUnitForm(buildUnitDraftFromGeneratedDraft(draft));
    setTagDraft(draft.tagDraft);
    setSourceSelection(null);
  }

  function updateActiveAnalysisDraft(
    partial: Partial<
      Pick<
        AnalysisDraftState,
        | "title"
        | "prompt"
        | "answer"
        | "explanation"
        | "codeSnippet"
        | "language"
        | "hint"
        | "tags"
        | "gaps"
        | "sourceStartLine"
        | "sourceEndLine"
        | "tagDraft"
      >
    >,
  ) {
    if (!activeDraftId) {
      return;
    }
    setAnalysisDrafts((current) =>
      current.map((draft) =>
        draft.draftId === activeDraftId
          ? {
              ...draft,
              ...partial,
            }
          : draft,
      ),
    );
  }

  function selectAnalysisDraft(draftId: string) {
    const draft = analysisDrafts.find((item) => item.draftId === draftId);
    if (!draft) {
      return;
    }
    setActiveDraftId(draftId);
    applyAnalysisDraft(draft);
  }

  function openExistingUnit(unit: MemoryUnit) {
    const linkedMaterial = getMaterialForUnit(unit.materialId);
    const nextForm = buildUnitDraftFromUnit(unit);

    if (
      linkedMaterial &&
      resolveMaterialPrompt(linkedMaterial.problemDescription) &&
      isGeneratedCardPrompt(nextForm.prompt)
    ) {
      nextForm.prompt = resolveMaterialPrompt(linkedMaterial.problemDescription);
    }

    setEditingUnitId(unit.id);
    setUnitForm(nextForm);
    setTagDraft(unit.tags.join(", "));
    setSourceSelection(null);
  }

  function handleUnitFormChange(nextValue: Omit<CreateMemoryUnitInput, "projectId">) {
    setUnitForm(nextValue);
    if (editingUnitId === null) {
      updateActiveAnalysisDraft({
        title: nextValue.title,
        prompt: nextValue.prompt,
        answer: nextValue.answer,
        explanation: nextValue.explanation,
        codeSnippet: nextValue.codeSnippet,
        language: nextValue.language,
        hint: nextValue.hint,
        tags: nextValue.tags,
        gaps: nextValue.gaps,
        sourceStartLine: nextValue.sourceStartLine,
        sourceEndLine: nextValue.sourceEndLine,
      });
    }
  }

  function handleTagDraftChange(nextValue: string) {
    setTagDraft(nextValue);
    if (editingUnitId === null) {
      updateActiveAnalysisDraft({
        tagDraft: nextValue,
        tags: normalizeTagDraft(nextValue),
      });
    }
  }

  function syncUnitDraftForMaterial(material: Material | null) {
    if (!material) {
      resetUnitDraft();
      return;
    }

    const relatedDraft =
      analysisDrafts.find((draft) => draft.materialId === material.id && draft.draftId === activeDraftId) ??
      analysisDrafts.find((draft) => draft.materialId === material.id) ??
      null;
    if (relatedDraft) {
      applyAnalysisDraft(relatedDraft);
      if (activeDraftId !== relatedDraft.draftId) {
        setActiveDraftId(relatedDraft.draftId);
      }
      return;
    }

    setEditingUnitId(null);
    setUnitForm(buildUnitDraftFromMaterial(material));
    setTagDraft(buildUnitTagDraft(material));
    setSourceSelection(null);
  }

  async function handleAnalyzeMaterial(material: Material) {
    const existingUnitCount = units.filter((unit) => unit.materialId === material.id).length;
    const promptDraft =
      resolveMaterialPrompt(material.problemDescription) ||
      (unitForm.materialId === material.id && !isGeneratedCardPrompt(unitForm.prompt)
        ? unitForm.prompt.trim()
        : "");
    setErrorMessage(null);
    setAnalysisBusyId(material.id);
    try {
      const batch = await analyzeMaterial({ materialId: material.id });
      const drafts = batch.drafts.map((draft) =>
        buildAnalysisDraftState(draft, {
          materialTitle: material.title,
          prompt: promptDraft,
        }),
      );
      const firstDraft = drafts[0] ?? null;
      setAnalysisDrafts(drafts);
      setActiveDraftId(firstDraft?.draftId ?? null);
      if (firstDraft) {
        applyAnalysisDraft(firstDraft);
      } else {
        resetUnitDraft();
      }
      setSelectedBrowseCardId(null);
      setSelectedBrowseMaterialId(material.id);
      setSourceSelection(null);
      onNavigateBrowse();
      try {
        await Promise.all([refreshOverview(), loadProjectWorkspace(material.projectId)]);
      } catch (refreshError) {
        setErrorMessage(asErrorMessage(refreshError));
      }
      setNotice(
        existingUnitCount > 0
          ? `已重新分析「${material.title}」，并删除原有 ${existingUnitCount} 张旧卡片及其复习记录。现在可以在右侧继续编辑新的卡片。`
          : `已根据语法分析生成 1 张待编辑卡片。你可以在右侧继续调整后保存。`,
      );
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setAnalysisBusyId(null);
    }
  }

  function handleRemoveGap(gapToRemove: ClozeGap) {
    handleUnitFormChange(removeGapFromCodeSnippet(unitForm, gapToRemove));
  }

  function handleAddGapFromSelection() {
    if (!sourceSelection) {
      return;
    }

    const trimmed = sourceSelection.text.trim();
    if (!trimmed) {
      setErrorMessage("请先在代码区里选中一段非空代码，再设为空位。");
      return;
    }
    if (unitForm.gaps.length >= configuredGapLimit) {
      setErrorMessage(`每张卡片当前最多保留 ${configuredGapLimit} 个空位。`);
      return;
    }

    const overlap = sourceHighlightRanges.some(
      (range) => sourceSelection.from < range.to && sourceSelection.to > range.from,
    );
    if (overlap) {
      setErrorMessage("当前选区与已有空位重叠，请换一段代码或先删除旧空位。");
      return;
    }

    handleUnitFormChange(insertGapIntoCodeSnippet(unitForm, sourceSelection));
    setSourceSelection(null);
    setNotice("已把当前选区加入空位，代码区已经同步更新。");
  }

  async function handleUnitSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedProjectId === null) {
      setErrorMessage("请先选择一个项目，再创建卡片。");
      return;
    }

    const normalizedTags = normalizeTagDraft(tagDraft);
    const normalizedUnitForm = buildPersistedUnitForm(unitForm);
    const missingPlaceholders = normalizedUnitForm.gaps.filter(
      (gap) => !normalizedUnitForm.codeSnippet.includes(gap.placeholder),
    );

    if (missingPlaceholders.length > 0) {
      setErrorMessage("代码片段里缺少部分空位占位符，请重新调整代码或空位列表后再保存。");
      return;
    }

    setErrorMessage(null);
    try {
      let savedUnit: MemoryUnit;
      if (editingUnitId !== null) {
        savedUnit = await updateMemoryUnit({
          id: editingUnitId,
          projectId: selectedProjectId,
          ...normalizedUnitForm,
          tags: normalizedTags,
        });
        setNotice("卡片已更新。");
      } else {
        savedUnit = await createMemoryUnit({
          projectId: selectedProjectId,
          ...normalizedUnitForm,
          tags: normalizedTags,
        });
        const isSavingFromAnalysisDraft =
          activeDraftId !== null &&
          analysisDrafts.some(
            (draft) =>
              draft.draftId === activeDraftId && draft.materialId === normalizedUnitForm.materialId,
          );
        if (isSavingFromAnalysisDraft) {
          setAnalysisDrafts([]);
          setActiveDraftId(null);
        }
        setNotice("卡片已创建，系统已经将它纳入 FSRS 调度。");
      }
      setSelectedBrowseCardId(savedUnit.id);
      if (savedUnit.materialId !== null) {
        setSelectedBrowseMaterialId(savedUnit.materialId);
      }
      onNavigateBrowse(savedUnit.id);
      await Promise.all([refreshOverview(), loadProjectWorkspace(selectedProjectId)]);
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    }
  }

  async function handleDeleteUnit(unit: MemoryUnit) {
    setErrorMessage(null);
    try {
      if (unit.materialId !== null) {
        await deleteMaterial(unit.materialId);
        handleMaterialDeleted(unit.materialId);
      } else {
        await deleteMemoryUnit(unit.id);
      }
      if (editingUnitId === unit.id) {
        setEditingUnitId(null);
      }
      if (selectedBrowseCardId === unit.id) {
        setSelectedBrowseCardId(null);
        onNavigateBrowse();
      }
      setNotice(
        unit.materialId !== null
          ? `已删除卡片「${unit.title}」，对应的完整源码、原题快照和复习记录也已一起清理。`
          : `已删除卡片「${unit.title}」。`,
      );
      if (selectedProjectId !== null) {
        await Promise.all([refreshOverview(), loadProjectWorkspace(selectedProjectId)]);
      }
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    }
  }

  function selectBrowseCard(card: BrowseCard) {
    setSelectedBrowseCardId(card.id);
    if (card.materialId !== null) {
      setSelectedBrowseMaterialId(card.materialId);
    }
    if (card.projectId !== selectedProjectId) {
      setSelectedProjectId(card.projectId);
    }
    onNavigateBrowse(card.id);
  }

  function handleMaterialDeleted(materialId: number) {
    if (selectedBrowseMaterialId === materialId) {
      setSelectedBrowseMaterialId(null);
    }
    if (selectedBrowseCard?.materialId === materialId) {
      setSelectedBrowseCardId(null);
    }
    setAnalysisDrafts((current) =>
      current.filter((draft) => draft.materialId !== materialId),
    );
    if (analysisDrafts.some((draft) => draft.materialId === materialId)) {
      setActiveDraftId(null);
    }
    if (unitForm.materialId === materialId) {
      setEditingUnitId(null);
    }
  }

  return {
    handleAnalyzeMaterial,
    handleMaterialDeleted,
    browsePageProps: {
      hasMaterials: browseCards.length > 0 || browseMaterials.length > 0,
    },
    browseRailProps: {
      browseRows,
      contentSearch,
      selectedBrowseCardId,
      onContentSearchChange: setContentSearch,
      onSelectCard: selectBrowseCard,
      formatProblemSource,
      formatDueLabel,
      formatDateTime,
    },
    browseDetailProps: {
      selectedBrowseCard,
      linkedSource,
      siblingCards: relatedBrowseCards,
      analysisDrafts: linkedSourceDrafts,
      activeDraftId: activeLinkedDraft?.draftId ?? null,
      analysisBusy: analysisBusyId === linkedSource?.id,
      editingUnitId,
      unitForm,
      gapLimit: configuredGapLimit,
      tagDraft,
      sourceSelection,
      sourceHighlightRanges,
      onAnalyzeMaterial: () => {
        if (linkedSource) {
          void handleAnalyzeMaterial(linkedSource);
        }
      },
      onSelectDraft: (draftId: string) => selectAnalysisDraft(draftId),
      onAddGapFromSelection: handleAddGapFromSelection,
      onSourceSelectionChange: setSourceSelection,
      onRemoveGap: handleRemoveGap,
      onUnitFormChange: (nextValue: Omit<CreateMemoryUnitInput, "projectId">) => {
        handleUnitFormChange(
          nextValue.codeSnippet !== unitForm.codeSnippet
            ? syncGapMetadataFromCodeSnippet(nextValue, nextValue.codeSnippet)
            : nextValue,
        );
      },
      onTagDraftChange: handleTagDraftChange,
      onSubmit: handleUnitSubmit,
      onDeleteEditingUnit: () => {
        const unit = browseCards.find((item) => item.id === editingUnitId);
        if (unit) {
          void handleDeleteUnit(unit);
        }
      },
      formatProblemSource,
      formatDueLabel,
    },
  };
}
