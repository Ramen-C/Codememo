import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { WorkspaceHome } from "@/components/workspace/WorkspaceHome";
import { WorkspaceSidebar } from "@/components/workspace/WorkspaceSidebar";
import { WorkspaceToolbar } from "@/components/workspace/WorkspaceToolbar";

import { useAppController } from "./useAppController";

const OverviewPage = lazy(() =>
  import("@/pages/OverviewPage").then((module) => ({
    default: module.OverviewPage,
  })),
);
const StudioPage = lazy(() =>
  import("@/pages/StudioPage").then((module) => ({
    default: module.StudioPage,
  })),
);
const BrowsePage = lazy(() =>
  import("@/pages/BrowsePage").then((module) => ({
    default: module.BrowsePage,
  })),
);
const ReviewPage = lazy(() =>
  import("@/pages/ReviewPage").then((module) => ({
    default: module.ReviewPage,
  })),
);
const SettingsPage = lazy(() =>
  import("@/pages/SettingsPage").then((module) => ({
    default: module.SettingsPage,
  })),
);
const ImportWorkbenchCard = lazy(() =>
  import("@/components/studio/ImportWorkbenchCard").then((module) => ({
    default: module.ImportWorkbenchCard,
  })),
);
const BrowseRailCard = lazy(() =>
  import("@/components/browse/BrowseRailCard").then((module) => ({
    default: module.BrowseRailCard,
  })),
);
const BrowseDetailCard = lazy(() =>
  import("@/components/browse/BrowseDetailCard").then((module) => ({
    default: module.BrowseDetailCard,
  })),
);
const ConfirmDialog = lazy(() =>
  import("@/components/ConfirmDialog").then((module) => ({
    default: module.ConfirmDialog,
  })),
);
const ProjectFormCard = lazy(() =>
  import("@/components/studio/ProjectFormCard").then((module) => ({
    default: module.ProjectFormCard,
  })),
);
const MaterialFormCard = lazy(() =>
  import("@/components/studio/MaterialFormCard").then((module) => ({
    default: module.MaterialFormCard,
  })),
);
const ImportFlowDialog = lazy(() =>
  import("@/components/studio/ImportFlowDialog").then((module) => ({
    default: module.ImportFlowDialog,
  })),
);

const IMPORT_FLOW_SEEN_STORAGE_KEY = "codememo.import-flow-dialog-seen";
const NOTICE_AUTO_DISMISS_MS = 3600;
const NOTICE_FADE_OUT_MS = 280;

function readImportFlowSeenState() {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    return window.localStorage.getItem(IMPORT_FLOW_SEEN_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function SectionFallback({ message }: { message: string }) {
  return (
    <div className="banner" role="status" aria-live="polite">
      {message}
    </div>
  );
}

export function AppWorkspace() {
  const controller = useAppController();
  const [importFlowDialogOpen, setImportFlowDialogOpen] = useState(false);
  const [hasSeenImportFlowDialog, setHasSeenImportFlowDialog] = useState(readImportFlowSeenState);
  const [noticeHovered, setNoticeHovered] = useState(false);
  const [noticeLeaving, setNoticeLeaving] = useState(false);
  const [errorHovered, setErrorHovered] = useState(false);
  const [errorLeaving, setErrorLeaving] = useState(false);
  const noticeFadeTimerRef = useRef<number | null>(null);
  const noticeDismissTimerRef = useRef<number | null>(null);
  const errorFadeTimerRef = useRef<number | null>(null);
  const errorDismissTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeFadeTimerRef.current !== null) {
        window.clearTimeout(noticeFadeTimerRef.current);
      }

      if (noticeDismissTimerRef.current !== null) {
        window.clearTimeout(noticeDismissTimerRef.current);
      }

      if (errorFadeTimerRef.current !== null) {
        window.clearTimeout(errorFadeTimerRef.current);
      }

      if (errorDismissTimerRef.current !== null) {
        window.clearTimeout(errorDismissTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (controller.activeTab !== "studio") {
      setImportFlowDialogOpen(false);
      return;
    }

    if (hasSeenImportFlowDialog) {
      return;
    }

    setImportFlowDialogOpen(true);
    setHasSeenImportFlowDialog(true);

    try {
      window.localStorage.setItem(IMPORT_FLOW_SEEN_STORAGE_KEY, "1");
    } catch {
      // Ignore storage failures and still keep the current session usable.
    }
  }, [controller.activeTab, hasSeenImportFlowDialog]);

  useEffect(() => {
    if (noticeFadeTimerRef.current !== null) {
      window.clearTimeout(noticeFadeTimerRef.current);
      noticeFadeTimerRef.current = null;
    }

    if (noticeDismissTimerRef.current !== null) {
      window.clearTimeout(noticeDismissTimerRef.current);
      noticeDismissTimerRef.current = null;
    }

    if (!controller.notice) {
      setNoticeHovered(false);
      setNoticeLeaving(false);
      return;
    }

    setNoticeLeaving(false);

    if (noticeHovered) {
      return;
    }

    noticeFadeTimerRef.current = window.setTimeout(() => {
      setNoticeLeaving(true);
    }, NOTICE_AUTO_DISMISS_MS);

    noticeDismissTimerRef.current = window.setTimeout(() => {
      controller.dismissNotice();
      setNoticeLeaving(false);
    }, NOTICE_AUTO_DISMISS_MS + NOTICE_FADE_OUT_MS);
  }, [controller.dismissNotice, controller.notice, noticeHovered]);

  useEffect(() => {
    if (errorFadeTimerRef.current !== null) {
      window.clearTimeout(errorFadeTimerRef.current);
      errorFadeTimerRef.current = null;
    }

    if (errorDismissTimerRef.current !== null) {
      window.clearTimeout(errorDismissTimerRef.current);
      errorDismissTimerRef.current = null;
    }

    if (!controller.errorMessage) {
      setErrorHovered(false);
      setErrorLeaving(false);
      return;
    }

    setErrorLeaving(false);

    if (errorHovered) {
      return;
    }

    errorFadeTimerRef.current = window.setTimeout(() => {
      setErrorLeaving(true);
    }, NOTICE_AUTO_DISMISS_MS);

    errorDismissTimerRef.current = window.setTimeout(() => {
      controller.dismissError();
      setErrorLeaving(false);
    }, NOTICE_AUTO_DISMISS_MS + NOTICE_FADE_OUT_MS);
  }, [controller.dismissError, controller.errorMessage, errorHovered]);

  const handleNoticeDismiss = () => {
    if (noticeFadeTimerRef.current !== null) {
      window.clearTimeout(noticeFadeTimerRef.current);
      noticeFadeTimerRef.current = null;
    }

    if (noticeDismissTimerRef.current !== null) {
      window.clearTimeout(noticeDismissTimerRef.current);
      noticeDismissTimerRef.current = null;
    }

    setNoticeLeaving(false);
    setNoticeHovered(false);
    controller.dismissNotice();
  };

  const handleErrorDismiss = () => {
    if (errorFadeTimerRef.current !== null) {
      window.clearTimeout(errorFadeTimerRef.current);
      errorFadeTimerRef.current = null;
    }

    if (errorDismissTimerRef.current !== null) {
      window.clearTimeout(errorDismissTimerRef.current);
      errorDismissTimerRef.current = null;
    }

    setErrorLeaving(false);
    setErrorHovered(false);
    controller.dismissError();
  };

  const toastStack =
    typeof document !== "undefined" && (controller.notice || controller.errorMessage)
      ? createPortal(
          <div className="workspace-toast-stack" aria-live="polite" aria-atomic="true">
            {controller.errorMessage ? (
              <div
                className={`workspace-toast workspace-toast--error${errorLeaving ? " workspace-toast--leaving" : ""}`}
                role="alert"
                aria-live="assertive"
                onMouseEnter={() => {
                  setErrorHovered(true);
                  setErrorLeaving(false);
                }}
                onMouseLeave={() => {
                  setErrorHovered(false);
                }}
              >
                <div className="workspace-toast__body">
                  <strong className="workspace-toast__title">操作未完成</strong>
                  <span className="workspace-toast__message">{controller.errorMessage}</span>
                </div>
                <button
                  type="button"
                  className="workspace-toast__dismiss"
                  onClick={handleErrorDismiss}
                  aria-label="关闭错误提示"
                  title="关闭错误提示"
                >
                  关闭
                </button>
              </div>
            ) : null}

            {controller.notice ? (
              <div
                className={`workspace-toast workspace-toast--notice${noticeLeaving ? " workspace-toast--leaving" : ""}`}
                role="status"
                onMouseEnter={() => {
                  setNoticeHovered(true);
                  setNoticeLeaving(false);
                }}
                onMouseLeave={() => {
                  setNoticeHovered(false);
                }}
              >
                <div className="workspace-toast__body">
                  <strong className="workspace-toast__title">操作已完成</strong>
                  <span className="workspace-toast__message">{controller.notice}</span>
                </div>
                <button
                  type="button"
                  className="workspace-toast__dismiss"
                  onClick={handleNoticeDismiss}
                  aria-label="关闭提示"
                  title="关闭提示"
                >
                  关闭
                </button>
              </div>
            ) : null}
          </div>,
          document.body,
        )
      : null;

  if (controller.loading) {
    return (
      <main className="shell shell--loading">
        <section className="loading-card">
          <h1>Codememo</h1>
          <p>正在初始化数据库并连接 FSRS 调度器。</p>
        </section>
      </main>
    );
  }

  return (
    <main className="shell shell--workspace" style={controller.shellStyle}>
      {toastStack}

      {importFlowDialogOpen ? (
        <Suspense fallback={<SectionFallback message="正在加载导入说明…" />}>
          <ImportFlowDialog open={importFlowDialogOpen} onOpenChange={setImportFlowDialogOpen} />
        </Suspense>
      ) : null}

      {controller.materialDeleteDialogProps.open ? (
        <Suspense fallback={<SectionFallback message="正在加载确认弹窗…" />}>
          <ConfirmDialog {...controller.materialDeleteDialogProps} />
        </Suspense>
      ) : null}

      {controller.projectDeleteDialogProps.open ? (
        <Suspense fallback={<SectionFallback message="正在加载确认弹窗…" />}>
          <ConfirmDialog {...controller.projectDeleteDialogProps} />
        </Suspense>
      ) : null}

      <WorkspaceSidebar {...controller.workspaceSidebarProps} />

      <div
        className="workspace-sidebar-resize"
        onMouseDown={controller.sidebarResizeProps.onMouseDown}
        onDoubleClick={controller.sidebarResizeProps.onDoubleClick}
      >
        <button
          type="button"
          className="workspace-sidebar-resize__toggle"
          onMouseDown={(event) => {
            event.stopPropagation();
          }}
          onDoubleClick={(event) => {
            event.stopPropagation();
          }}
          onClick={controller.sidebarResizeProps.onToggle}
          aria-label={controller.sidebarCollapsed ? "展开侧栏" : "收起侧栏"}
          title={controller.sidebarCollapsed ? "展开侧栏" : "收起侧栏"}
        >
          {controller.sidebarCollapsed ? ">" : "<"}
        </button>
      </div>

      <section className="client-main">
        <WorkspaceToolbar
          {...controller.workspaceToolbarProps}
          helpLabel={controller.activeTab === "studio" ? "导入流程" : undefined}
          onHelp={
            controller.activeTab === "studio"
              ? () => {
                  setImportFlowDialogOpen(true);
                }
              : undefined
          }
        />

        <div className="client-stage">
          <section className="content client-content">
            {controller.activeTab === null ? (
              <WorkspaceHome {...controller.workspaceHomeProps} />
            ) : null}

            {controller.activeTab === "overview" ? (
              <Suspense fallback={<SectionFallback message="正在加载统计模块…" />}>
                <OverviewPage {...controller.overviewPageProps} />
              </Suspense>
            ) : null}

            {controller.activeTab === "studio" ? (
              <Suspense fallback={<SectionFallback message="正在加载导入工作区…" />}>
                <StudioPage
                  importWorkbench={<ImportWorkbenchCard {...controller.importWorkbenchProps} />}
                />
              </Suspense>
            ) : null}

            {controller.activeTab === "browse" ? (
              <Suspense fallback={<SectionFallback message="正在加载浏览工作区…" />}>
                <BrowsePage
                  browseRail={<BrowseRailCard {...controller.browseRailProps} />}
                  browseDetail={<BrowseDetailCard {...controller.browseDetailProps} />}
                  {...controller.browsePageProps}
                />
              </Suspense>
            ) : null}

            {controller.activeTab === "settings" ? (
              <Suspense fallback={<SectionFallback message="正在加载设置模块…" />}>
                <SettingsPage {...controller.settingsPageProps} />
              </Suspense>
            ) : null}

            {controller.activeTab === "review" ? (
              <Suspense fallback={<SectionFallback message="正在加载复习模块…" />}>
                <ReviewPage {...controller.reviewPageProps} />
              </Suspense>
            ) : null}
          </section>
        </div>

        {controller.projectFormProps.open ? (
          <Suspense fallback={<SectionFallback message="正在加载项目表单…" />}>
            <ProjectFormCard {...controller.projectFormProps} />
          </Suspense>
        ) : null}
        {controller.materialFormProps.open ? (
          <Suspense fallback={<SectionFallback message="正在加载材料表单…" />}>
            <MaterialFormCard {...controller.materialFormProps} />
          </Suspense>
        ) : null}
      </section>
    </main>
  );
}
