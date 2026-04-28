import { type FormEvent, useCallback, useEffect, useState } from "react";

import {
  createMaterial,
  createProject,
  deleteMaterial,
  deleteProject,
  getDashboardStats,
  getDatabasePath,
  getFsrsStatus,
  getLearningAnalytics,
  getReviewQueue,
  getSettings,
  getStudyActivity,
  listMaterials,
  listMemoryUnits,
  listProjects,
  updateMaterial,
  updateProject,
} from "@/api";
import {
  cardStateLabels,
  currentCalendarYear,
  defaultSettings,
  emptyMaterialForm,
  emptyProjectForm,
  importSourceOptions,
} from "@/app/constants";
import { useBrowseController } from "@/app/useBrowseController";
import { useImportController } from "@/app/useImportController";
import { useReviewController } from "@/app/useReviewController";
import { useSettingsController } from "@/app/useSettingsController";
import { useSidebarLayout } from "@/app/sidebarLayout";
import { useWorkspaceNavigation } from "@/app/useWorkspaceNavigation";
import type { StudioEntry } from "@/router/routeState";
import type {
  AppSettings,
  BrowseCard,
  BrowseMaterial,
  CardState,
  CreateMaterialInput,
  CreateProjectInput,
  DashboardStats,
  FsrsStatus,
  LearningAnalytics,
  Material,
  MemoryUnit,
  ProjectSummary,
  StudyActivity,
  UpdateSettingsInput,
} from "@/types";
import { loadBrowseWorkspaceForProjects } from "@/utils/browse";
import { resolveCodeLanguage } from "@/utils/codeLanguage";
import {
  buildHeatmapCells,
  calculateStudyStreak,
  formatDateTime,
  formatDueLabel,
} from "@/utils/date";
import { asErrorMessage } from "@/utils/errors";
import { formatProblemSource } from "@/utils/problem";

export function useAppController() {
  const [dashboard, setDashboard] = useState<DashboardStats | null>(null);
  const [analytics, setAnalytics] = useState<LearningAnalytics | null>(null);
  const [studyActivity, setStudyActivity] = useState<StudyActivity | null>(null);
  const [studyActivityYear, setStudyActivityYear] = useState<number>(currentCalendarYear);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [settingsForm, setSettingsForm] = useState<UpdateSettingsInput>(defaultSettings);
  const [fsrsStatus, setFsrsStatus] = useState<FsrsStatus | null>(null);
  const [databasePath, setDatabasePath] = useState("");
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [browseMaterials, setBrowseMaterials] = useState<BrowseMaterial[]>([]);
  const [browseCards, setBrowseCards] = useState<BrowseCard[]>([]);
  const [units, setUnits] = useState<MemoryUnit[]>([]);
  const [selectedBrowseMaterialId, setSelectedBrowseMaterialId] = useState<number | null>(null);
  const [selectedBrowseCardId, setSelectedBrowseCardId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [projectForm, setProjectForm] = useState<CreateProjectInput>(emptyProjectForm);
  const [materialForm, setMaterialForm] =
    useState<Omit<CreateMaterialInput, "projectId">>(emptyMaterialForm);

  const [editingProjectId, setEditingProjectId] = useState<number | null>(null);
  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [pendingDeleteProject, setPendingDeleteProject] = useState<ProjectSummary | null>(null);
  const [deletingProject, setDeletingProject] = useState(false);
  const [editingMaterialId, setEditingMaterialId] = useState<number | null>(null);
  const [pendingDeleteMaterial, setPendingDeleteMaterial] = useState<Material | null>(null);

  const {
    routeSnapshot,
    activeTab,
    reviewView,
    canGoBack,
    canGoForward,
    navigateTo,
    openReviewView,
    navigateHome,
    goBack,
    goForward,
    openWorkspace,
  } = useWorkspaceNavigation({
    selectedBrowseCardId,
  });
  const {
    shellStyle,
    sidebarCollapsed,
    toggleSidebarCollapse,
    resetSidebarWidth,
    startSidebarResize,
  } = useSidebarLayout();

  const selectedProject =
    projects.find((project) => project.id === selectedProjectId) ?? null;
  const editingProject =
    editingProjectId !== null
      ? projects.find((project) => project.id === editingProjectId) ?? null
      : null;
  const editingMaterial =
    materials.find((material) => material.id === editingMaterialId) ??
    browseMaterials.find((material) => material.id === editingMaterialId) ??
    null;
  const formatDueLabelForCurrentSettings = useCallback(
    (value: string, cardState?: CardState | null) =>
      formatDueLabel(value, settingsForm.nextDayStart, cardState),
    [settingsForm.nextDayStart],
  );
  const reviewController = useReviewController({
    reviewView,
    settings,
    settingsForm,
    reviewedToday: dashboard?.reviewedToday ?? 0,
    selectedProjectId,
    refreshing,
    setRefreshing,
    refreshOverview,
    loadProjectWorkspace,
    openReviewView,
    setErrorMessage,
    setNotice,
  });
  const browseController = useBrowseController({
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
    routeBrowseCardId: routeSnapshot.browseCardId,
    activeTab,
    refreshOverview,
    loadProjectWorkspace,
    setErrorMessage,
    setNotice,
    onNavigateBrowse: (browseCardId) =>
      navigateTo(
        {
          tab: "browse",
        },
        {
          browseCardId,
        },
      ),
    formatDueLabel: formatDueLabelForCurrentSettings,
    formatProblemSource,
    formatDateTime,
  });
  const importController = useImportController({
    selectedProjectId,
    selectedProject,
    editingMaterialId,
    refreshOverview,
    loadProjectWorkspace,
    setErrorMessage,
    setNotice,
    onImportedCardReady: ({ projectId, materialId, unitId }) => {
      setSelectedProjectId(projectId);
      setSelectedBrowseMaterialId(materialId);
      setSelectedBrowseCardId(unitId);
      navigateTo(
        {
          tab: "browse",
        },
        {
          browseCardId: unitId,
        },
      );
    },
  });
  const activityPoints = studyActivity?.points ?? [];
  const studyStreak = calculateStudyStreak(activityPoints, settingsForm.nextDayStart);
  const heatmapCells = buildHeatmapCells(studyActivityYear, activityPoints);
  const filteredProjects = projects;
  const dueNow = dashboard?.dueNow ?? reviewController.reviewQueue.totalDue;
  const dismissNotice = useCallback(() => {
    setNotice(null);
  }, []);
  const dismissError = useCallback(() => {
    setErrorMessage(null);
  }, []);
  const settingsController = useSettingsController({
    settingsForm,
    fsrsStatus,
    isSettingsActive: activeTab === "settings",
    databasePath,
    refreshOverview,
    setSettings,
    setSettingsForm,
    setFsrsStatus,
    setErrorMessage,
    setNotice,
    onImportCachesCleared: importController.clearImportedCacheState,
  });
  const detectedMaterialLanguage = resolveCodeLanguage(
    materialForm.rawContent,
    materialForm.language || selectedProject?.primaryLanguage || "C++",
  );

  useEffect(() => {
    void refreshOverview();
  }, []);

  useEffect(() => {
    if (loading) {
      return;
    }
    void loadStudyActivity(studyActivityYear);
  }, [studyActivityYear]);

  useEffect(() => {
    if (selectedProjectId === null) {
      setMaterials([]);
      setUnits([]);
      cancelProjectEditing();
      cancelMaterialEditing();
      return;
    }
    cancelProjectEditing();
    cancelMaterialEditing();
    void loadProjectWorkspace(selectedProjectId);
  }, [selectedProjectId]);

  async function refreshOverview() {
    setRefreshing(true);
    setErrorMessage(null);
    try {
      const [
        stats,
        analyticsRows,
        activityRows,
        settingsRows,
        fsrsStatusRow,
        databasePathRow,
        projectRows,
        queue,
      ] = await Promise.all([
        getDashboardStats(),
        getLearningAnalytics(),
        getStudyActivity(studyActivityYear),
        getSettings(),
        getFsrsStatus(),
        getDatabasePath(),
        listProjects(),
        getReviewQueue(20),
      ]);
      const browseWorkspace = await loadBrowseWorkspaceForProjects(projectRows);
      setDashboard(stats);
      setAnalytics(analyticsRows);
      setStudyActivity(activityRows);
      setSettings(settingsRows);
      setSettingsForm(settingsRows);
      setFsrsStatus(fsrsStatusRow);
      setDatabasePath(databasePathRow);
      setProjects(projectRows);
      setBrowseMaterials(browseWorkspace.materials);
      setBrowseCards(browseWorkspace.cards);
      reviewController.setReviewQueue(queue);
      setSelectedProjectId((current) => {
        if (projectRows.length === 0) {
          return null;
        }
        if (current !== null && projectRows.some((item) => item.id === current)) {
          return current;
        }
        return projectRows[0].id;
      });
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function loadStudyActivity(year: number) {
    try {
      const activity = await getStudyActivity(year);
      setStudyActivity(activity);
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    }
  }

  async function loadProjectWorkspace(projectId: number) {
    try {
      const [materialRows, unitRows] = await Promise.all([
        listMaterials(projectId),
        listMemoryUnits(projectId),
      ]);
      setMaterials(materialRows);
      setUnits(unitRows);
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    }
  }

  function startProjectCreation() {
    setProjectFormOpen(true);
    setEditingProjectId(null);
    setProjectForm(emptyProjectForm);
  }

  function startProjectEditing(project: ProjectSummary) {
    setProjectFormOpen(true);
    setEditingProjectId(project.id);
    setProjectForm({
      name: project.name,
      primaryLanguage: project.primaryLanguage,
      description: project.description,
    });
  }

  function cancelProjectEditing() {
    setProjectFormOpen(false);
    setEditingProjectId(null);
    setPendingDeleteProject(null);
    setProjectForm(emptyProjectForm);
  }

  function cancelMaterialEditing() {
    setEditingMaterialId(null);
    setMaterialForm((current) => ({
      ...emptyMaterialForm,
      language: current.language || "C++",
    }));
  }

  async function handleProjectSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    try {
      if (editingProjectId !== null) {
        const updated = await updateProject({
          id: editingProjectId,
          ...projectForm,
        });
        setNotice(`已更新项目「${updated.name}」。`);
        cancelProjectEditing();
      } else {
        const created = await createProject(projectForm);
        setSelectedProjectId(created.id);
        setNotice(`已创建项目「${created.name}」，现在可以继续录入材料和卡片。`);
        cancelProjectEditing();
      }
      await refreshOverview();
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    }
  }

  async function handleDeleteProject() {
    if (!pendingDeleteProject) {
      return;
    }
    setErrorMessage(null);
    setDeletingProject(true);
    try {
      await deleteProject(pendingDeleteProject.id);
      setNotice(`已删除项目「${pendingDeleteProject.name}」。`);
      setPendingDeleteProject(null);
      cancelProjectEditing();
      await refreshOverview();
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setDeletingProject(false);
    }
  }

  async function handleMaterialSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedProjectId === null) {
      setErrorMessage("请先选择一个项目，再录入学习材料。");
      return;
    }

    setErrorMessage(null);
    try {
      if (editingMaterialId !== null) {
        await updateMaterial({
          id: editingMaterialId,
          projectId: selectedProjectId,
          ...materialForm,
          language: detectedMaterialLanguage,
        });
        setNotice("材料已更新。");
      } else {
        await createMaterial({
          projectId: selectedProjectId,
          ...materialForm,
          language: detectedMaterialLanguage,
        });
        setNotice("材料已保存，可以基于这份材料继续生成卡片。");
      }
      cancelMaterialEditing();
      await Promise.all([refreshOverview(), loadProjectWorkspace(selectedProjectId)]);
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    }
  }

  async function handleDeleteMaterial(material: Material) {
    setErrorMessage(null);
    try {
      await deleteMaterial(material.id);
      if (editingMaterialId === material.id) {
        cancelMaterialEditing();
      }
      browseController.handleMaterialDeleted(material.id);
      setPendingDeleteMaterial(null);
      setNotice(`已删除材料「${material.title}」。`);
      if (selectedProjectId !== null) {
        await Promise.all([refreshOverview(), loadProjectWorkspace(selectedProjectId)]);
      }
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    }
  }

  function openImportPage(entry?: StudioEntry) {
    if (entry) {
      importController.handleStudioEntryChange(entry);
    }

    navigateTo({
      tab: "studio",
    });
  }

  const overlayTitle =
    activeTab === "studio"
      ? "导入"
      : activeTab === "browse"
        ? "浏览"
        : activeTab === "review"
          ? "复习"
          : activeTab === "settings"
            ? "设置"
            : "统计";

  const overlayDescription =
    activeTab === "studio"
      ? "在同一页里切换快捷导入或自定义导入，右侧只放录入选项，左侧专注完整源码和题面。"
      : activeTab === "browse"
        ? "集中浏览卡片；右侧直接编辑卡片代码、原题题面和补充信息。"
        : activeTab === "review"
          ? "进入独立复习会话，直接在挖空代码上填写并更新调度。"
          : activeTab === "settings"
            ? "调整每日上限与初学阶段间隔。"
            : "查看学习概览、热力图和 FSRS 指标。";

  return {
    activeTab,
    loading,
    errorMessage,
    notice,
    shellStyle,
    sidebarCollapsed,
    dismissError,
    dismissNotice,
    sidebarResizeProps: {
      onMouseDown: startSidebarResize,
      onDoubleClick: resetSidebarWidth,
      onToggle: toggleSidebarCollapse,
    },
    workspaceSidebarProps: {
      activeTab,
      collapsed: sidebarCollapsed,
      dueNow,
      studyStreak,
      onNavigateHome: navigateHome,
      onOpenStudio: () => openImportPage(),
      onOpenBrowse: () => openWorkspace("browse"),
      onOpenReview: () => openWorkspace("review"),
      onOpenOverview: () => openWorkspace("overview"),
      onOpenSettings: () => openWorkspace("settings"),
    },
    workspaceToolbarProps: {
      canGoBack,
      canGoForward,
      title: activeTab ? overlayTitle : "首页",
      description: activeTab
        ? overlayDescription
        : dueNow > 0
        ? `今天有 ${dueNow} 条到期内容，建议先进入复习，再继续补材料。`
          : "今天没有到期复习，适合继续导入题目、整理材料和卡片。",
      contextLabel:
        activeTab === "studio" || activeTab === "browse"
          ? selectedProject?.name ?? "未选择项目"
          : null,
      refreshing,
      onGoBack: goBack,
      onGoForward: goForward,
      onRefresh: () => void refreshOverview(),
    },
    workspaceHomeProps: {
      dashboard,
      reviewQueue: reviewController.reviewQueue,
      projects,
      dueNow,
      studyStreak,
      formatDueLabel: formatDueLabelForCurrentSettings,
      onOpenImport: () => openImportPage(),
      onOpenBrowse: () => openWorkspace("browse"),
      onOpenReview: () => openWorkspace("review"),
      onOpenProjectWorkspace: (projectId: number) => {
        setSelectedProjectId(projectId);
        openImportPage();
      },
    },
    overviewPageProps: {
      dashboard,
      studyStreak,
      heatmapCells,
      studyActivity,
      studyActivityYear,
      onStudyActivityYearChange: setStudyActivityYear,
      analytics,
      fsrsStatus,
      filteredProjects,
      totalProjects: projects.length,
      selectedProjectId,
      onSelectProject: (projectId: number) => {
        setSelectedProjectId(projectId);
        openImportPage();
      },
      reviewQueue: reviewController.reviewQueue,
      cardStateLabels,
      formatDueLabel: formatDueLabelForCurrentSettings,
      onGoStudio: () => openImportPage(),
      onGoReview: () => openWorkspace("review"),
      onGoSettings: () => openWorkspace("settings"),
    },
    projectFormProps: {
      open: projectFormOpen,
      editingProjectId,
      projectForm,
      onProjectFormChange: setProjectForm,
      onSubmit: handleProjectSubmit,
      onDelete: () => {
        if (editingProject) {
          setPendingDeleteProject(editingProject);
        }
      },
      onOpenChange: (open: boolean) => {
        if (!open) {
          cancelProjectEditing();
        }
      },
      onCancel: cancelProjectEditing,
    },
    projectDeleteDialogProps: {
      open: pendingDeleteProject !== null,
      title: "删除项目",
      description: pendingDeleteProject
        ? `确认删除项目「${pendingDeleteProject.name}」吗？其下的材料、卡片和复习记录都会一起删除。`
        : "",
      confirmLabel: "删除项目",
      confirmBusyLabel: "删除中…",
      busy: deletingProject,
      onConfirm: () => void handleDeleteProject(),
      onOpenChange: (open: boolean) => {
        if (!open) {
          setPendingDeleteProject(null);
        }
      },
    },
    materialFormProps: {
      open: editingMaterialId !== null,
      editingMaterialId,
      selectedProjectId,
      materialForm,
      detectedLanguageLabel: detectedMaterialLanguage,
      onMaterialFormChange: setMaterialForm,
      onSubmit: handleMaterialSubmit,
      onDelete: () => {
        if (editingMaterial) {
          setPendingDeleteMaterial(editingMaterial);
        }
      },
      onOpenChange: (open: boolean) => {
        if (!open) {
          cancelMaterialEditing();
        }
      },
      onCancel: cancelMaterialEditing,
    },
    materialDeleteDialogProps: {
      open: pendingDeleteMaterial !== null,
      title: "删除材料",
      description: pendingDeleteMaterial
        ? `确认删除材料「${pendingDeleteMaterial.title}」吗？关联的卡片和复习记录都会一起删除。`
        : "",
      confirmLabel: "删除材料",
      confirmBusyLabel: "删除中…",
      onConfirm: () => {
        if (pendingDeleteMaterial) {
          void handleDeleteMaterial(pendingDeleteMaterial);
        }
      },
      onOpenChange: (open: boolean) => {
        if (!open) {
          setPendingDeleteMaterial(null);
        }
      },
    },
    importWorkbenchProps: {
      ...importController.importWorkbenchProps,
      importSourceOptions,
      selectedProject,
      filteredProjects,
      selectedProjectId,
      onSelectProject: setSelectedProjectId,
      onStartProjectCreation: startProjectCreation,
      onStartProjectEditing: () => {
        if (selectedProject) {
          startProjectEditing(selectedProject);
        }
      },
    },
    browsePageProps: {
      ...browseController.browsePageProps,
      onGoStudio: () => openImportPage(),
    },
    browseRailProps: browseController.browseRailProps,
    browseDetailProps: browseController.browseDetailProps,
    settingsPageProps: settingsController.settingsPageProps,
    reviewPageProps: {
      ...reviewController.reviewPageProps,
      onGoStudio: () => openImportPage(),
    },
  };
}
