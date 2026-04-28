import type { ReactNode } from "react";

import {
  ArrowRight,
  BookCopy,
  BookOpenCheck,
  Flame,
  FolderKanban,
  Import,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  CardState,
  DashboardStats,
  ProjectSummary,
  ReviewQueue,
} from "@/types";

interface WorkspaceHomeProps {
  dashboard: DashboardStats | null;
  reviewQueue: ReviewQueue;
  projects: ProjectSummary[];
  dueNow: number;
  studyStreak: number;
  formatDueLabel: (value: string, cardState?: CardState) => string;
  onOpenImport: () => void;
  onOpenBrowse: () => void;
  onOpenReview: () => void;
  onOpenProjectWorkspace: (projectId: number) => void;
}

const reviewStateLabels: Record<CardState, string> = {
  new: "新卡",
  learning: "初学",
  review: "复习",
};

export function WorkspaceHome({
  dashboard,
  reviewQueue,
  projects,
  dueNow,
  studyStreak,
  formatDueLabel,
  onOpenImport,
  onOpenBrowse,
  onOpenReview,
  onOpenProjectWorkspace,
}: WorkspaceHomeProps) {
  const totalProjects = dashboard?.totalProjects ?? projects.length;
  const totalMaterials = dashboard?.totalMaterials ?? 0;
  const totalUnits = dashboard?.totalUnits ?? 0;
  const reviewedToday = dashboard?.reviewedToday ?? 0;
  const upcomingThisWeek = dashboard?.upcomingThisWeek ?? 0;
  const hasDueItems = dueNow > 0;
  const topProjects = [...projects]
    .sort(
      (left, right) =>
        right.dueCount - left.dueCount ||
        right.unitCount - left.unitCount ||
        right.materialCount - left.materialCount ||
        left.name.localeCompare(right.name),
    )
    .slice(0, 4);

  const focus = resolveHomeFocus({
    dueNow,
    totalMaterials,
    totalUnits,
    upcomingThisWeek,
    onOpenImport,
    onOpenBrowse,
    onOpenReview,
  });

  return (
    <section className="grid gap-6 xl:grid-cols-[minmax(0,1.18fr)_400px]">
      <div className="grid gap-6">
        <section className="overflow-hidden rounded-[32px] border border-border/70 bg-[radial-gradient(circle_at_top_left,rgba(14,165,233,0.14),transparent_30%),linear-gradient(180deg,rgba(255,255,255,0.98),rgba(248,250,252,0.94))] px-6 py-6 shadow-sm xl:px-8 xl:py-7">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="rounded-full border-sky-300/70 bg-white px-3 py-1">
              首页
            </Badge>
            <Badge variant="secondary" className="rounded-full px-3 py-1">
              {hasDueItems ? `${dueNow} 条到期内容` : "当前无到期内容"}
            </Badge>
            <Badge variant="outline" className="rounded-full px-3 py-1">
              连续学习 {studyStreak} 天
            </Badge>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-end">
            <div className="space-y-3">
              <p className="text-xs font-semibold tracking-[0.2em] text-sky-700 uppercase">今日路径</p>
              <h2 className="max-w-3xl text-balance text-[clamp(2rem,3vw,3.3rem)] font-semibold leading-[1.04] tracking-tight text-slate-950">
                {focus.title}
              </h2>
              <p className="max-w-2xl text-sm leading-7 text-slate-600">{focus.description}</p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Button type="button" size="lg" onClick={focus.onPrimaryAction}>
                  {focus.primaryLabel}
                </Button>
                <Button type="button" size="lg" variant="outline" onClick={onOpenBrowse}>
                  浏览卡片
                </Button>
                <Button type="button" size="lg" variant="ghost" onClick={onOpenImport}>
                  导入材料
                </Button>
              </div>
            </div>

            <div className="grid gap-3 rounded-[24px] border border-border/70 bg-white/72 p-5 backdrop-blur">
              <CompactMetric
                icon={<FolderKanban className="size-4" />}
                label="项目"
                value={`${totalProjects}`}
              />
              <CompactMetric
                icon={<Import className="size-4" />}
                label="材料"
                value={`${totalMaterials}`}
              />
              <CompactMetric
                icon={<BookCopy className="size-4" />}
                label="卡片"
                value={`${totalUnits}`}
              />
              <CompactMetric
                icon={<BookOpenCheck className="size-4" />}
                label="今日已复习"
                value={`${reviewedToday}`}
              />
            </div>
          </div>
        </section>

        <section className="rounded-[30px] border border-border/70 bg-card/94 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold tracking-tight text-slate-950">项目状态</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                进入项目后可以继续导入材料并整理卡片。
              </p>
            </div>
            <Badge variant="outline" className="rounded-full px-3 py-1">
              共 {projects.length} 个项目
            </Badge>
          </div>

          {topProjects.length > 0 ? (
            <div className="mt-5 overflow-hidden rounded-[22px] border border-border/60 bg-background/82">
              {topProjects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  className="flex w-full items-center justify-between gap-4 border-b border-border/60 px-4 py-4 text-left transition last:border-b-0 hover:bg-sky-50/40"
                  onClick={() => onOpenProjectWorkspace(project.id)}
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-sm font-semibold text-slate-900">{project.name}</strong>
                      <Badge variant="secondary" className="rounded-full px-2.5 py-0.5">
                        {project.primaryLanguage}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                      <span>{project.materialCount} 份材料</span>
                      <span>{project.unitCount} 张卡片</span>
                      <span>{project.dueCount} 条到期</span>
                    </div>
                  </div>

                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700">
                    <ArrowRight className="size-4" />
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <EmptyPanel
              title="还没有项目"
              description="先导入第一份材料，建立“材料 - 卡片 - 复习”的主线。"
              actionLabel="导入材料"
              onAction={onOpenImport}
            />
          )}
        </section>
      </div>

      <aside className="grid content-start gap-6">
        <section className="rounded-[30px] border border-border/70 bg-card/94 p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold tracking-tight text-slate-950">今日到期队列</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                当前队列会区分新卡与复习卡。
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary" className="rounded-full px-3 py-1">
                新卡 {reviewQueue.newDueCount}
              </Badge>
              <Badge variant="outline" className="rounded-full px-3 py-1">
                复习卡 {reviewQueue.reviewDueCount}
              </Badge>
            </div>
          </div>

          {reviewQueue.items.length > 0 ? (
            <div className="mt-5 overflow-hidden rounded-[22px] border border-border/60 bg-background/82">
              {reviewQueue.items.slice(0, 5).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="w-full border-b border-border/60 px-4 py-4 text-left transition last:border-b-0 hover:bg-emerald-50/35"
                  onClick={onOpenReview}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary" className="rounded-full px-2.5 py-0.5">
                      {item.projectName}
                    </Badge>
                    <Badge variant="outline" className="rounded-full px-2.5 py-0.5">
                      {reviewStateLabels[item.cardState]}
                    </Badge>
                  </div>
                  <strong className="mt-3 block text-sm font-semibold leading-6 text-slate-900">
                    {item.title}
                  </strong>
                  <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                    <span>{formatDueLabel(item.dueAt, item.cardState)}</span>
                    <span>进入复习</span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <EmptyPanel
              title="当前没有到期内容"
              description={
                totalUnits > 0
                  ? `未来 7 天预计还有 ${upcomingThisWeek} 条任务，可以继续导入材料或整理卡片。`
                  : "当前还没有进入调度的卡片，可以先导入材料并生成卡片。"
              }
              actionLabel={totalUnits > 0 ? "浏览卡片" : "导入材料"}
              onAction={totalUnits > 0 ? onOpenBrowse : onOpenImport}
            />
          )}
        </section>

        <section className="grid gap-4 rounded-[30px] border border-border/70 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(248,250,252,0.94))] p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-4">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                学习概览
              </p>
              <h3 className="mt-1 text-lg font-semibold tracking-tight text-slate-950">当前节奏</h3>
            </div>
            <span className="inline-flex size-11 items-center justify-center rounded-full bg-slate-950 text-white">
              <Flame className="size-5" />
            </span>
          </div>

          <div className="grid gap-3">
            <RhythmRow label="连续学习" value={`${studyStreak} 天`} />
            <RhythmRow label="今日已复习" value={`${reviewedToday}`} />
            <RhythmRow label="7 天内负载" value={`${upcomingThisWeek}`} />
            <RhythmRow label="当前卡片" value={`${totalUnits}`} />
          </div>
        </section>
      </aside>
    </section>
  );
}

function CompactMetric({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-3 last:border-b-0 last:pb-0">
      <div className="flex items-center gap-3">
        <span className="inline-flex size-9 items-center justify-center rounded-full bg-slate-100 text-slate-700">
          {icon}
        </span>
        <div className="space-y-0.5">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <strong className="text-lg font-semibold tracking-tight text-slate-950">{value}</strong>
        </div>
      </div>
    </div>
  );
}

function RhythmRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[20px] border border-border/60 bg-background/84 px-4 py-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <strong className="text-sm font-semibold text-slate-950">{value}</strong>
    </div>
  );
}

function EmptyPanel({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="rounded-[24px] border border-dashed border-border px-5 py-6">
      <strong className="block text-sm font-semibold text-slate-950">{title}</strong>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
      <Button type="button" variant="outline" className="mt-4" onClick={onAction}>
        {actionLabel}
      </Button>
    </div>
  );
}

function resolveHomeFocus({
  dueNow,
  totalMaterials,
  totalUnits,
  upcomingThisWeek,
  onOpenImport,
  onOpenBrowse,
  onOpenReview,
}: {
  dueNow: number;
  totalMaterials: number;
  totalUnits: number;
  upcomingThisWeek: number;
  onOpenImport: () => void;
  onOpenBrowse: () => void;
  onOpenReview: () => void;
}) {
  if (dueNow > 0) {
    return {
      title: "优先处理今日到期队列",
      description: `当前有 ${dueNow} 条到期内容，建议先完成今日复习，再继续扩充材料或整理卡片。`,
      primaryLabel: "开始复习",
      onPrimaryAction: onOpenReview,
    };
  }

  if (totalMaterials === 0) {
    return {
      title: "先导入第一份材料",
      description: "当前还没有材料，先完成题目导入和材料入库，再继续生成卡片。",
      primaryLabel: "导入材料",
      onPrimaryAction: onOpenImport,
    };
  }

  if (totalUnits === 0) {
    return {
      title: "先确认第一张卡片",
      description: `当前已有 ${totalMaterials} 份材料，但还没有进入调度的卡片，可以先到浏览界面继续确认。`,
      primaryLabel: "浏览卡片",
      onPrimaryAction: onOpenBrowse,
    };
  }

  return {
    title: "当前没有到期内容",
    description: `未来 7 天预计还有 ${upcomingThisWeek} 条任务，可以继续导入材料或整理卡片。`,
    primaryLabel: "浏览卡片",
    onPrimaryAction: onOpenBrowse,
  };
}
