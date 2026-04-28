import { useCallback, useEffect, useState } from "react";

import {
  analyzeMaterial,
  createMemoryUnit,
  createMaterialFromProblem,
  fetchProblemDetail,
  getSourceCapabilities,
  importLatestLeetcodeSubmission,
  listCollectionProblems,
  listSourceCollections,
  openLeetcodeAuthWindow,
} from "@/api";
import {
  customSourceCapabilities,
  type OnlineImportMode,
} from "@/app/constants";
import type { StudioEntry } from "@/router/routeState";
import type {
  CreateMaterialFromProblemInput,
  ImportCollection,
  ImportSource,
  Material,
  ProblemBrief,
  ProblemDetail,
  ProjectSummary,
  SourceCapabilities,
} from "@/types";
import { resolveCodeLanguage } from "@/utils/codeLanguage";
import { asErrorMessage } from "@/utils/errors";
import {
  buildCustomProblemDetail,
  buildProblemReferenceMarkdown,
} from "@/utils/problem";

const LEETCODE_IMPORT_TIMEOUT_MS = 30_000;

interface ImportControllerOptions {
  selectedProjectId: number | null;
  selectedProject: ProjectSummary | null;
  editingMaterialId: number | null;
  refreshOverview: () => Promise<void>;
  loadProjectWorkspace: (projectId: number) => Promise<void>;
  setErrorMessage: (value: string | null) => void;
  setNotice: (value: string | null) => void;
  onImportedCardReady: (payload: {
    projectId: number;
    materialId: number;
    unitId: number;
  }) => void;
}

export function useImportController({
  selectedProjectId,
  selectedProject,
  editingMaterialId,
  refreshOverview,
  loadProjectWorkspace,
  setErrorMessage,
  setNotice,
  onImportedCardReady,
}: ImportControllerOptions) {
  const [studioEntry, setStudioEntry] = useState<StudioEntry>("quick");
  const [importSource, setImportSource] = useState<ImportSource>("luogu");
  const [sourceCapabilities, setSourceCapabilities] = useState<SourceCapabilities | null>(null);
  const [onlineImportMode, setOnlineImportMode] = useState<OnlineImportMode>("collection");
  const [collections, setCollections] = useState<ImportCollection[]>([]);
  const [collectionLoading, setCollectionLoading] = useState(false);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>("");
  const [expandedCollectionId, setExpandedCollectionId] = useState<string>("");
  const [collectionProblems, setCollectionProblems] = useState<ProblemBrief[]>([]);
  const [problemListLoading, setProblemListLoading] = useState(false);
  const [problemSearch, setProblemSearch] = useState("");
  const [selectedProblemKey, setSelectedProblemKey] = useState<string>("");
  const [problemDetail, setProblemDetail] = useState<ProblemDetail | null>(null);
  const [problemDetailLoading, setProblemDetailLoading] = useState(false);
  const [singleProblemKey, setSingleProblemKey] = useState("");
  const [customProblemId, setCustomProblemId] = useState("自定义");
  const [customProblemDescription, setCustomProblemDescription] = useState("");
  const [importMaterialTitle, setImportMaterialTitle] = useState("");
  const [lastSuggestedImportTitle, setLastSuggestedImportTitle] = useState("");
  const [importMaterialCode, setImportMaterialCode] = useState("");
  const [importSaveBusy, setImportSaveBusy] = useState(false);
  const [openingLeetcodeAuth, setOpeningLeetcodeAuth] = useState(false);
  const [readingLatestLeetcodeSubmission, setReadingLatestLeetcodeSubmission] =
    useState(false);

  const selectedCollection =
    collections.find((collection) => collection.externalId === selectedCollectionId) ?? null;
  const filteredCollectionProblems = collectionProblems.filter((problem) => {
    const keyword = problemSearch.trim().toLowerCase();
    if (!keyword) {
      return true;
    }
    return [problem.title, problem.displayId ?? "", problem.externalId, ...problem.tags]
      .join(" ")
      .toLowerCase()
      .includes(keyword);
  });
  const detectedImportMaterialLanguage = resolveCodeLanguage(
    importMaterialCode,
    selectedProject?.primaryLanguage || "C++",
  );
  const previewProblemDetail =
    importSource === "custom"
      ? buildCustomProblemDetail(
          customProblemId,
          importMaterialTitle,
          customProblemDescription,
          detectedImportMaterialLanguage,
        )
      : problemDetail;
  const currentLeetcodeSlug =
    importSource === "leetcode"
      ? previewProblemDetail?.slug ?? previewProblemDetail?.url ?? ""
      : "";

  useEffect(() => {
    if (editingMaterialId !== null) {
      return;
    }
    void loadSourceCapabilities(importSource);
  }, [editingMaterialId, importSource]);

  useEffect(() => {
    if (editingMaterialId !== null) {
      return;
    }
    if (importSource === "custom") {
      setCollections([]);
      setSelectedCollectionId("");
      setExpandedCollectionId("");
      setCollectionProblems([]);
      setSelectedProblemKey("");
      return;
    }
    if (!sourceCapabilities?.supportsCollectionImport || onlineImportMode !== "collection") {
      setCollections([]);
      setSelectedCollectionId("");
      setExpandedCollectionId("");
      setCollectionProblems([]);
      setSelectedProblemKey("");
      return;
    }
    void loadCollections(importSource);
  }, [editingMaterialId, importSource, onlineImportMode, sourceCapabilities]);

  useEffect(() => {
    if (editingMaterialId !== null) {
      return;
    }
    if (importSource === "custom") {
      setCollectionProblems([]);
      setSelectedProblemKey("");
      setProblemDetail(null);
      return;
    }
    if (onlineImportMode !== "collection") {
      setCollectionProblems([]);
      setSelectedProblemKey("");
      return;
    }
    if (!selectedCollectionId) {
      setCollectionProblems([]);
      setSelectedProblemKey("");
      setProblemDetail(null);
      return;
    }
    void loadCollectionProblemsForSelection(importSource, selectedCollectionId);
  }, [editingMaterialId, importSource, onlineImportMode, selectedCollectionId]);

  async function loadSourceCapabilities(source: ImportSource) {
    if (source === "custom") {
      setSourceCapabilities(customSourceCapabilities);
      setOnlineImportMode("single");
      return;
    }
    try {
      const capabilities = await getSourceCapabilities(source);
      setSourceCapabilities(capabilities);
      setOnlineImportMode(capabilities.supportsCollectionImport ? "collection" : "single");
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    }
  }

  async function loadCollections(source: ImportSource, forceRefresh = false) {
    setCollectionLoading(true);
    try {
      const rows = await listSourceCollections(source, forceRefresh);
      setCollections(rows);
      const nextCollectionId = (() => {
        if (rows.length === 0) {
          return "";
        }
        if (
          expandedCollectionId &&
          rows.some((item) => item.externalId === expandedCollectionId)
        ) {
          return expandedCollectionId;
        }
        if (
          selectedCollectionId &&
          rows.some((item) => item.externalId === selectedCollectionId)
        ) {
          return selectedCollectionId;
        }
        return rows[0].externalId;
      })();
      setSelectedCollectionId((current) => {
        if (rows.length === 0) {
          return "";
        }
        if (current && rows.some((item) => item.externalId === current)) {
          return current;
        }
        return rows[0].externalId;
      });
      setExpandedCollectionId(nextCollectionId);
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setCollectionLoading(false);
    }
  }

  async function loadCollectionProblemsForSelection(
    source: ImportSource,
    collectionId: string,
    forceRefresh = false,
  ) {
    setProblemListLoading(true);
    try {
      const rows = await listCollectionProblems(source, collectionId, forceRefresh);
      setCollectionProblems(rows);
      setSelectedProblemKey((current) =>
        current && rows.some((item) => item.externalId === current) ? current : "",
      );
      setProblemDetail((current) =>
        current && rows.some((item) => item.externalId === current.externalId) ? current : null,
      );
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setProblemListLoading(false);
    }
  }

  async function handleSelectProblem(
    source: ImportSource,
    key: string,
    options?: {
      forceRefresh?: boolean;
      preserveCode?: boolean;
      skipDraftConfirm?: boolean;
    },
  ) {
    const normalizedKey = key.trim();
    if (!normalizedKey) {
      return;
    }

    const currentProblemKey = problemDetail?.externalId ?? selectedProblemKey;
    const previousProblemTitle = problemDetail?.title ?? "";
    const isSwitchingProblem =
      Boolean(currentProblemKey) && currentProblemKey !== normalizedKey;
    const shouldClearDraft = isSwitchingProblem && !options?.preserveCode;

    if (
      shouldClearDraft &&
      importMaterialCode.trim() &&
      !options?.skipDraftConfirm &&
      !window.confirm("当前已有未保存的源码草稿。切换题目后将清空源码，是否继续？")
    ) {
      return;
    }

    setProblemDetailLoading(true);
    setErrorMessage(null);
    try {
      const detail = await fetchProblemDetail(
        source,
        normalizedKey,
        options?.forceRefresh ?? false,
      );
      setProblemDetail(detail);
      setSelectedProblemKey(detail.externalId);
      const normalizedCurrentTitle = importMaterialTitle.trim();
      const shouldSyncMaterialTitle =
        !normalizedCurrentTitle ||
        normalizedCurrentTitle === previousProblemTitle ||
        normalizedCurrentTitle === lastSuggestedImportTitle ||
        isSwitchingProblem;
      if (shouldSyncMaterialTitle) {
        setImportMaterialTitle(detail.title);
        setLastSuggestedImportTitle(detail.title);
      }
      if (shouldClearDraft) {
        setImportMaterialCode("");
      }
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setProblemDetailLoading(false);
    }
  }

  function resetImportWorkbench() {
    setProblemDetail(null);
    setSelectedProblemKey("");
    setSingleProblemKey("");
    setCustomProblemId("自定义");
    setCustomProblemDescription("");
    setImportMaterialTitle("");
    setLastSuggestedImportTitle("");
    setImportMaterialCode("");
  }

  async function handleCreateImportedMaterial() {
    if (selectedProjectId === null) {
      setErrorMessage("请先选择一个项目，再导入题目。");
      return;
    }
    const projectId = selectedProjectId;
    const effectiveProblemDetail =
      importSource === "custom"
        ? ({
            source: "custom",
            externalId: customProblemId.trim() || "自定义",
            displayId: customProblemId.trim() || "自定义",
            title: importMaterialTitle.trim() || "自定义题目",
            slug: null,
            url: null,
            description: customProblemDescription.trim(),
            inputSpec: null,
            outputSpec: null,
            samples: [],
            tags: [],
            difficulty: null,
          } satisfies ProblemDetail)
        : problemDetail;

    if (!effectiveProblemDetail) {
      setErrorMessage("请先选择一题，并加载题目描述。");
      return;
    }
    if (!importMaterialCode.trim()) {
      setErrorMessage("请先粘贴这道题对应的完整源码，再生成卡片。");
      return;
    }

    setImportSaveBusy(true);
    setErrorMessage(null);
    let createdMaterial: Material | null = null;
    try {
      const input: CreateMaterialFromProblemInput = {
        projectId,
        title: importMaterialTitle.trim() || effectiveProblemDetail.title,
        sourceType: "code",
        language: detectedImportMaterialLanguage,
        rawContent: importMaterialCode,
        source: importSource,
        problemExternalId: effectiveProblemDetail.externalId,
        problemDisplayId: effectiveProblemDetail.displayId,
        problemUrl: effectiveProblemDetail.url,
        collectionExternalId:
          importSource !== "custom" && onlineImportMode === "collection"
            ? selectedCollection?.externalId ?? null
            : null,
        collectionTitle:
          importSource !== "custom" && onlineImportMode === "collection"
            ? selectedCollection?.title ?? null
            : null,
        problemDescription: buildProblemReferenceMarkdown(effectiveProblemDetail),
        tags: effectiveProblemDetail.tags,
        difficulty: effectiveProblemDetail.difficulty,
      };
      const material = await createMaterialFromProblem(input);
      createdMaterial = material;
      const batch = await analyzeMaterial({ materialId: material.id });
      const firstDraft = batch.drafts[0] ?? null;

      if (!firstDraft) {
        throw new Error(
          "完整源码已保存，但暂时没能分析出可用卡片。请到浏览页重新生成，或调整源码后再试。",
        );
      }

      const savedUnit = await createMemoryUnit({
        projectId,
        materialId: material.id,
        title: material.title,
        prompt: material.problemDescription?.trim() || firstDraft.prompt,
        answer: firstDraft.answer,
        explanation: "",
        codeSnippet: firstDraft.codeSnippet,
        language: firstDraft.language,
        hint: "",
        tags: [],
        gaps: firstDraft.gaps,
        sourceStartLine: firstDraft.sourceStartLine,
        sourceEndLine: firstDraft.sourceEndLine,
      });

      await Promise.all([refreshOverview(), loadProjectWorkspace(projectId)]);
      onImportedCardReady({
        projectId,
        materialId: material.id,
        unitId: savedUnit.id,
      });
      setNotice(`已导入「${material.title}」并生成卡片。`);
      resetImportWorkbench();
    } catch (error) {
      if (createdMaterial) {
        try {
          await Promise.all([refreshOverview(), loadProjectWorkspace(projectId)]);
        } catch (refreshError) {
          setErrorMessage(asErrorMessage(refreshError));
          return;
        }
        setErrorMessage(
          `完整源码「${createdMaterial.title}」已保存，但生成卡片时失败：${asErrorMessage(error)}`,
        );
        return;
      }
      setErrorMessage(asErrorMessage(error));
    } finally {
      setImportSaveBusy(false);
    }
  }

  async function handleOpenLeetcodeAuthWindow() {
    setErrorMessage(null);
    setOpeningLeetcodeAuth(true);
    try {
      await openLeetcodeAuthWindow();
      setNotice("已打开 LeetCode 登录窗口。登录完成后，即可返回这里读取最近一次 AC 代码。");
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setOpeningLeetcodeAuth(false);
    }
  }

  async function handleImportLatestLeetcodeSubmission() {
    if (importSource !== "leetcode") {
      setErrorMessage("只有 LeetCode 题目支持读取最近一次 AC 代码。");
      return;
    }

    if (!currentLeetcodeSlug) {
      setErrorMessage("请先选择一题，再读取最近一次 AC 代码。");
      return;
    }

    setReadingLatestLeetcodeSubmission(true);
    setErrorMessage(null);
    try {
      const submission = await withTimeout(
        importLatestLeetcodeSubmission(currentLeetcodeSlug),
        LEETCODE_IMPORT_TIMEOUT_MS,
        "读取最近一次 AC 代码超时，请先确认 LeetCode 登录状态仍然有效，再重试一次。",
      );
      setImportMaterialCode(submission.code);
      if (!importMaterialTitle.trim() || importMaterialTitle.trim() === lastSuggestedImportTitle) {
        const nextSuggestedTitle = previewProblemDetail?.title ?? importMaterialTitle;
        setImportMaterialTitle(nextSuggestedTitle);
        setLastSuggestedImportTitle(nextSuggestedTitle);
      }
      setNotice(
        submission.username
          ? `已读取 ${submission.username} 最近一次 AC 代码。`
          : "已读取最近一次 AC 代码。",
      );
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setReadingLatestLeetcodeSubmission(false);
    }
  }

  function handleImportSourceChange(nextSource: ImportSource) {
    setImportSource(nextSource);
    setSourceCapabilities(
      nextSource === "custom" ? customSourceCapabilities : null,
    );
    setOnlineImportMode(nextSource === "custom" ? "single" : "collection");
    setCollections([]);
    setCollectionProblems([]);
    setSelectedCollectionId("");
    setExpandedCollectionId("");
    setSelectedProblemKey("");
    setProblemDetail(null);
    setCustomProblemId("自定义");
    setCustomProblemDescription("");
    setImportMaterialTitle("");
    setLastSuggestedImportTitle("");
    setImportMaterialCode("");
    setProblemSearch("");
    setSingleProblemKey("");
  }

  function handleToggleCollection(collectionId: string) {
    if (expandedCollectionId === collectionId) {
      setExpandedCollectionId("");
      return;
    }

    setProblemDetail(null);
    setSelectedProblemKey("");

    if (selectedCollectionId !== collectionId) {
      setCollectionProblems([]);
      setProblemSearch("");
    }

    setSelectedCollectionId(collectionId);
    setExpandedCollectionId(collectionId);
  }

  function handleStudioEntryChange(entry: StudioEntry) {
    setStudioEntry(entry);
    if (entry === "custom") {
      setImportSource("custom");
      setSourceCapabilities(customSourceCapabilities);
      setOnlineImportMode("single");
      setCollections([]);
      setCollectionProblems([]);
      setProblemDetail(null);
      setSelectedProblemKey("");
      setSelectedCollectionId("");
      setExpandedCollectionId("");
      setSingleProblemKey("");
      setProblemSearch("");
      setImportMaterialTitle("");
      setLastSuggestedImportTitle("");
      setImportMaterialCode("");
      return;
    }

    setCollections([]);
    setCollectionProblems([]);
    setProblemDetail(null);
    setSelectedProblemKey("");
    setSelectedCollectionId("");
    setExpandedCollectionId("");
    setSingleProblemKey("");
    setProblemSearch("");
    setImportMaterialTitle("");
    setLastSuggestedImportTitle("");
    setImportMaterialCode("");

    if (importSource === "custom") {
      setImportSource("luogu");
    }
  }

  function handleImportMaterialTitleChange(value: string) {
    setImportMaterialTitle(value);
  }

  const refreshCollectionsAction = useCallback(() => {
    void (async () => {
      await loadCollections(importSource, true);
      if (selectedCollectionId && onlineImportMode === "collection") {
        await loadCollectionProblemsForSelection(importSource, selectedCollectionId, true);
      }
    })();
  }, [importSource, onlineImportMode, selectedCollectionId]);

  const selectCollectionProblem = useCallback(
    (problemKey: string) => {
      void handleSelectProblem(importSource, problemKey);
    },
    [importSource],
  );

  const lookupSingleProblem = useCallback(() => {
    void handleSelectProblem(importSource, singleProblemKey);
  }, [importSource, singleProblemKey]);

  return {
    studioEntry,
    handleStudioEntryChange,
    clearImportedCacheState: () => {
      setCollections([]);
      setCollectionProblems([]);
      setProblemDetail(null);
      setSelectedProblemKey("");
      setSelectedCollectionId("");
      setExpandedCollectionId("");
    },
    importWorkbenchProps: {
      studioEntry,
      onStudioEntryChange: handleStudioEntryChange,
      supportsCollectionImport: sourceCapabilities?.supportsCollectionImport ?? false,
      onlineImportMode,
      onOnlineImportModeChange: setOnlineImportMode,
      importSource,
      onImportSourceChange: handleImportSourceChange,
      collectionLoading,
      collections,
      expandedCollectionId,
      selectedCollectionId,
      collectionProblems,
      problemListLoading,
      problemSearch,
      filteredCollectionProblems,
      selectedProblemKey,
      onProblemSearchChange: setProblemSearch,
      onRefreshCollections: refreshCollectionsAction,
      onToggleCollection: handleToggleCollection,
      onSelectProblem: selectCollectionProblem,
      customProblemId,
      customProblemDescription,
      onCustomProblemIdChange: setCustomProblemId,
      onCustomProblemDescriptionChange: setCustomProblemDescription,
      previewProblemDetail,
      problemDetailLoading,
      singleProblemKey,
      onSingleProblemKeyChange: setSingleProblemKey,
      onLookupSingleProblem: lookupSingleProblem,
      importMaterialTitle,
      onImportMaterialTitleChange: handleImportMaterialTitleChange,
      detectedLanguageLabel: detectedImportMaterialLanguage,
      importMaterialCode,
      onImportMaterialCodeChange: setImportMaterialCode,
      importSaveBusy,
      openingLeetcodeAuth,
      readingLatestLeetcodeSubmission,
      canImportLatestLeetcodeSubmission:
        importSource === "leetcode" &&
        studioEntry === "quick" &&
        Boolean(currentLeetcodeSlug) &&
        !problemDetailLoading,
      onOpenLeetcodeAuthWindow: () => void handleOpenLeetcodeAuthWindow(),
      onImportLatestLeetcodeSubmission: () =>
        void handleImportLatestLeetcodeSubmission(),
      onSaveImportedMaterial: () => void handleCreateImportedMaterial(),
    },
  };
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string,
) {
  return Promise.race<T>([
    promise,
    new Promise<T>((_, reject) => {
      window.setTimeout(() => {
        reject(new Error(message));
      }, timeoutMs);
    }),
  ]);
}
