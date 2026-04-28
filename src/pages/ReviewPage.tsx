import type { ReactNode } from "react";

import { ArrowRight, CheckCheck, Eye, EyeOff, Play, StopCircle, TimerReset } from "lucide-react";

import { MarkdownBlock } from "@/components/MarkdownBlock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { InfoTip } from "@/components/ui/info-tip";
import { cn } from "@/lib/utils";
import { CodeEditor } from "../components/CodeEditor";
import type { CodeHighlightRange } from "../components/CodeEditor";
import type { ReviewSuggestion } from "../reviewHeuristics";
import type {
  AppSettings,
  MemoryUnit,
  ReviewQueue,
  ReviewRating,
  UpdateSettingsInput,
} from "../types";

type ReviewView = "home" | "session" | "finished";

interface ReviewPageProps {
  reviewView: ReviewView;
  currentReviewItem: MemoryUnit | null;
  sessionCompletedCount: number;
  sessionPlannedCount: number;
  reviewQueue: ReviewQueue;
  reviewedToday: number;
  settings: AppSettings | null;
  settingsForm: UpdateSettingsInput;
  refreshing: boolean;
  onStartReviewSession: () => void;
  onGoStudio: () => void;
  onLeaveReviewSession: () => void;
  ratingLabels: Record<ReviewRating, { title: string; note: string }>;
  elapsedSeconds: number;
  answerVisible: boolean;
  onToggleAnswer: () => void;
  reviewDraftCode: string;
  onReviewDraftChange: (value: string) => void;
  reviewDraftHighlights: CodeHighlightRange[];
  solvedCodeSnippet: string;
  currentReviewSuggestion: ReviewSuggestion;
  currentReviewEvaluation: {
    isCorrect: boolean;
    matchedCount: number;
    totalCount: number;
    gapResults: Array<{
      placeholder: string;
      expected: string;
      actual: string;
      matches: boolean;
      from: number | null;
      to: number | null;
    }>;
  } | null;
  editCount: number;
  onRate: (rating: ReviewRating) => void;
  currentReviewMaterialTitle: string | null;
  currentReviewProblemDescription: string | null;
}

export function ReviewPage({
  reviewView,
  currentReviewItem,
  sessionCompletedCount,
  sessionPlannedCount,
  reviewQueue,
  reviewedToday,
  settings,
  settingsForm,
  refreshing,
  onStartReviewSession,
  onGoStudio,
  onLeaveReviewSession,
  ratingLabels,
  elapsedSeconds,
  answerVisible,
  onToggleAnswer,
  reviewDraftCode,
  onReviewDraftChange,
  reviewDraftHighlights,
  solvedCodeSnippet,
  currentReviewSuggestion,
  currentReviewEvaluation,
  editCount,
  onRate,
  currentReviewMaterialTitle,
  currentReviewProblemDescription,
}: ReviewPageProps) {
  if (reviewView === "home") {
    return (
      <section className="space-y-6">
        <section className="overflow-hidden rounded-[28px] border border-border/60 bg-card shadow-sm">
          <div className="bg-[radial-gradient(circle_at_top_left,_rgba(59,130,246,0.16),_transparent_32%),radial-gradient(circle_at_bottom_right,_rgba(249,115,22,0.16),_transparent_30%),linear-gradient(135deg,_rgba(255,255,255,0.96),_rgba(248,250,252,0.93))] px-6 py-7 sm:px-8">
            <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
              <div className="max-w-3xl space-y-2">
                <p className="text-xs font-semibold tracking-[0.22em] text-sky-700 uppercase">复习界面</p>
                <div className="flex items-center gap-2">
                  <h3 className="text-2xl font-semibold tracking-tight text-slate-900">复习概览</h3>
                  <InfoTip content="这里先看今天的到期队列和上限设置，真正作答会在独立复习会话里进行。" />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Badge className="rounded-full px-3 py-1">{reviewQueue.totalDue} 条到期</Badge>
                <Badge variant="secondary" className="rounded-full px-3 py-1">
                  {reviewQueue.newDueCount} 张新卡
                </Badge>
                <Badge variant="secondary" className="rounded-full px-3 py-1">
                  {reviewQueue.reviewDueCount} 张复习 / 初学卡
                </Badge>
                <Badge variant="outline" className="rounded-full px-3 py-1">
                  {reviewedToday} 条已完成
                </Badge>
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-6">
          <Card className="rounded-[24px] border-border/70 shadow-sm">
            <CardHeader className="gap-2">
              <div className="flex items-center gap-2">
                <CardTitle>复习会话入口</CardTitle>
                <InfoTip content="今天的到期队列由 FSRS 调度器决定，开始后会进入独立复习会话。" />
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-[24px] border border-border/60 bg-[linear-gradient(135deg,rgba(15,118,110,0.96),rgba(22,78,99,0.92))] p-5 text-white shadow-sm">
                <span className="text-sm text-white/75">条到期待复习</span>
                <strong className="mt-3 block text-5xl font-semibold tracking-tight">
                  {reviewQueue.totalDue}
                </strong>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <InfoTile label="新卡" value={`${reviewQueue.newDueCount}`} />
                <InfoTile label="复习 / 初学" value={`${reviewQueue.reviewDueCount}`} />
                <InfoTile
                  label="今日上限"
                  value={`新卡 ${settings?.dailyNewLimit ?? settingsForm.dailyNewLimit} / 复习 ${
                    settings?.dailyReviewLimit ?? settingsForm.dailyReviewLimit
                  }`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" size="lg" onClick={onStartReviewSession} disabled={refreshing}>
                  <Play className="size-4" />
                  {refreshing ? "正在准备复习..." : "开始复习"}
                </Button>
                <Button type="button" variant="outline" onClick={onGoStudio}>
                  先去补内容
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>
      </section>
    );
  }

  if (reviewView === "session" && currentReviewItem) {
    const progressCurrent = Math.min(sessionCompletedCount + 1, Math.max(1, sessionPlannedCount));
    const progressTotal = Math.max(1, sessionPlannedCount);
    const reviewTitle =
      currentReviewMaterialTitle ?? currentReviewItem.materialTitle ?? currentReviewItem.title;
    const gapResults = currentReviewEvaluation?.gapResults ?? [];

    return (
      <section className="space-y-4">
        <section className="rounded-[20px] border border-border/70 bg-card/90 px-4 py-3 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-slate-950">复习会话</h3>
              <InfoTip content="完成当前卡片后，系统会自动切换到下一条到期内容。" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="rounded-full px-2.5 py-0.5">
                进度 {progressCurrent}/{progressTotal}
              </Badge>
              <Badge variant="secondary" className="rounded-full px-2.5 py-0.5">
                {reviewQueue.totalDue} 条剩余
              </Badge>
              <div className="flex items-center gap-2 rounded-full border border-border/60 bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground">
                <TimerReset className="size-3.5" />
                已用时 {elapsedSeconds}s
              </div>
              <Button type="button" size="sm" variant="outline" onClick={onLeaveReviewSession}>
                <StopCircle className="size-4" />
                结束会话
              </Button>
            </div>
          </div>
        </section>

        <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_340px]">
          <Card size="sm" className="rounded-[22px] border-border/70 shadow-sm">
            <CardHeader className="gap-2 border-b border-border/60">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge className="rounded-full px-2.5 py-0.5">代码补全</Badge>
                    <Badge variant="outline" className="rounded-full px-2.5 py-0.5">
                      {currentReviewItem.projectName}
                    </Badge>
                    <Badge variant="outline" className="rounded-full px-2.5 py-0.5">
                      {currentReviewItem.language || "通用"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="truncate text-[1.05rem] font-semibold tracking-tight text-slate-950 sm:text-[1.15rem]">
                      {reviewTitle}
                    </CardTitle>
                    <InfoTip content="先看题目，再在下方代码区直接补空，最后再判断自己是否记得。" />
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <PanelBlock
                title="代码"
                actions={
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={onToggleAnswer}>
                      {answerVisible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      {answerVisible ? "隐藏答案" : "揭示答案"}
                    </Button>
                  </div>
                }
              >
                <CodeEditor
                  language={currentReviewItem.language}
                  value={reviewDraftCode}
                  onChange={onReviewDraftChange}
                  minHeight="clamp(280px, 46vh, 420px)"
                  highlights={reviewDraftHighlights}
                />
              </PanelBlock>

              {answerVisible ? (
                <PanelBlock title="参考答案">
                  <div className="space-y-3">
                    <CodeEditor
                      language={currentReviewItem.language}
                      value={solvedCodeSnippet}
                      readOnly
                      minHeight="220px"
                    />
                    <CodeEditor
                      language={currentReviewItem.language}
                      value={currentReviewItem.answer}
                      readOnly
                      minHeight="140px"
                    />
                    {currentReviewItem.explanation ? (
                      <div className="space-y-1.5">
                        <h4 className="text-sm font-semibold text-slate-900">解析</h4>
                        <p className="text-sm leading-6 text-slate-700">{currentReviewItem.explanation}</p>
                      </div>
                    ) : null}
                  </div>
                </PanelBlock>
              ) : null}
            </CardContent>
          </Card>

          <aside className="grid content-start gap-3 xl:sticky xl:top-4">
            <SidebarCard title="题目" description="先快速确认题意，再回到左侧补全代码。">
              <div className="max-h-[220px] overflow-auto pr-1">
                {currentReviewProblemDescription ? (
                  <MarkdownBlock content={currentReviewProblemDescription} />
                ) : (
                  <p className="text-sm leading-6 text-slate-700">当前卡片没有题目详情。</p>
                )}
              </div>
            </SidebarCard>

            <SidebarCard
              title="本次表现"
              description="保留最关键的两个判断指标。"
              info="这里只保留当前作答最关键的两个指标，方便你横向快速判断。"
            >
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
                <ReviewMetricTile
                  label="修改次数"
                  value={`${editCount}`}
                  note="越少通常越接近真实记忆。"
                />
                <ReviewMetricTile
                  label="答案匹配"
                  value={
                    currentReviewEvaluation
                      ? `${currentReviewEvaluation.matchedCount}/${currentReviewEvaluation.totalCount}`
                      : "--"
                  }
                  note={
                    currentReviewEvaluation
                      ? currentReviewEvaluation.isCorrect
                        ? "全部空位匹配"
                        : "还有空位未匹配"
                      : "等待加载当前复习卡片。"
                  }
                  accent={currentReviewEvaluation?.isCorrect ?? false}
                />
              </div>
              {gapResults.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {gapResults.map((gap) => (
                    <Badge
                      key={gap.placeholder}
                      variant="outline"
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px]",
                        gap.matches
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-amber-200 bg-amber-50 text-amber-900",
                      )}
                    >
                      {gap.placeholder} {gap.matches ? "匹配" : "未匹配"}
                    </Badge>
                  ))}
                </div>
              ) : null}
            </SidebarCard>

            <SidebarCard
              title="是否记得"
              description={`系统建议：${ratingLabels[currentReviewSuggestion.rating].title}`}
              info="系统会给出建议，但最终还是以你的主观记忆感受来决定评分。"
            >
              <p className="text-xs leading-5 text-muted-foreground">
                {currentReviewSuggestion.reasons.join(" ")}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {(Object.keys(ratingLabels) as ReviewRating[]).map((rating) => (
                  <button
                    key={rating}
                    type="button"
                    className={cn(
                      "w-full rounded-[16px] border px-3 py-3 text-left transition",
                      rating === currentReviewSuggestion.rating
                        ? "border-sky-300 bg-[linear-gradient(135deg,rgba(224,242,254,0.92),rgba(236,253,245,0.96))] shadow-sm"
                        : "border-border/60 bg-background/80 hover:border-slate-300 hover:bg-muted/30",
                    )}
                    onClick={() => onRate(rating)}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <strong className="block text-sm font-semibold text-slate-900">
                          {ratingLabels[rating].title}
                        </strong>
                        {rating === currentReviewSuggestion.rating ? (
                          <Badge className="rounded-full px-2 py-0.5 text-[10px]">建议</Badge>
                        ) : null}
                      </div>
                      <p className="text-[12.5px] leading-5 text-muted-foreground">
                        {ratingLabels[rating].note}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </SidebarCard>
          </aside>
        </section>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <Card className="rounded-[28px] border-border/70 shadow-sm">
        <CardContent className="flex flex-col items-start gap-4 px-6 py-7 sm:px-8">
          <div className="inline-flex rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold tracking-[0.18em] text-emerald-800 uppercase">
            已完成
          </div>
          <div className="space-y-2">
            <h3 className="text-2xl font-semibold tracking-tight text-slate-950">
              {sessionPlannedCount > 0 ? "本轮复习已完成" : "今天没有到期任务"}
            </h3>
            <p className="max-w-2xl text-sm leading-7 text-muted-foreground">
              {sessionPlannedCount > 0
                ? `本次会话共处理了 ${sessionCompletedCount} 条复习内容。`
                : "当前没有到期任务。"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={onLeaveReviewSession}>
              <CheckCheck className="size-4" />
              返回复习首页
            </Button>
            <Button type="button" variant="outline" onClick={onGoStudio}>
              去导入界面补内容
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

function PanelBlock({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-2.5 border-t border-border/60 pt-3 first:border-t-0 first:pt-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
        {actions ? <div className="sm:shrink-0">{actions}</div> : null}
      </div>
      <div>{children}</div>
    </section>
  );
}

function SidebarCard({
  title,
  description,
  info,
  children,
}: {
  title: string;
  description?: string;
  info?: string;
  children: ReactNode;
}) {
  return (
    <Card size="sm" className="rounded-[20px] border-border/70 shadow-sm">
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
            {info ? <InfoTip content={info} /> : null}
          </div>
          {description ? (
            <p className="text-xs leading-5 text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function ReviewMetricTile({
  label,
  value,
  note,
  accent = false,
}: {
  label: string;
  value: string;
  note: string;
  accent?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-[16px] border px-3 py-3",
        accent
          ? "border-emerald-200 bg-emerald-50/80"
          : "border-border/60 bg-background/80"
      )}
    >
      <span className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
        {label}
      </span>
      <strong className="mt-2 block text-[1.65rem] font-semibold tracking-tight text-slate-950">
        {value}
      </strong>
      <p className="mt-1.5 text-[12.5px] leading-5 text-muted-foreground">{note}</p>
    </div>
  );
}

function InfoTile({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-[18px] border border-border/60 bg-background/72 px-4 py-3">
      <span className="block text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">
        {label}
      </span>
      <strong className="mt-2 block text-sm font-semibold leading-6 text-slate-900">{value}</strong>
    </div>
  );
}
