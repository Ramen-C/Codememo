import type { ReactNode } from "react";

import { ArrowRight, CalendarRange, Flame, Layers3, ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { InfoTip } from "@/components/ui/info-tip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { diffFsrsMetric, formatFsrsMetric } from "@/utils/fsrs";
import { cn } from "@/lib/utils";
import type {
  CardState,
  DistributionBucket,
  DashboardStats,
  FsrsStatus,
  LearningAnalytics,
  ProjectSummary,
  ReviewQueue,
  StudyActivity,
} from "../types";

interface OverviewPageProps {
  dashboard: DashboardStats | null;
  studyStreak: number;
  heatmapCells: Array<{ date: string; count: number; outsideYear: boolean }>;
  studyActivity: StudyActivity | null;
  studyActivityYear: number;
  onStudyActivityYearChange: (year: number) => void;
  analytics: LearningAnalytics | null;
  fsrsStatus: FsrsStatus | null;
  filteredProjects: ProjectSummary[];
  totalProjects: number;
  selectedProjectId: number | null;
  onSelectProject: (projectId: number) => void;
  reviewQueue: ReviewQueue;
  cardStateLabels: Record<CardState, string>;
  formatDueLabel: (value: string, cardState?: CardState) => string;
  onGoStudio: () => void;
  onGoReview: () => void;
  onGoSettings: () => void;
}

export function OverviewPage({
  dashboard,
  studyStreak,
  heatmapCells,
  studyActivity,
  studyActivityYear,
  onStudyActivityYearChange,
  analytics,
  fsrsStatus,
  filteredProjects,
  totalProjects,
  selectedProjectId,
  onSelectProject,
  reviewQueue,
  cardStateLabels,
  formatDueLabel,
  onGoStudio,
  onGoReview,
  onGoSettings,
}: OverviewPageProps) {
  const overallRetention = analytics?.retentionTable[0] ?? null;
  const hasRetentionData = Boolean(
    analytics?.retentionTable.some((bucket) => bucket.attempts > 0)
  );

  return (
    <section className="space-y-6">
      <section className="overflow-hidden rounded-[28px] border border-border/60 bg-card shadow-sm">
        <div className="bg-[radial-gradient(circle_at_top_left,_rgba(14,165,233,0.18),_transparent_30%),radial-gradient(circle_at_bottom_right,_rgba(34,197,94,0.18),_transparent_28%),linear-gradient(135deg,_rgba(255,251,235,0.96),_rgba(255,255,255,0.94))] px-6 py-7 sm:px-8">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="max-w-3xl space-y-3">
              <p className="text-xs font-semibold tracking-[0.22em] text-sky-700 uppercase">统计界面</p>
              <h3 className="text-2xl font-semibold tracking-tight text-slate-900">学习总览</h3>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="outline" onClick={onGoStudio}>
                进入导入界面
              </Button>
              <Button type="button" onClick={onGoReview}>
                开始复习
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(320px,0.92fr)_minmax(0,1.08fr)]">
        <Card className="rounded-[24px] border-border/70 shadow-sm">
          <CardHeader className="gap-2">
            <div className="flex items-center gap-2">
              <CardTitle>学习概览</CardTitle>
              <InfoTip content="集中显示今天的待处理任务、近期负载和连续学习状态。" />
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <MetricTile
                label="今日待复习"
                value={`${dashboard?.dueNow ?? 0}`}
                icon={<CalendarRange className="size-4" />}
                accent
              />
              <MetricTile
                label="连续学习"
                value={`${studyStreak} 天`}
                icon={<Flame className="size-4" />}
              />
              <MetricTile
                label="今日已复习"
                value={`${dashboard?.reviewedToday ?? 0}`}
                icon={<ShieldCheck className="size-4" />}
              />
              <MetricTile
                label="7 天内负载"
                value={`${dashboard?.upcomingThisWeek ?? 0}`}
                icon={<Layers3 className="size-4" />}
              />
            </div>

            <Separator />

            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary" className="rounded-full px-3 py-1">
                {dashboard?.totalProjects ?? 0} 个项目
              </Badge>
              <Badge variant="secondary" className="rounded-full px-3 py-1">
                {dashboard?.totalMaterials ?? 0} 份材料
              </Badge>
              <Badge variant="secondary" className="rounded-full px-3 py-1">
                {dashboard?.totalUnits ?? 0} 张卡片
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-[24px] border-border/70 shadow-sm">
          <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CardTitle>日程表</CardTitle>
                <InfoTip content="按周展开 365 天学习进度，颜色越深表示当天完成的复习越多。" />
              </div>
            </div>
            <div className="grid gap-2">
              <span className="text-xs font-medium tracking-[0.18em] text-muted-foreground uppercase">
                年份
              </span>
              <Select
                value={String(studyActivityYear)}
                onValueChange={(value) => onStudyActivityYearChange(Number(value))}
              >
                <SelectTrigger className="min-w-[120px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  {(studyActivity?.availableYears.length
                    ? studyActivity.availableYears
                    : [studyActivityYear]
                  ).map((year) => (
                    <SelectItem key={year} value={String(year)}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            <StudyHeatmap cells={heatmapCells} />
          </CardContent>
        </Card>
      </section>

      <Tabs defaultValue="study" className="gap-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase">
              统计视图
            </p>
            <h4 className="text-xl font-semibold tracking-tight text-slate-900">
              先看学习结果，再看 FSRS 调度效果
            </h4>
          </div>
          <TabsList className="h-auto rounded-full bg-muted/70 p-1">
            <TabsTrigger className="rounded-full px-4 py-2" value="study">
              学习统计
            </TabsTrigger>
            <TabsTrigger className="rounded-full px-4 py-2" value="fsrs">
              FSRS 分析
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="study" className="space-y-6">
          <section className="overflow-hidden rounded-[24px] border border-border/70 bg-card shadow-sm">
            <div className="grid gap-0 xl:grid-cols-[minmax(320px,0.92fr)_minmax(0,1.08fr)]">
              <div className="border-b border-border/70 px-6 py-6 xl:border-r xl:border-b-0">
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <h5 className="text-lg font-semibold text-slate-900">主观保留率 vs 目标保持率</h5>
                      <InfoTip content="这里只看跨天复习时的最终自评分：Again 记为未记住，Hard、Good、Easy 记为记住，用来观察主观记忆感受是否接近目标保持率。" />
                    </div>
                  </div>

                  {analytics && overallRetention && hasRetentionData ? (
                    <div className="space-y-5">
                      <div className="grid gap-3 sm:grid-cols-3">
                        <AnalyticsStat
                          label="主观保留率"
                          value={formatPercentage(overallRetention.passRate)}
                        />
                        <AnalyticsStat
                          label="目标保持率"
                          value={formatPercentage(analytics.targetRetention)}
                        />
                        <AnalyticsStat
                          label="差值"
                          value={formatSignedPercentageDelta(
                            overallRetention.passRate - analytics.targetRetention
                          )}
                          tone={
                            overallRetention.passRate >= analytics.targetRetention
                              ? "positive"
                              : "negative"
                          }
                        />
                      </div>
                      <TargetRetentionTrack
                        actual={overallRetention.passRate}
                        target={analytics.targetRetention}
                      />
                    </div>
                  ) : (
                    <EmptyHint text="还没有足够的跨天复习数据，暂时无法计算主观保留率。" />
                  )}
                </div>
              </div>

              <div className="px-6 py-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <h5 className="text-lg font-semibold text-slate-900">跨天复习区间</h5>
                    <InfoTip content="按复习间隔拆开看主观记忆情况。这里同样只看最终自评分：Again 算未记住，Hard、Good、Easy 算记住。" />
                  </div>
                  {analytics && hasRetentionData ? (
                    <>
                      <div className="grid grid-cols-[1fr_auto_auto] gap-3 border-b border-border/60 px-1 pb-3 text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                        <span>区间</span>
                        <span>记住 / 总数</span>
                        <span>保留率</span>
                      </div>
                      <div className="grid gap-0 divide-y divide-border/60 overflow-hidden rounded-[20px] border border-border/60 bg-background/80">
                        {analytics.retentionTable.map((bucket) => (
                          <div
                            key={bucket.label}
                            className="grid grid-cols-[1fr_auto_auto] items-center gap-3 px-4 py-3 text-sm"
                          >
                            <strong className="font-semibold text-slate-900">{bucket.label}</strong>
                            <span className="text-muted-foreground">
                              {bucket.passed} / {bucket.attempts}
                            </span>
                            <Badge variant="outline" className="justify-self-end rounded-full px-3">
                              {formatPercentage(bucket.passRate)}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <EmptyHint text="还没有跨天复习数据，区间统计会在后续复习后自动出现。" />
                  )}
                </div>
              </div>
            </div>
          </section>

          <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(340px,0.92fr)]">
            <Card className="rounded-[24px] border-border/70 shadow-sm">
              <CardHeader className="gap-2">
                <CardTitle>项目概览</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {filteredProjects.length} / {totalProjects} 个项目
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid gap-0 divide-y divide-border/60 overflow-hidden rounded-[20px] border border-border/60 bg-background/80">
                  {filteredProjects.map((project) => (
                    <button
                      key={project.id}
                      type="button"
                      className={cn(
                        "w-full px-4 py-4 text-left transition hover:bg-sky-50/50",
                        project.id === selectedProjectId &&
                          "bg-[linear-gradient(135deg,rgba(254,243,199,0.55),rgba(240,253,250,0.7))]"
                      )}
                      onClick={() => onSelectProject(project.id)}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                          <strong className="block text-sm font-semibold text-slate-900">
                            {project.name}
                          </strong>
                          <p className="text-sm text-muted-foreground">{project.primaryLanguage}</p>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs">
                          <Badge variant="secondary" className="rounded-full px-3">
                            {project.unitCount} 单元
                          </Badge>
                          <Badge variant="outline" className="rounded-full px-3">
                            {project.dueCount} 到期
                          </Badge>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
                {filteredProjects.length === 0 ? (
                  <EmptyHint text="没有匹配的项目，换个关键词试试。" />
                ) : null}
              </CardContent>
            </Card>

            <Card className="rounded-[24px] border-border/70 shadow-sm">
              <CardHeader className="gap-2">
                <CardTitle>待复习队列预览</CardTitle>
                <p className="text-sm text-muted-foreground">{reviewQueue.totalDue} 条到期内容</p>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid gap-0 divide-y divide-border/60 overflow-hidden rounded-[20px] border border-border/60 bg-background/80">
                  {reviewQueue.items.slice(0, 6).map((item) => (
                    <div key={item.id} className="px-4 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="rounded-full px-3">
                          代码补全
                        </Badge>
                        <Badge variant="outline" className="rounded-full px-3">
                          {item.projectName}
                        </Badge>
                      </div>
                      <div className="mt-3 space-y-2">
                        <strong className="block text-sm font-semibold text-slate-900">
                          {item.materialTitle ?? item.title}
                        </strong>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span>到期时间：{formatDueLabel(item.dueAt, item.cardState)}</span>
                        <span>卡片状态：{cardStateLabels[item.cardState]}</span>
                      </div>
                    </div>
                  ))}
                </div>
                {reviewQueue.items.length === 0 ? (
                  <div className="rounded-[22px] border border-dashed border-border px-5 py-6 text-center">
                    <p className="text-sm leading-6 text-muted-foreground">
                      今天没有到期任务，可以继续补充卡片。
                    </p>
                    <Button type="button" variant="outline" className="mt-4" onClick={onGoStudio}>
                      去导入界面
                      <ArrowRight className="size-4" />
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </section>
        </TabsContent>

        <TabsContent value="fsrs" className="space-y-6">
          <section className="overflow-hidden rounded-[24px] border border-border/70 bg-card shadow-sm">
            <div className="grid gap-px bg-border/60 md:grid-cols-2 xl:grid-cols-4">
              <AnalyticsStripItem
                label="目标保持率"
                value={analytics ? formatPercentage(analytics.targetRetention) : "--"}
                hint="FSRS 会尽量把调度结果维持在这个目标附近。"
              />
              <AnalyticsStripItem
                label="平均可提取性"
                value={formatOptionalPercentage(analytics?.averageRetrievability ?? null)}
                hint="表示系统估计当前能成功回忆卡片内容的平均概率。"
              />
              <AnalyticsStripItem
                label="平均稳定期"
                value={formatOptionalDays(analytics?.averageStabilityDays ?? null)}
                hint="稳定期越长，说明记忆能支撑更长的复习间隔。"
              />
              <AnalyticsStripItem
                label="平均难度"
                value={formatOptionalPercentage(analytics?.averageDifficulty ?? null)}
                hint="难度越高，说明这批卡片的稳定期通常更难增长。"
              />
            </div>
          </section>

          <section className="grid gap-6 xl:grid-cols-3">
            <DistributionPanel
              title="可提取性分布"
              info="FSRS 会根据最近一次复习时间和稳定期，估计每张复习卡此刻的回忆成功率。"
              buckets={analytics?.retrievabilityDistribution ?? []}
              summaryLabel="低于目标的复习卡"
              summaryValue={
                analytics ? `${analytics.retrievabilityBelowTargetCount} 张` : "--"
              }
              accentClasses={[
                "bg-rose-400",
                "bg-orange-400",
                "bg-amber-400",
                "bg-lime-500",
                "bg-emerald-500",
              ]}
              emptyText="当前还没有足够的复习卡可以计算可提取性分布。"
            />

            <DistributionPanel
              title="稳定期分布"
              info="稳定期描述的是记忆大致能维持多久，数值越高，下一次复习间隔通常越长。"
              buckets={analytics?.stabilityDistribution ?? []}
              summaryLabel="平均稳定期"
              summaryValue={formatOptionalDays(analytics?.averageStabilityDays ?? null)}
              accentClasses={[
                "bg-sky-300",
                "bg-sky-400",
                "bg-cyan-500",
                "bg-teal-500",
                "bg-emerald-600",
              ]}
              emptyText="当前还没有可用的稳定期数据。"
            />

            <DistributionPanel
              title="难度分布"
              info="难度越高，系统会更谨慎地拉长间隔，因此高难度卡片通常需要更多轮复习。"
              buckets={analytics?.difficultyDistribution ?? []}
              summaryLabel="平均难度"
              summaryValue={formatOptionalPercentage(analytics?.averageDifficulty ?? null)}
              accentClasses={[
                "bg-yellow-300",
                "bg-amber-400",
                "bg-orange-400",
                "bg-orange-500",
                "bg-rose-500",
              ]}
              emptyText="当前还没有可用的难度数据。"
            />
          </section>

          <section className="grid gap-6 xl:grid-cols-[minmax(0,1.12fr)_minmax(340px,0.88fr)]">
            <FsrsEvaluationPanel
              fsrsStatus={fsrsStatus}
              onGoSettings={onGoSettings}
            />

            <DistributionPanel
              title="评分分布"
              info="统计复习日志里你最终提交的评分选择，不包含系统建议评分。"
              buckets={analytics?.ratingDistribution ?? []}
              summaryLabel="主导评分"
              summaryValue={findDominantBucketLabel(analytics?.ratingDistribution ?? [])}
              accentClasses={[
                "bg-rose-400",
                "bg-amber-400",
                "bg-sky-500",
                "bg-emerald-500",
              ]}
              emptyText="当前还没有可用的评分分布数据。"
            />
          </section>
        </TabsContent>
      </Tabs>
    </section>
  );
}

function MetricTile({
  label,
  value,
  icon,
  accent = false,
}: {
  label: string;
  value: string;
  icon: ReactNode;
  accent?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-[20px] border border-border/60 p-4",
        accent
          ? "bg-[linear-gradient(135deg,rgba(15,118,110,0.96),rgba(22,78,99,0.92))] text-white"
          : "bg-background/72"
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span className={cn("text-sm font-medium", accent ? "text-white/80" : "text-muted-foreground")}>
          {label}
        </span>
        <span
          className={cn(
            "inline-flex size-8 items-center justify-center rounded-full",
            accent ? "bg-white/12 text-white" : "bg-background text-slate-700"
          )}
        >
          {icon}
        </span>
      </div>
      <strong className="mt-4 block text-3xl font-semibold tracking-tight">{value}</strong>
    </div>
  );
}

function AnalyticsStat({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "positive" | "negative";
}) {
  return (
    <div className="rounded-[20px] border border-border/60 bg-background/85 px-4 py-4">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <strong
        className={cn(
          "mt-3 block text-2xl font-semibold tracking-tight",
          tone === "positive" && "text-emerald-700",
          tone === "negative" && "text-rose-700",
          tone === "neutral" && "text-slate-900"
        )}
      >
        {value}
      </strong>
    </div>
  );
}

function AnalyticsStripItem({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="bg-card px-5 py-5">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        <InfoTip content={hint} />
      </div>
      <strong className="mt-3 block text-3xl font-semibold tracking-tight text-slate-900">
        {value}
      </strong>
    </div>
  );
}

function TargetRetentionTrack({
  actual,
  target,
}: {
  actual: number;
  target: number;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase">
        <span>实际</span>
        <span>目标</span>
      </div>
      <div className="relative h-4 overflow-hidden rounded-full bg-slate-100">
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(135deg,rgba(14,165,233,0.92),rgba(16,185,129,0.9))]"
          style={{ width: `${Math.max(4, Math.round(actual * 100))}%` }}
        />
        <span
          className="absolute inset-y-[-4px] w-[2px] rounded-full bg-slate-900/80"
          style={{ left: `calc(${Math.min(100, Math.max(0, target * 100))}% - 1px)` }}
        />
      </div>
    </div>
  );
}

function DistributionPanel({
  title,
  info,
  buckets,
  summaryLabel,
  summaryValue,
  accentClasses,
  emptyText,
}: {
  title: string;
  info: string;
  buckets: DistributionBucket[];
  summaryLabel: string;
  summaryValue: string;
  accentClasses: string[];
  emptyText: string;
}) {
  const maxCount = Math.max(...buckets.map((bucket) => bucket.count), 0);
  const total = buckets.reduce((sum, bucket) => sum + bucket.count, 0);

  return (
    <section className="overflow-hidden rounded-[24px] border border-border/70 bg-card shadow-sm">
      <div className="space-y-5 px-6 py-6">
        <div>
          <div className="flex items-center gap-2">
            <h5 className="text-lg font-semibold text-slate-900">{title}</h5>
            <InfoTip content={info} />
          </div>
        </div>

        <div className="rounded-[20px] border border-border/60 bg-background/80 px-4 py-4">
          <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-3">
            <span className="text-sm font-medium text-muted-foreground">{summaryLabel}</span>
            <strong className="text-base font-semibold text-slate-900">{summaryValue}</strong>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>样本总数</span>
            <span>{total}</span>
          </div>
        </div>

        {total > 0 ? (
          <div className="space-y-4">
            {buckets.map((bucket, index) => (
              <div key={bucket.label} className="space-y-2">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium text-slate-900">{bucket.label}</span>
                  <span className="text-muted-foreground">{bucket.count}</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                  <span
                    className={cn(
                      "block h-full rounded-full",
                      accentClasses[index] ?? accentClasses[accentClasses.length - 1] ?? "bg-sky-500"
                    )}
                    style={{
                      width: `${Math.max(
                        6,
                        Math.round((bucket.count / Math.max(maxCount, 1)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyHint text={emptyText} />
        )}
      </div>
    </section>
  );
}

function FsrsEvaluationPanel({
  fsrsStatus,
  onGoSettings,
}: {
  fsrsStatus: FsrsStatus | null;
  onGoSettings: () => void;
}) {
  const evaluation = fsrsStatus?.lastEvaluation ?? null;
  const logLossDelta = evaluation
    ? diffFsrsMetric(evaluation.activeLogLoss, evaluation.defaultLogLoss)
    : null;
  const rmseDelta = evaluation
    ? diffFsrsMetric(evaluation.activeRmseBins, evaluation.defaultRmseBins)
    : null;

  return (
    <section className="overflow-hidden rounded-[24px] border border-border/70 bg-card shadow-sm">
      <div className="space-y-5 px-6 py-6">
        <div className="flex items-center gap-2">
          <h5 className="text-lg font-semibold text-slate-900">参数评估对比</h5>
          <InfoTip content="Log loss 和 RMSE(bins) 都是越小越好，用来判断当前参数是否比默认参数更贴近你的复习历史。" />
        </div>

        {evaluation ? (
          <>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary" className="rounded-full px-3 py-1">
                当前参数 {fsrsStatus?.activeParameterSource === "optimized" ? "优化参数" : "默认参数"}
              </Badge>
              <Badge variant="outline" className="rounded-full px-3 py-1">
                {resolveEvaluationSummary(evaluation, logLossDelta, rmseDelta)}
              </Badge>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <AnalyticsStat
                label="复习日志"
                value={`${evaluation.reviewLogCount}`}
              />
              <AnalyticsStat
                label="评估样本"
                value={`${evaluation.fsrsItemCount}`}
              />
              <AnalyticsStat
                label="跨天复习"
                value={`${evaluation.longTermReviewCount}`}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <ComparisonMetric
                label="当前 Log loss"
                value={formatFsrsMetric(evaluation.activeLogLoss)}
                delta={formatMetricDelta(logLossDelta)}
                tone={metricTone(logLossDelta)}
              />
              <ComparisonMetric
                label="默认 Log loss"
                value={formatFsrsMetric(evaluation.defaultLogLoss)}
              />
              <ComparisonMetric
                label="当前 RMSE(bins)"
                value={formatFsrsMetric(evaluation.activeRmseBins)}
                delta={formatMetricDelta(rmseDelta)}
                tone={metricTone(rmseDelta)}
              />
              <ComparisonMetric
                label="默认 RMSE(bins)"
                value={formatFsrsMetric(evaluation.defaultRmseBins)}
              />
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <EmptyHint text="还没有参数评估结果。" />
            <Button type="button" variant="outline" onClick={onGoSettings}>
              去设置界面评估
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

function ComparisonMetric({
  label,
  value,
  delta,
  tone = "neutral",
}: {
  label: string;
  value: string;
  delta?: string | null;
  tone?: "neutral" | "better" | "worse";
}) {
  return (
    <div
      className={cn(
        "rounded-[18px] border px-4 py-4",
        tone === "better" && "border-emerald-200 bg-emerald-50/80",
        tone === "worse" && "border-amber-200 bg-amber-50/80",
        tone === "neutral" && "border-border/60 bg-background/80",
      )}
    >
      <span className="text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">
        {label}
      </span>
      <strong className="mt-2 block text-2xl font-semibold tracking-tight text-slate-900">
        {value}
      </strong>
      {delta ? (
        <span className="mt-2 block text-xs text-muted-foreground">{delta}</span>
      ) : null}
    </div>
  );
}

function StudyHeatmap({
  cells,
}: {
  cells: Array<{ date: string; count: number; outsideYear: boolean }>;
}) {
  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[48px_minmax(0,1fr)] gap-4">
        <div className="grid grid-rows-7 gap-1.5 pt-0.5 text-[11px] text-muted-foreground">
          {["周日", "周一", "周二", "周三", "周四", "周五", "周六"].map((label) => (
            <span key={label} className="flex h-3 items-center">
              {label}
            </span>
          ))}
        </div>
        <div className="overflow-x-auto pb-2">
          <div className="inline-grid grid-flow-col auto-cols-max gap-1.5">
            {weeks.map((week, weekIndex) => (
              <div key={`${week[0]?.date ?? weekIndex}`} className="grid grid-rows-7 gap-1.5">
                {week.map((cell) => (
                  <div
                    key={cell.date}
                    className={cn(
                      "size-3 rounded-[4px] border border-white/30 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]",
                      heatmapLevelClass(cell.count, cell.outsideYear)
                    )}
                    title={`${cell.date} · ${cell.count} 条复习`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span>少</span>
        <div className="flex gap-1.5">
          {[0, 1, 2, 3, 4].map((level) => (
            <i
              key={level}
              className={cn("size-3 rounded-[4px] not-italic", heatmapLevelClass(level, false, true))}
            />
          ))}
        </div>
        <span>多</span>
      </div>
    </div>
  );
}

function EmptyHint({ text }: { text: string }) {
  return (
    <div className="rounded-[22px] border border-dashed border-border px-5 py-6 text-center">
      <p className="text-sm leading-6 text-muted-foreground">{text}</p>
    </div>
  );
}

function formatPercentage(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function formatOptionalPercentage(value: number | null) {
  if (value === null) {
    return "--";
  }

  return formatPercentage(value);
}

function formatSignedPercentageDelta(value: number) {
  const absolute = Math.abs(value);
  const prefix = value > 0 ? "+" : value < 0 ? "-" : "";

  return `${prefix}${(absolute * 100).toFixed(1)}%`;
}

function formatOptionalDays(value: number | null) {
  if (value === null) {
    return "--";
  }

  if (value < 1) {
    return `${(value * 24).toFixed(1)} 小时`;
  }

  return `${value.toFixed(1)} 天`;
}

function metricTone(delta: number | null): "neutral" | "better" | "worse" {
  if (delta === null || Math.abs(delta) < 0.0005) {
    return "neutral";
  }

  return delta < 0 ? "better" : "worse";
}

function formatMetricDelta(delta: number | null) {
  if (delta === null || Math.abs(delta) < 0.0005) {
    return null;
  }

  return `较默认 ${delta < 0 ? "" : "+"}${delta.toFixed(4)}`;
}

function resolveEvaluationSummary(
  evaluation: NonNullable<FsrsStatus["lastEvaluation"]>,
  logLossDelta: number | null,
  rmseDelta: number | null,
) {
  if (evaluation.activeParameterSource === "default") {
    return "当前使用默认参数";
  }

  if (logLossDelta === null && rmseDelta === null) {
    return "部分评估指标暂不可用";
  }

  const logLossBetter = logLossDelta !== null && logLossDelta < -0.0005;
  const rmseBetter = rmseDelta !== null && rmseDelta < -0.0005;
  const logLossWorse = logLossDelta !== null && logLossDelta > 0.0005;
  const rmseWorse = rmseDelta !== null && rmseDelta > 0.0005;

  if ((logLossBetter || logLossDelta === 0) && (rmseBetter || rmseDelta === 0)) {
    return "当前参数更贴近历史";
  }

  if (logLossWorse && rmseWorse) {
    return "默认参数更贴近历史";
  }

  return "两组参数结果接近";
}

function findDominantBucketLabel(buckets: DistributionBucket[]) {
  if (buckets.length === 0) {
    return "--";
  }

  const dominantBucket = [...buckets].sort((left, right) => right.count - left.count)[0];

  return dominantBucket?.count ? dominantBucket.label : "--";
}

function heatmapLevelClass(count: number, outsideYear: boolean, isLegend = false) {
  if (outsideYear && !isLegend) {
    return "bg-slate-100";
  }
  if (count >= 8) {
    return "bg-teal-900";
  }
  if (count >= 5) {
    return "bg-teal-700";
  }
  if (count >= 3) {
    return "bg-emerald-600";
  }
  if (count >= 1) {
    return "bg-emerald-300";
  }
  return "bg-slate-100";
}
