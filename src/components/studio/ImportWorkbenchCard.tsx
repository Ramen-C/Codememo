import {
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  useEffect,
  useState,
} from "react";
import {
  ArrowRight,
  BookOpenText,
  ChevronRight,
  Code2,
  ExternalLink,
  FolderPlus,
  Layers3,
  PencilLine,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";

import { CodeEditor } from "@/components/CodeEditor";
import { MarkdownBlock } from "@/components/MarkdownBlock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { OnlineImportMode } from "@/app/constants";
import type { StudioEntry } from "@/router/routeState";
import type {
  ImportCollection,
  ImportSource,
  ProblemBrief,
  ProblemDetail,
  ProjectSummary,
} from "@/types";

import type { ImportSourceOption } from "@/components/studio/import-workbench/types";
import {
  EmptyBlock,
  Field,
  SampleBlock,
  formatSourceLabel,
} from "@/components/studio/import-workbench/shared";

type WorkflowDialog = "project" | "mode" | "problem" | "code" | null;
type WorkflowStepStatus = "done" | "current" | "pending";
type ResizableImportColumn = "collection" | "problem";

const MIN_COLLECTION_COLUMN_WIDTH = 240;
const MAX_COLLECTION_COLUMN_WIDTH = 420;
const MIN_PROBLEM_COLUMN_WIDTH = 300;
const MAX_PROBLEM_COLUMN_WIDTH = 560;

interface ImportWorkbenchCardProps {
  studioEntry: StudioEntry;
  onStudioEntryChange: (entry: StudioEntry) => void;
  supportsCollectionImport: boolean;
  onlineImportMode: OnlineImportMode;
  onOnlineImportModeChange: (mode: OnlineImportMode) => void;
  importSourceOptions: ImportSourceOption[];
  selectedProject: ProjectSummary | null;
  filteredProjects: ProjectSummary[];
  selectedProjectId: number | null;
  onSelectProject: (projectId: number) => void;
  onStartProjectCreation: () => void;
  onStartProjectEditing: () => void;
  importSource: ImportSource;
  onImportSourceChange: (source: ImportSource) => void;
  collectionLoading: boolean;
  collections: ImportCollection[];
  expandedCollectionId: string;
  selectedCollectionId: string;
  collectionProblems: ProblemBrief[];
  problemListLoading: boolean;
  problemSearch: string;
  filteredCollectionProblems: ProblemBrief[];
  selectedProblemKey: string;
  onProblemSearchChange: (value: string) => void;
  onRefreshCollections: () => void;
  onToggleCollection: (collectionId: string) => void;
  onSelectProblem: (problemKey: string) => void;
  customProblemId: string;
  customProblemDescription: string;
  onCustomProblemIdChange: (value: string) => void;
  onCustomProblemDescriptionChange: (value: string) => void;
  previewProblemDetail: ProblemDetail | null;
  problemDetailLoading: boolean;
  singleProblemKey: string;
  onSingleProblemKeyChange: (value: string) => void;
  onLookupSingleProblem: () => void;
  importMaterialTitle: string;
  onImportMaterialTitleChange: (value: string) => void;
  detectedLanguageLabel: string;
  importMaterialCode: string;
  onImportMaterialCodeChange: (value: string) => void;
  importSaveBusy: boolean;
  openingLeetcodeAuth: boolean;
  readingLatestLeetcodeSubmission: boolean;
  canImportLatestLeetcodeSubmission: boolean;
  onOpenLeetcodeAuthWindow: () => void;
  onImportLatestLeetcodeSubmission: () => void;
  onSaveImportedMaterial: () => void;
}

export function ImportWorkbenchCard({
  studioEntry,
  onStudioEntryChange,
  supportsCollectionImport,
  onlineImportMode,
  onOnlineImportModeChange,
  importSourceOptions,
  selectedProject,
  filteredProjects,
  selectedProjectId,
  onSelectProject,
  onStartProjectCreation,
  onStartProjectEditing,
  importSource,
  onImportSourceChange,
  collectionLoading,
  collections,
  expandedCollectionId,
  selectedCollectionId,
  collectionProblems,
  problemListLoading,
  problemSearch,
  filteredCollectionProblems,
  selectedProblemKey,
  onProblemSearchChange,
  onRefreshCollections,
  onToggleCollection,
  onSelectProblem,
  customProblemId,
  customProblemDescription,
  onCustomProblemIdChange,
  onCustomProblemDescriptionChange,
  previewProblemDetail,
  problemDetailLoading,
  singleProblemKey,
  onSingleProblemKeyChange,
  onLookupSingleProblem,
  importMaterialTitle,
  onImportMaterialTitleChange,
  detectedLanguageLabel,
  importMaterialCode,
  onImportMaterialCodeChange,
  importSaveBusy,
  openingLeetcodeAuth,
  readingLatestLeetcodeSubmission,
  canImportLatestLeetcodeSubmission,
  onOpenLeetcodeAuthWindow,
  onImportLatestLeetcodeSubmission,
  onSaveImportedMaterial,
}: ImportWorkbenchCardProps) {
  const [openDialog, setOpenDialog] = useState<WorkflowDialog>(null);
  const [collectionColumnWidth, setCollectionColumnWidth] = useState(280);
  const [problemColumnWidth, setProblemColumnWidth] = useState(360);
  const [resizingColumn, setResizingColumn] = useState<{
    column: ResizableImportColumn;
    startX: number;
    startWidth: number;
  } | null>(null);

  const activeCollection =
    collections.find((collection) => collection.externalId === selectedCollectionId) ?? null;
  const selectedSourceOption =
    importSourceOptions.find((option) => option.id === importSource) ?? null;

  const hasProjectSelected = selectedProjectId !== null;
  const hasProblemReady =
    studioEntry === "custom"
      ? Boolean(importMaterialTitle.trim() && customProblemDescription.trim())
      : Boolean(previewProblemDetail);
  const hasCodeDraft = Boolean(importMaterialCode.trim());
  const canSaveImportedMaterial =
    hasProjectSelected &&
    hasProblemReady &&
    hasCodeDraft &&
    !problemDetailLoading;
  const codeLineCount = importMaterialCode.trim()
    ? importMaterialCode.trim().split(/\r?\n/).length
    : 0;
  const completedStepCount = [
    hasProjectSelected,
    true,
    hasProblemReady && !problemDetailLoading,
    hasCodeDraft,
  ].filter(Boolean).length;

  const currentStepId = !hasProjectSelected
    ? "project"
    : !hasProblemReady || problemDetailLoading
      ? "problem"
      : "code";

  const workflowSteps: Array<{
    id: Exclude<WorkflowDialog, null>;
    index: string;
    icon: typeof Layers3;
    title: string;
    summary: string;
    detail: string;
    status: WorkflowStepStatus;
  }> = [
    {
      id: "project" as const,
      index: "01",
      icon: Layers3,
      title: "选择项目",
      summary: selectedProject ? selectedProject.name : "未选择项目",
      detail: selectedProject
        ? `${selectedProject.materialCount} 份材料 · ${selectedProject.unitCount} 张卡片`
        : "选择、新建或编辑项目",
      status: hasProjectSelected ? "done" : currentStepId === "project" ? "current" : "pending",
    },
    {
      id: "mode" as const,
      index: "02",
      icon: ArrowRight,
      title: "导入方式",
      summary: studioEntry === "quick" ? "快捷导入" : "手动导入",
      detail:
        studioEntry === "quick"
          ? `${selectedSourceOption?.label ?? "在线题库"}`
          : "自定义题号与题目描述",
      status: "done" as const,
    },
    {
      id: "problem" as const,
      index: "03",
      icon: BookOpenText,
      title: studioEntry === "quick" ? "选择题目" : "录入题面",
      summary: problemDetailLoading
        ? "题面加载中"
        : previewProblemDetail
          ? previewProblemDetail.title
          : studioEntry === "custom"
            ? "未完成题面"
            : "未选择题目",
      detail:
        studioEntry === "custom"
          ? customProblemId.trim() || "自定义"
          : onlineImportMode === "single"
            ? "直接检索"
            : activeCollection?.title || "题单浏览",
      status:
        hasProjectSelected && hasProblemReady && !problemDetailLoading
          ? "done"
          : currentStepId === "problem"
            ? "current"
            : "pending",
    },
    {
      id: "code" as const,
      index: "04",
      icon: Code2,
      title: "录入源码",
      summary: hasCodeDraft ? `${codeLineCount} 行 ${detectedLanguageLabel}` : "未录入源码",
      detail: importMaterialTitle.trim() || "可在弹窗中调整材料标题",
      status:
        hasProjectSelected && hasProblemReady && !problemDetailLoading
          ? hasCodeDraft
            ? "done"
            : currentStepId === "code"
              ? "current"
              : "pending"
          : "pending",
    },
  ];

  useEffect(() => {
    if (!resizingColumn) {
      return;
    }

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const handlePointerMove = (event: MouseEvent) => {
      const nextWidth = resizingColumn.startWidth + (event.clientX - resizingColumn.startX);

      if (resizingColumn.column === "collection") {
        setCollectionColumnWidth(
          clampImportColumnWidth(
            nextWidth,
            MIN_COLLECTION_COLUMN_WIDTH,
            MAX_COLLECTION_COLUMN_WIDTH,
          ),
        );
        return;
      }

      setProblemColumnWidth(
        clampImportColumnWidth(
          nextWidth,
          MIN_PROBLEM_COLUMN_WIDTH,
          MAX_PROBLEM_COLUMN_WIDTH,
        ),
      );
    };

    const handlePointerUp = () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      setResizingColumn(null);
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseup", handlePointerUp);
    };

    window.addEventListener("mousemove", handlePointerMove);
    window.addEventListener("mouseup", handlePointerUp);

    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseup", handlePointerUp);
    };
  }, [resizingColumn]);

  function startImportColumnResize(
    column: ResizableImportColumn,
    startWidth: number,
  ) {
    return (event: ReactMouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      setResizingColumn({
        column,
        startX: event.clientX,
        startWidth,
      });
    };
  }

  return (
    <>
      <section className="grid gap-6">
        <section className="overflow-hidden rounded-[32px] border border-border/70 bg-background/95 shadow-sm">
          <div className="border-b border-border/60 px-6 py-6 sm:px-8">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-2">
                <Badge variant="outline" className="rounded-full px-3 py-1">
                  导入界面
                </Badge>
                <div className="space-y-1.5">
                  <h2 className="text-2xl font-semibold tracking-tight text-slate-950">
                    分步完成一次导入并生成卡片
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    点击任一步骤，在弹窗里完成当前操作。
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="rounded-full bg-muted/35 px-4 py-2 text-sm text-slate-700">
                  已完成 {completedStepCount} / 4
                </div>
              </div>
            </div>
          </div>

          <div className="divide-y divide-border/60">
            {workflowSteps.map((step) => (
              <button
                key={step.id}
                type="button"
                className="flex w-full items-start gap-4 px-6 py-5 text-left transition hover:bg-muted/12 sm:px-8"
                onClick={() => setOpenDialog(step.id)}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-2xl border text-sm font-semibold",
                      step.status === "done"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : step.status === "current"
                          ? "border-sky-200 bg-sky-50 text-sky-700"
                          : "border-border/70 bg-background text-slate-500",
                    )}
                  >
                    {step.index}
                  </span>
                  <span
                    className={cn(
                      "hidden size-10 items-center justify-center rounded-2xl md:flex",
                      step.status === "done"
                        ? "bg-emerald-50 text-emerald-700"
                        : step.status === "current"
                          ? "bg-sky-50 text-sky-700"
                          : "bg-muted/35 text-slate-500",
                    )}
                  >
                    <step.icon className="size-4" />
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <strong className="text-base font-semibold text-slate-950">{step.title}</strong>
                    <StepStatusBadge status={step.status} />
                  </div>
                  <p className="truncate text-sm font-medium text-slate-900">{step.summary}</p>
                  <p className="text-sm text-muted-foreground">{step.detail}</p>
                </div>

                <ChevronRight className="mt-1 size-5 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 bg-muted/12 px-6 py-4 sm:px-8">
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span>{selectedProject ? `项目：${selectedProject.name}` : "未选择项目"}</span>
              <span>{hasCodeDraft ? `${codeLineCount} 行源码` : "未录入源码"}</span>
              <span>{canSaveImportedMaterial ? "可以生成卡片" : "待完成前置步骤"}</span>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="outline" onClick={() => setOpenDialog("code")}>
                录入源码
              </Button>
              <Button
                type="button"
                disabled={importSaveBusy || !canSaveImportedMaterial}
                onClick={onSaveImportedMaterial}
              >
                <Sparkles className="size-4" />
                {importSaveBusy ? "生成中…" : "生成卡片"}
              </Button>
            </div>
          </div>
        </section>
      </section>

      <Dialog open={openDialog === "project"} onOpenChange={(open) => setOpenDialog(open ? "project" : null)}>
        <DialogContent className="max-w-[min(94vw,980px)] gap-0 overflow-hidden rounded-[30px] p-0">
          <DialogHeader className="gap-2 border-b border-border/60 px-6 py-5 sm:px-7">
            <DialogTitle>选择项目</DialogTitle>
            <DialogDescription>项目决定卡片归属，也会影响默认语言识别。</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 px-6 py-6 sm:px-7">
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="outline" onClick={onStartProjectCreation}>
                <FolderPlus className="size-4" />
                新建项目
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!selectedProject}
                onClick={onStartProjectEditing}
              >
                <PencilLine className="size-4" />
                编辑当前项目
              </Button>
            </div>

            {filteredProjects.length > 0 ? (
              <div className="grid max-h-[56vh] gap-3 overflow-y-auto pr-1">
                {filteredProjects.map((project) => {
                  const isActive = project.id === selectedProjectId;
                  return (
                    <button
                      key={project.id}
                      type="button"
                      className={cn(
                        "rounded-[22px] border px-5 py-4 text-left transition",
                        isActive
                          ? "border-sky-300 bg-[linear-gradient(135deg,rgba(240,249,255,0.98),rgba(236,253,245,0.96))]"
                          : "border-border/70 bg-background hover:border-slate-300 hover:bg-muted/12",
                      )}
                      onClick={() => onSelectProject(project.id)}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-base font-semibold text-slate-950">
                              {project.name}
                            </strong>
                            <Badge variant="outline" className="rounded-full px-3 py-1">
                              {project.primaryLanguage}
                            </Badge>
                          </div>
                          {project.description ? (
                            <p className="line-clamp-2 text-sm text-muted-foreground">
                              {project.description}
                            </p>
                          ) : null}
                        </div>
                        {isActive ? (
                          <Badge className="rounded-full px-3 py-1">当前项目</Badge>
                        ) : null}
                      </div>
                      <p className="mt-3 text-sm text-slate-700">
                        {project.materialCount} 份材料 · {project.unitCount} 张卡片
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <EmptyBlock>暂无项目，先创建一个项目再继续。</EmptyBlock>
            )}

            <div className="flex justify-end">
              <Button type="button" variant="outline" onClick={() => setOpenDialog(null)}>
                完成
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={openDialog === "mode"} onOpenChange={(open) => setOpenDialog(open ? "mode" : null)}>
        <DialogContent className="max-w-[min(92vw,760px)] gap-0 overflow-hidden rounded-[30px] p-0">
          <DialogHeader className="gap-2 border-b border-border/60 px-6 py-5 sm:px-7">
            <DialogTitle>导入方式</DialogTitle>
            <DialogDescription>先确定这次导入的路径。</DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 px-6 py-6 sm:px-7">
            <ModeOption
              active={studioEntry === "quick"}
              title="快捷导入"
              note="从在线题库选择题目，再补上自己已经通过（AC）的完整源码。"
              onClick={() => {
                onStudioEntryChange("quick");
                setOpenDialog(null);
              }}
            />
            <ModeOption
              active={studioEntry === "custom"}
              title="手动导入"
              note="自己填写题号和题目描述，适合已经完成的课程作业和练习题。"
              onClick={() => {
                onStudioEntryChange("custom");
                setOpenDialog(null);
              }}
            />
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={openDialog === "problem"} onOpenChange={(open) => setOpenDialog(open ? "problem" : null)}>
        <DialogContent className="max-w-[min(98vw,1500px)] gap-0 overflow-hidden rounded-[30px] p-0">
          <DialogHeader className="gap-2 border-b border-border/60 px-6 py-5 sm:px-7">
            <DialogTitle>{studioEntry === "quick" ? "选择题目" : "录入题面"}</DialogTitle>
            <DialogDescription>
              {studioEntry === "quick" ? "左侧选择来源、题单和题目，右侧查看题目详情。" : "填写题号和题目描述。"}
            </DialogDescription>
          </DialogHeader>

          {studioEntry === "quick" ? (
            <div
              className="grid max-h-[86vh] min-h-[740px] overflow-hidden lg:grid-cols-[200px_var(--import-collection-width)_12px_var(--import-problem-width)_12px_minmax(0,1fr)]"
              style={
                {
                  "--import-collection-width": `${collectionColumnWidth}px`,
                  "--import-problem-width": `${problemColumnWidth}px`,
                } as CSSProperties
              }
            >
              <div className="overflow-y-auto border-b border-border/60 px-4 py-5 lg:border-r lg:border-b-0 lg:px-5">
                <div className="space-y-4">
                  <div className="space-y-1">
                    <strong className="text-sm font-semibold text-slate-900">来源</strong>
                    <p className="text-xs text-muted-foreground">先确定题目来自哪里。</p>
                  </div>
                  <div className="grid gap-2">
                    {importSourceOptions
                      .filter((option) => option.id !== "custom")
                      .map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          className={cn(
                            "rounded-[18px] border px-4 py-3 text-left transition",
                            option.id === importSource
                              ? "border-sky-300 bg-sky-50 text-sky-900"
                              : "border-border/70 bg-background hover:border-slate-300 hover:bg-muted/12",
                          )}
                          onClick={() => onImportSourceChange(option.id)}
                        >
                          <strong className="block text-sm font-semibold">{option.label}</strong>
                        </button>
                      ))}
                  </div>

                  {supportsCollectionImport ? (
                    <div className="space-y-3 border-t border-border/60 pt-4">
                      <strong className="text-sm font-semibold text-slate-900">取题方式</strong>
                      <div className="grid gap-2">
                        <button
                          type="button"
                          className={cn(
                            "rounded-[16px] border px-4 py-3 text-left text-sm font-medium transition",
                            onlineImportMode === "collection"
                              ? "border-sky-300 bg-sky-50 text-sky-900"
                              : "border-border/70 bg-background text-muted-foreground hover:border-slate-300 hover:bg-muted/12 hover:text-slate-900",
                          )}
                          onClick={() => onOnlineImportModeChange("collection")}
                        >
                          题单浏览
                        </button>
                        <button
                          type="button"
                          className={cn(
                            "rounded-[16px] border px-4 py-3 text-left text-sm font-medium transition",
                            onlineImportMode === "single"
                              ? "border-sky-300 bg-sky-50 text-sky-900"
                              : "border-border/70 bg-background text-muted-foreground hover:border-slate-300 hover:bg-muted/12 hover:text-slate-900",
                          )}
                          onClick={() => onOnlineImportModeChange("single")}
                        >
                          直接检索
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="overflow-y-auto border-b border-border/60 px-4 py-5 lg:border-b-0 lg:px-5">
                {onlineImportMode === "single" ? (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <strong className="text-sm font-semibold text-slate-900">检索</strong>
                      <p className="text-xs text-muted-foreground">输入题号、链接或 slug。</p>
                    </div>
                    <div className="space-y-3">
                      <Input
                        value={singleProblemKey}
                        onChange={(event) => onSingleProblemKeyChange(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && singleProblemKey.trim()) {
                            event.preventDefault();
                            onLookupSingleProblem();
                          }
                        }}
                        placeholder={
                          importSource === "luogu" ? "输入题号或题目链接" : "输入题目链接或 slug"
                        }
                      />
                      <Button
                        type="button"
                        className="w-full"
                        variant="outline"
                        disabled={!singleProblemKey.trim() || problemDetailLoading}
                        onClick={onLookupSingleProblem}
                      >
                        <Search className="size-4" />
                        检索题目
                      </Button>
                    </div>
                    <div className="rounded-[20px] border border-dashed border-border/70 px-4 py-4 text-sm text-muted-foreground">
                      {previewProblemDetail
                        ? "已检索到题目，可在右侧查看完整详情。"
                        : "检索后，题目详情会显示在右侧。"}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="space-y-1">
                        <strong className="text-sm font-semibold text-slate-900">题单</strong>
                        <p className="text-xs text-muted-foreground">选择一个题单。</p>
                      </div>
                      <Button type="button" variant="outline" size="sm" onClick={onRefreshCollections}>
                        <RefreshCw className="size-4" />
                        刷新
                      </Button>
                    </div>

                    {collectionLoading ? (
                      <EmptyBlock>题单加载中…</EmptyBlock>
                    ) : collections.length > 0 ? (
                      <div className="grid max-h-[68vh] gap-2 overflow-y-auto pr-1">
                        {collections.map((collection) => {
                          const isActive = collection.externalId === selectedCollectionId;
                          const isExpanded = collection.externalId === expandedCollectionId;
                          return (
                            <button
                              key={collection.externalId}
                              type="button"
                              className={cn(
                                "rounded-[18px] border px-4 py-3 text-left transition",
                                isActive || isExpanded
                                  ? "border-sky-300 bg-sky-50 text-sky-900"
                                  : "border-border/70 bg-background hover:border-slate-300 hover:bg-muted/12",
                              )}
                              onClick={() => onToggleCollection(collection.externalId)}
                            >
                              <strong className="block text-sm font-semibold">{collection.title}</strong>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {collection.problemCount ?? collectionProblems.length} 题
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <EmptyBlock>当前来源还没有可用题单。</EmptyBlock>
                    )}
                  </div>
                )}
              </div>

              <ResizeHandle
                label="调整题单栏宽度"
                active={resizingColumn?.column === "collection"}
                onMouseDown={startImportColumnResize("collection", collectionColumnWidth)}
              />

              <div className="overflow-y-auto border-b border-border/60 px-4 py-5 lg:border-b-0 lg:px-5">
                <div className="space-y-4">
                  <div className="space-y-1">
                    <strong className="text-sm font-semibold text-slate-900">题目</strong>
                    <p className="text-xs text-muted-foreground">
                      {onlineImportMode === "single" ? "检索结果" : "从题单中选择一题。"}
                    </p>
                  </div>

                  {onlineImportMode === "collection" ? (
                    <Input
                      value={problemSearch}
                      onChange={(event) => onProblemSearchChange(event.target.value)}
                      placeholder="搜索题号、标题或标签"
                    />
                  ) : null}

                  {problemListLoading ? (
                    <EmptyBlock>题目列表加载中…</EmptyBlock>
                  ) : onlineImportMode === "single" ? (
                    previewProblemDetail ? (
                      <button
                        type="button"
                        className="w-full rounded-[18px] border border-sky-300 bg-sky-50 px-4 py-4 text-left text-sky-900 transition"
                        onClick={() => onSelectProblem(previewProblemDetail.externalId)}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <strong className="block text-sm font-semibold">
                              {previewProblemDetail.title}
                            </strong>
                            <p className="mt-1 text-xs text-sky-700/80">
                              {previewProblemDetail.displayId ?? previewProblemDetail.externalId}
                            </p>
                          </div>
                          <Badge variant="outline" className="rounded-full border-sky-200 px-2.5 py-0.5 text-sky-700">
                            当前
                          </Badge>
                        </div>
                      </button>
                    ) : (
                      <EmptyBlock>检索后，结果会出现在这里。</EmptyBlock>
                    )
                  ) : selectedCollectionId ? (
                    filteredCollectionProblems.length > 0 ? (
                      <div className="grid max-h-[68vh] gap-2 overflow-y-auto pr-1">
                        {filteredCollectionProblems.map((problem) => {
                          const isActive = problem.externalId === selectedProblemKey;
                          return (
                            <button
                              key={problem.externalId}
                              type="button"
                              className={cn(
                                "rounded-[18px] border px-4 py-3 text-left transition",
                                isActive
                                  ? "border-sky-300 bg-sky-50 text-sky-900"
                                  : "border-border/70 bg-background hover:border-slate-300 hover:bg-muted/12",
                              )}
                              onClick={() => onSelectProblem(problem.externalId)}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <strong className="block truncate text-sm font-semibold">
                                    {problem.title}
                                  </strong>
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    {problem.displayId ?? problem.externalId}
                                  </p>
                                </div>
                                {problem.difficulty ? (
                                  <Badge variant="outline" className="rounded-full px-2.5 py-0.5">
                                    {problem.difficulty}
                                  </Badge>
                                ) : null}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <EmptyBlock>当前搜索条件下没有匹配题目。</EmptyBlock>
                    )
                  ) : (
                    <EmptyBlock>先选择一个题单。</EmptyBlock>
                  )}
                </div>
              </div>

              <ResizeHandle
                label="调整题目栏宽度"
                active={resizingColumn?.column === "problem"}
                onMouseDown={startImportColumnResize("problem", problemColumnWidth)}
              />

              <div className="overflow-y-auto bg-[linear-gradient(180deg,rgba(248,250,252,0.55),rgba(255,255,255,0.94))] px-6 py-6 sm:px-7">
                <div className="mx-auto max-w-5xl space-y-5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold tracking-tight text-slate-950">
                      题目详情
                    </h3>
                    {previewProblemDetail ? (
                      <Badge variant="outline" className="rounded-full px-3 py-1">
                        已加载
                      </Badge>
                    ) : null}
                  </div>
                  <ProblemPreviewPanel
                    activeCollection={activeCollection}
                    importSource={importSource}
                    previewProblemDetail={previewProblemDetail}
                    problemDetailLoading={problemDetailLoading}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="grid max-h-[78vh] min-h-[560px] overflow-hidden lg:grid-cols-[360px_minmax(0,1fr)]">
              <div className="overflow-y-auto border-b border-border/60 px-6 py-6 lg:border-r lg:border-b-0">
                <div className="space-y-5">
                  <Field label="题目标题">
                    <Input
                      value={importMaterialTitle}
                      onChange={(event) => onImportMaterialTitleChange(event.target.value)}
                      placeholder="例如：二叉树层序遍历"
                    />
                  </Field>
                  <Field label="题号">
                    <Input
                      value={customProblemId}
                      onChange={(event) => onCustomProblemIdChange(event.target.value)}
                      placeholder="例如：作业 03 / 自定义"
                    />
                  </Field>
                  <Field label="题目描述">
                    <Textarea
                      rows={16}
                      value={customProblemDescription}
                      onChange={(event) => onCustomProblemDescriptionChange(event.target.value)}
                      placeholder="输入题目背景、要求、输入输出格式或样例"
                    />
                  </Field>
                </div>
              </div>

              <div className="overflow-y-auto px-6 py-6 sm:px-7">
                <ProblemPreviewPanel
                  activeCollection={null}
                  importSource="custom"
                  previewProblemDetail={previewProblemDetail}
                  problemDetailLoading={false}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-3 border-t border-border/60 bg-muted/20 px-6 py-4 sm:px-7">
            <Button type="button" variant="outline" onClick={() => setOpenDialog(null)}>
              关闭
            </Button>
            <Button
              type="button"
              disabled={!hasProblemReady || problemDetailLoading}
              onClick={() => setOpenDialog("code")}
            >
              {problemDetailLoading
                ? "题面加载中…"
                : studioEntry === "quick"
                  ? "确认题目"
                  : "确认题面"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={openDialog === "code"} onOpenChange={(open) => setOpenDialog(open ? "code" : null)}>
        <DialogContent className="max-w-[min(96vw,1120px)] gap-0 overflow-hidden rounded-[30px] p-0">
          <DialogHeader className="gap-2 border-b border-border/60 px-6 py-5 sm:px-7">
            <DialogTitle>录入源码</DialogTitle>
            <DialogDescription>材料标题和自己已经通过（AC）的完整源码都在这里处理。</DialogDescription>
          </DialogHeader>

          <div className="max-h-[80vh] overflow-y-auto px-6 py-6 sm:px-7">
            <div className="space-y-5">
              <div className="rounded-[18px] border border-amber-200/80 bg-amber-50/90 px-4 py-3 text-sm leading-6 text-amber-950">
                请粘贴你自己已经完成并通过（AC）的完整代码。本系统默认这道题你已经学会，导入目的是强化记忆，而不是首次学习。
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="outline" className="rounded-full px-3 py-1">
                  {detectedLanguageLabel}
                </Badge>
                <Badge variant="outline" className="rounded-full px-3 py-1">
                  {hasCodeDraft ? `${codeLineCount} 行源码` : "未录入源码"}
                </Badge>
              </div>

              {importSource === "leetcode" && studioEntry === "quick" ? (
                <div className="flex flex-wrap items-center gap-3 rounded-[18px] border border-border/70 bg-muted/15 px-4 py-3">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={openingLeetcodeAuth}
                    onClick={onOpenLeetcodeAuthWindow}
                  >
                    {openingLeetcodeAuth ? "正在打开..." : "网页登录授权"}
                  </Button>
                  <Button
                    type="button"
                    disabled={
                      !canImportLatestLeetcodeSubmission ||
                      readingLatestLeetcodeSubmission
                    }
                    onClick={onImportLatestLeetcodeSubmission}
                  >
                    {readingLatestLeetcodeSubmission
                      ? "正在读取..."
                      : "读取最近一次 AC 代码"}
                  </Button>
                </div>
              ) : null}

              <Field label="材料标题">
                <Input
                  value={importMaterialTitle}
                  onChange={(event) => onImportMaterialTitleChange(event.target.value)}
                  placeholder="导入后显示的材料标题"
                />
              </Field>

              <Field label="完整源码">
                <CodeEditor
                  language={detectedLanguageLabel}
                  value={importMaterialCode}
                  onChange={onImportMaterialCodeChange}
                  minHeight="460px"
                />
              </Field>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3 border-t border-border/60 bg-muted/20 px-6 py-4 sm:px-7">
            <Button type="button" variant="outline" onClick={() => setOpenDialog(null)}>
              关闭
            </Button>
            <Button
              type="button"
              disabled={importSaveBusy || !canSaveImportedMaterial}
              onClick={onSaveImportedMaterial}
            >
              <Sparkles className="size-4" />
              {importSaveBusy ? "生成中…" : "生成卡片"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function StepStatusBadge({
  status,
}: {
  status: WorkflowStepStatus;
}) {
  if (status === "done") {
    return <Badge className="rounded-full px-3 py-1">已完成</Badge>;
  }

  if (status === "current") {
    return (
      <Badge variant="outline" className="rounded-full border-sky-200 px-3 py-1 text-sky-700">
        当前步骤
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="rounded-full px-3 py-1 text-muted-foreground">
      待完成
    </Badge>
  );
}

function ModeOption({
  active,
  title,
  note,
  onClick,
}: {
  active: boolean;
  title: string;
  note: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={cn(
        "rounded-[22px] border px-5 py-4 text-left transition",
        active
          ? "border-sky-300 bg-[linear-gradient(135deg,rgba(240,249,255,0.98),rgba(236,253,245,0.96))]"
          : "border-border/70 bg-background hover:border-slate-300 hover:bg-muted/12",
      )}
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <strong className="block text-base font-semibold text-slate-950">{title}</strong>
          <p className="text-sm text-muted-foreground">{note}</p>
        </div>
        {active ? <Badge className="rounded-full px-3 py-1">当前</Badge> : null}
      </div>
    </button>
  );
}

function ResizeHandle({
  label,
  active,
  onMouseDown,
}: {
  label: string;
  active: boolean;
  onMouseDown: (event: ReactMouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="group relative hidden cursor-col-resize items-stretch bg-transparent lg:flex"
      onMouseDown={onMouseDown}
    >
      <span
        className={cn(
          "absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border/70 transition group-hover:bg-sky-300",
          active ? "bg-sky-400" : undefined,
        )}
      />
      <span
        className={cn(
          "relative m-auto h-18 w-2 rounded-full bg-white shadow-sm ring-1 ring-border/60 transition group-hover:bg-sky-50 group-hover:ring-sky-200",
          active ? "bg-sky-50 ring-sky-300" : undefined,
        )}
      />
    </button>
  );
}

function ProblemPreviewPanel({
  activeCollection,
  importSource,
  previewProblemDetail,
  problemDetailLoading,
}: {
  activeCollection: ImportCollection | null;
  importSource: ImportSource;
  previewProblemDetail: ProblemDetail | null;
  problemDetailLoading: boolean;
}) {
  if (problemDetailLoading) {
    return <EmptyBlock>题目详情加载中…</EmptyBlock>;
  }

  if (!previewProblemDetail) {
    return <EmptyBlock>未选择题目。</EmptyBlock>;
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="rounded-full px-3 py-1">
            {formatSourceLabel(previewProblemDetail.source)}
          </Badge>
          <Badge variant="outline" className="rounded-full px-3 py-1">
            {previewProblemDetail.displayId ?? previewProblemDetail.externalId}
          </Badge>
          {previewProblemDetail.difficulty ? (
            <Badge variant="outline" className="rounded-full px-3 py-1">
              {previewProblemDetail.difficulty}
            </Badge>
          ) : null}
          {previewProblemDetail.tags.map((tag) => (
            <Badge key={tag} variant="outline" className="rounded-full px-3 py-1">
              {tag}
            </Badge>
          ))}
        </div>

        <div className="space-y-1">
          <h3 className="text-2xl font-semibold tracking-tight text-slate-950">
            {previewProblemDetail.title}
          </h3>
          {activeCollection && importSource !== "custom" ? (
            <p className="text-sm text-muted-foreground">来自题单「{activeCollection.title}」</p>
          ) : null}
        </div>

        {previewProblemDetail.url ? (
          <a
            href={previewProblemDetail.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-sm font-medium text-sky-700 hover:text-sky-900"
          >
            <ExternalLink className="size-4" />
            打开原题
          </a>
        ) : null}
      </div>

      <section className="space-y-3 border-t border-border/60 pt-5">
        <strong className="text-sm font-semibold text-slate-900">题目描述</strong>
        <div className="rounded-[22px] bg-muted/12 p-5">
          <MarkdownBlock content={previewProblemDetail.description} />
        </div>
      </section>

      {previewProblemDetail.inputSpec || previewProblemDetail.outputSpec ? (
        <section className="grid gap-5 border-t border-border/60 pt-5 xl:grid-cols-2">
          {previewProblemDetail.inputSpec ? (
            <div className="space-y-3">
              <strong className="text-sm font-semibold text-slate-900">输入格式</strong>
              <div className="rounded-[22px] bg-muted/12 p-5">
                <MarkdownBlock content={previewProblemDetail.inputSpec} />
              </div>
            </div>
          ) : null}
          {previewProblemDetail.outputSpec ? (
            <div className="space-y-3">
              <strong className="text-sm font-semibold text-slate-900">输出格式</strong>
              <div className="rounded-[22px] bg-muted/12 p-5">
                <MarkdownBlock content={previewProblemDetail.outputSpec} />
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {previewProblemDetail.samples.length > 0 ? (
        <section className="space-y-4 border-t border-border/60 pt-5">
          <strong className="text-sm font-semibold text-slate-900">样例</strong>
          <div className="grid gap-4">
            {previewProblemDetail.samples.map((sample, index) => (
              <div key={`${sample.input}-${index}`} className="rounded-[22px] bg-muted/12 p-5">
                <div className="mb-4">
                  <strong className="text-sm font-semibold text-slate-900">样例 {index + 1}</strong>
                </div>
                <div className="grid gap-4 xl:grid-cols-2">
                  <SampleBlock label="输入" value={sample.input || "无"} />
                  <SampleBlock label="输出" value={sample.output || "无"} />
                </div>
                {sample.explanation ? (
                  <div className="mt-4">
                    <MarkdownBlock
                      content={sample.explanation}
                      className="markdown-content--compact"
                    />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function clampImportColumnWidth(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
