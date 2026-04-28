import { type FormEvent, type ReactNode, useState } from "react";

import {
  Database,
  RefreshCw,
  Save,
  ShieldCheck,
  ShieldX,
  Trash2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { InfoTip } from "@/components/ui/info-tip";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { diffFsrsMetric, formatFsrsMetric } from "@/utils/fsrs";
import { formatDateTime } from "../utils/date";
import type {
  FsrsStatus,
  LeetcodeAuthStatus,
  UpdateSettingsInput,
} from "../types";

interface SettingsPageProps {
  settingsForm: UpdateSettingsInput;
  fsrsStatus: FsrsStatus | null;
  databasePath: string;
  leetcodeAuthStatus: LeetcodeAuthStatus | null;
  optimizingFsrs: boolean;
  evaluatingFsrs: boolean;
  resettingFsrs: boolean;
  checkingLeetcodeAuth: boolean;
  openingLeetcodeAuth: boolean;
  clearingLeetcodeAuth: boolean;
  onSettingsFormChange: (nextValue: UpdateSettingsInput) => void;
  onOptimizeFsrsParameters: () => void;
  onEvaluateFsrsParameters: () => void;
  onResetFsrsParameters: () => void;
  onExportDatabaseBackup: () => void;
  onRestoreDatabaseBackup: (backupPath: string) => void;
  onClearImportCaches: () => void;
  onRefreshLeetcodeAuthStatus: () => void;
  onOpenLeetcodeAuthWindow: () => void;
  onClearLeetcodeAuth: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function SettingsPage({
  settingsForm,
  fsrsStatus,
  databasePath,
  leetcodeAuthStatus,
  optimizingFsrs,
  evaluatingFsrs,
  resettingFsrs,
  checkingLeetcodeAuth,
  openingLeetcodeAuth,
  clearingLeetcodeAuth,
  onSettingsFormChange,
  onOptimizeFsrsParameters,
  onEvaluateFsrsParameters,
  onResetFsrsParameters,
  onExportDatabaseBackup,
  onRestoreDatabaseBackup,
  onClearImportCaches,
  onRefreshLeetcodeAuthStatus,
  onOpenLeetcodeAuthWindow,
  onClearLeetcodeAuth,
  onSubmit,
}: SettingsPageProps) {
  const [restorePath, setRestorePath] = useState("");
  const fsrsEvaluation = fsrsStatus?.lastEvaluation ?? null;
  const fsrsLogLossDelta = fsrsEvaluation
    ? diffFsrsMetric(fsrsEvaluation.activeLogLoss, fsrsEvaluation.defaultLogLoss)
    : null;
  const fsrsRmseDelta = fsrsEvaluation
    ? diffFsrsMetric(fsrsEvaluation.activeRmseBins, fsrsEvaluation.defaultRmseBins)
    : null;
  const isLeetcodeAuthorized = Boolean(leetcodeAuthStatus?.authorized);
  const leetcodeIdentity =
    leetcodeAuthStatus?.username ?? leetcodeAuthStatus?.userSlug ?? null;

  const reviewLimitLabel =
    settingsForm.dailyReviewLimit > 0 ? `${settingsForm.dailyReviewLimit} 条 / 天` : "不限制";
  const parameterSourceLabel =
    fsrsStatus?.activeParameterSource === "optimized" ? "优化参数" : "默认参数";

  return (
    <section className="space-y-6">
      <section className="overflow-hidden rounded-[28px] border border-border/60 bg-card shadow-sm">
        <div className="bg-[radial-gradient(circle_at_top_left,_rgba(14,165,233,0.18),_transparent_28%),radial-gradient(circle_at_bottom_right,_rgba(16,185,129,0.16),_transparent_26%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.94))] px-6 py-7 sm:px-8">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="max-w-3xl space-y-3">
              <p className="text-xs font-semibold tracking-[0.22em] text-sky-700 uppercase">
                设置中心
              </p>
              <h3 className="text-2xl font-semibold tracking-tight text-slate-900">
                调度、缓存与存储策略
              </h3>
              <p className="text-sm leading-6 text-slate-600">
                这里集中管理每日学习节奏、FSRS 参数、在线导入缓存和本地数据库。保存后会立即影响后续导入、复习和统计行为。
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <SettingsSummaryPill label="每日复习节奏" value={reviewLimitLabel} />
              <SettingsSummaryPill
                label="目标保持率"
                value={`${Math.round(settingsForm.desiredRetention * 100)}%`}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.18fr)_minmax(360px,0.82fr)]">
        <Card className="rounded-[24px] border-border/70 shadow-sm">
          <CardHeader className="gap-2">
            <div className="flex items-center gap-2">
              <CardTitle>全局设置</CardTitle>
              <InfoTip content="这里的修改会立刻影响调度、导入缓存和自动分析。" />
            </div>
          </CardHeader>
          <CardContent>
            <form className="space-y-6" onSubmit={onSubmit}>
              <SettingsSection
                title="调度设置"
                description="控制每天出现多少卡、学习日何时切换，以及学习卡和重学卡如何推进。"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="每日新卡上限">
                    <Input
                      type="number"
                      min={0}
                      value={settingsForm.dailyNewLimit}
                      onChange={(event) =>
                        onSettingsFormChange({
                          ...settingsForm,
                          dailyNewLimit: Number(event.target.value || 0),
                        })
                      }
                    />
                  </Field>
                  <Field label="每日复习上限">
                    <Input
                      type="number"
                      min={0}
                      value={settingsForm.dailyReviewLimit}
                      onChange={(event) =>
                        onSettingsFormChange({
                          ...settingsForm,
                          dailyReviewLimit: Number(event.target.value || 0),
                        })
                      }
                    />
                  </Field>
                </div>

                <Field
                  label="次日起点"
                  hint="24 小时制，格式为 `HH:mm`。到这个时间点之后，系统才会把当前时刻算作新的一天，例如 `04:00`。"
                >
                  <Input
                    type="time"
                    step={60}
                    value={settingsForm.nextDayStart}
                    onChange={(event) =>
                      onSettingsFormChange({
                        ...settingsForm,
                        nextDayStart: event.target.value,
                      })
                    }
                  />
                </Field>

                <Field
                  label="初学间隔"
                  hint="多个间隔之间用空格分隔，例如 `1m 10m`。选择“良好”会逐步推进，全部完成后转为复习卡。"
                >
                  <Input
                    value={settingsForm.learningSteps}
                    onChange={(event) =>
                      onSettingsFormChange({
                        ...settingsForm,
                        learningSteps: event.target.value,
                      })
                    }
                    placeholder="例如 1m 10m"
                  />
                </Field>

                <Field
                  label="重来间隔"
                  hint="多个间隔之间用空格分隔，例如 `10m`。留空表示复习卡“重来”后不进入重学阶段。"
                >
                  <Input
                    value={settingsForm.relearningSteps}
                    onChange={(event) =>
                      onSettingsFormChange({
                        ...settingsForm,
                        relearningSteps: event.target.value,
                      })
                    }
                    placeholder="例如 10m"
                  />
                </Field>
              </SettingsSection>

              <SettingsSection
                title="复习设置"
                description="长期复习强度由 FSRS 决定，这里统一控制目标保持率与参数操作。"
              >
                <Field
                  label="目标记忆保留率"
                  hint="推荐 0.85 到 0.95。数值越高，排程越密集。"
                >
                  <Input
                    type="number"
                    min={0.7}
                    max={0.99}
                    step={0.01}
                    value={settingsForm.desiredRetention}
                    onChange={(event) =>
                      onSettingsFormChange({
                        ...settingsForm,
                        desiredRetention: Number(event.target.value || 0.9),
                      })
                    }
                  />
                </Field>

                <div className="grid gap-4 rounded-[22px] border border-border/60 bg-background/80 p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="rounded-full px-3 py-1 text-xs">
                          当前参数 {parameterSourceLabel}
                        </Badge>
                        <Badge variant="outline" className="rounded-full px-3 py-1 text-xs">
                          上次优化 {formatDateTime(fsrsStatus?.lastOptimizedAt ?? null)}
                        </Badge>
                        <InfoTip content="参数优化会读取历史复习日志，用更贴近你自身记忆曲线的一组参数替换默认 FSRS 模型。" />
                      </div>
                      <p className="text-sm leading-6 text-muted-foreground">
                        先优化参数，再评估当前模型与默认模型的贴合程度；如果结果不理想，也可以随时恢复默认参数。
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={optimizingFsrs || evaluatingFsrs || resettingFsrs}
                        onClick={onOptimizeFsrsParameters}
                      >
                        {optimizingFsrs ? "正在优化..." : "优化 FSRS 参数"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={optimizingFsrs || evaluatingFsrs || resettingFsrs}
                        onClick={onEvaluateFsrsParameters}
                      >
                        {evaluatingFsrs ? "正在评估..." : "评估当前参数"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={
                          !fsrsStatus?.hasOptimizedParameters ||
                          optimizingFsrs ||
                          evaluatingFsrs ||
                          resettingFsrs
                        }
                        onClick={onResetFsrsParameters}
                      >
                        {resettingFsrs ? "正在恢复..." : "恢复默认参数"}
                      </Button>
                    </div>
                  </div>

                  {fsrsEvaluation ? (
                    <div className="grid gap-3 rounded-[20px] border border-border/60 bg-card/80 p-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <strong className="text-sm font-semibold text-slate-900">
                            当前评估结果
                          </strong>
                          <InfoTip content="Log loss 和 RMSE(bins) 都是越小越好；如果当前参数低于默认参数，说明它更贴近你已有的复习历史。" />
                        </div>
                        <p className="text-xs leading-5 text-muted-foreground">
                          {fsrsEvaluation.reviewLogCount} 条日志 · {fsrsEvaluation.fsrsItemCount} 条样本 · 跨天复习 {fsrsEvaluation.longTermReviewCount} 条
                        </p>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <MetricTile
                          label="当前 Log loss"
                          value={formatFsrsMetric(fsrsEvaluation.activeLogLoss)}
                          tone={metricTone(fsrsLogLossDelta)}
                        />
                        <MetricTile
                          label="当前 RMSE(bins)"
                          value={formatFsrsMetric(fsrsEvaluation.activeRmseBins)}
                          tone={metricTone(fsrsRmseDelta)}
                        />
                        <MetricTile
                          label="默认 Log loss"
                          value={formatFsrsMetric(fsrsEvaluation.defaultLogLoss)}
                        />
                        <MetricTile
                          label="默认 RMSE(bins)"
                          value={formatFsrsMetric(fsrsEvaluation.defaultRmseBins)}
                        />
                      </div>
                      <p className="text-xs leading-5 text-muted-foreground">
                        上次评估时间：{formatDateTime(fsrsEvaluation.evaluatedAt)}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-[20px] border border-dashed border-border/70 bg-background/70 px-4 py-4 text-sm text-muted-foreground">
                      尚无评估结果。完成几轮跨天复习后，可以回到这里评估当前参数是否更贴近你的历史表现。
                    </div>
                  )}
                </div>
              </SettingsSection>

              <SettingsSection
                title="缓存设置"
                description="控制在线导入时如何读取题单、题目和题面缓存。"
                helpContent={
                  <>
                    <p>
                      这组设置只影响洛谷、LeetCode 这类在线导入时的题单列表、题目列表和题面详情读取。
                    </p>
                    <p>
                      开启“优先缓存”后，会先使用本地缓存；缓存过期或你手动刷新时，软件会重新联网拉取并覆盖旧缓存。
                    </p>
                    <p>这里不会影响已经保存到项目里的材料、卡片和复习记录。</p>
                  </>
                }
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="题面缓存有效期（小时）">
                    <Input
                      type="number"
                      min={1}
                      value={settingsForm.cacheTtlHours}
                      onChange={(event) =>
                        onSettingsFormChange({
                          ...settingsForm,
                          cacheTtlHours: Number(event.target.value || 1),
                        })
                      }
                    />
                  </Field>

                  <Field label="是否优先使用缓存">
                    <BooleanSelect
                      value={settingsForm.preferCache}
                      trueLabel="优先缓存"
                      falseLabel="总是重新拉取"
                      onChange={(nextValue) =>
                        onSettingsFormChange({
                          ...settingsForm,
                          preferCache: nextValue,
                        })
                      }
                    />
                  </Field>
                </div>
              </SettingsSection>

              <SettingsSection
                title="分析设置"
                description="控制自动分析后的打开方式和默认空位数量。"
              >
                <Field label="自动分析后是否直接打开卡片编辑">
                  <BooleanSelect
                    value={settingsForm.autoOpenDraftAfterAnalysis}
                    trueLabel="直接编辑"
                    falseLabel="仅生成卡片"
                    onChange={(nextValue) =>
                      onSettingsFormChange({
                        ...settingsForm,
                        autoOpenDraftAfterAnalysis: nextValue,
                      })
                    }
                  />
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="默认空位数上限">
                    <Input
                      type="number"
                      min={1}
                      max={3}
                      value={settingsForm.defaultGapLimit}
                      onChange={(event) =>
                        onSettingsFormChange({
                          ...settingsForm,
                          defaultGapLimit: Number(event.target.value || 1),
                        })
                      }
                    />
                  </Field>
                </div>
              </SettingsSection>

              <div className="flex flex-col gap-3 rounded-[24px] border border-sky-200/70 bg-[linear-gradient(135deg,rgba(240,249,255,0.96),rgba(236,253,245,0.92))] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <strong className="text-sm font-semibold text-slate-900">
                    保存后立即生效
                  </strong>
                  <p className="text-sm leading-6 text-slate-600">
                    新的调度上限、保持率目标和分析偏好会立刻用于后续学习流程。
                  </p>
                </div>
                <Button type="submit" size="lg" className="shrink-0">
                  <Save className="size-4" />
                  保存设置
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          <Card className="rounded-[24px] border-border/70 shadow-sm">
            <CardHeader className="gap-2">
              <div className="flex items-center gap-2">
                <CardTitle>数据库与备份</CardTitle>
                <InfoTip content="这里管理数据库位置以及备份恢复。" />
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <Field label="数据库位置">
                <Input value={databasePath} readOnly />
              </Field>

              <div className="grid gap-3">
                <Button type="button" variant="outline" onClick={onExportDatabaseBackup}>
                  <Database className="size-4" />
                  导出数据库备份
                </Button>
              </div>

              <div className="rounded-[20px] border border-border/60 bg-muted/20 p-4">
                <Field
                  label="从备份恢复"
                  hint="输入备份文件的完整路径后恢复。恢复后会立刻刷新当前数据。"
                >
                  <div className="grid gap-3">
                    <Input
                      value={restorePath}
                      onChange={(event) => setRestorePath(event.target.value)}
                      placeholder="例如 /Users/you/Library/Application Support/.../backups/xxx.sqlite3"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!restorePath.trim()}
                      onClick={() => onRestoreDatabaseBackup(restorePath)}
                    >
                      从该路径恢复
                    </Button>
                  </div>
                </Field>
              </div>
            </CardContent>
          </Card>

          <Card
            className={cn(
              "rounded-[24px] border shadow-sm transition-colors",
              isLeetcodeAuthorized
                ? "border-emerald-200/80 bg-[linear-gradient(135deg,rgba(236,253,245,0.96),rgba(248,250,252,0.92))]"
                : "border-border/70",
            )}
          >
            <CardHeader className="gap-2">
              <div className="flex items-center gap-2">
                <CardTitle>LeetCode 授权</CardTitle>
                <InfoTip content="用于读取你最近一次执行通过（AC）的提交代码。" />
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={isLeetcodeAuthorized ? "secondary" : "outline"}
                      className={cn(
                        "rounded-full px-3 py-1",
                        isLeetcodeAuthorized &&
                          "border border-emerald-200 bg-emerald-100 text-emerald-800",
                      )}
                    >
                      {isLeetcodeAuthorized ? "已授权" : "未授权"}
                    </Badge>
                    {leetcodeIdentity ? (
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-3 py-1 text-sm",
                          isLeetcodeAuthorized
                            ? "border-emerald-200/80 bg-white/75 text-emerald-900"
                            : "border-border/60 bg-background/80 text-slate-700",
                        )}
                      >
                        {leetcodeIdentity}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm leading-6 text-muted-foreground">
                    {isLeetcodeAuthorized
                      ? "授权完成后，导入页可以直接读取最近一次 AC 提交。"
                      : "如果你想直接抓取最近一次 AC 代码，可以先在这里完成网页授权。"}
                  </p>
                </div>

                <div
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm",
                    isLeetcodeAuthorized
                      ? "border-emerald-200/80 bg-white/80 text-emerald-900"
                      : "border-border/60 bg-muted/30 text-muted-foreground",
                  )}
                >
                  {isLeetcodeAuthorized ? (
                    <ShieldCheck className="size-4" />
                  ) : (
                    <ShieldX className="size-4" />
                  )}
                  {isLeetcodeAuthorized ? "授权有效" : "等待授权"}
                </div>
              </div>

              <p className="text-xs leading-5 text-muted-foreground">
                {leetcodeAuthStatus
                  ? `上次检查：${formatDateTime(leetcodeAuthStatus.checkedAt)}`
                  : "尚未检查授权状态。"}
              </p>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant={isLeetcodeAuthorized ? "outline" : "default"}
                  disabled={openingLeetcodeAuth}
                  onClick={onOpenLeetcodeAuthWindow}
                >
                  {openingLeetcodeAuth ? "正在打开..." : "网页登录授权"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={checkingLeetcodeAuth}
                  onClick={onRefreshLeetcodeAuthStatus}
                >
                  <RefreshCw className={checkingLeetcodeAuth ? "size-4 animate-spin" : "size-4"} />
                  {checkingLeetcodeAuth ? "正在检查..." : "刷新授权状态"}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={!leetcodeAuthStatus?.authorized || clearingLeetcodeAuth}
                  onClick={onClearLeetcodeAuth}
                >
                  <Trash2 className="size-4" />
                  {clearingLeetcodeAuth ? "正在解除..." : "解除授权"}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-[24px] border-border/70 shadow-sm">
            <CardHeader className="gap-2">
              <div className="flex items-center gap-2">
                <CardTitle>导入缓存</CardTitle>
                <InfoTip content="清空题面、题单和题目列表缓存，不会影响已保存的项目、材料和卡片。" />
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm leading-6 text-muted-foreground">
                如果在线题面显示过期、题单内容没有刷新，或者想强制重新拉取远端数据，可以在这里清空缓存。
              </p>
              <Button type="button" variant="outline" onClick={onClearImportCaches}>
                清空题面 / 题单缓存
              </Button>
            </CardContent>
          </Card>
        </div>
      </section>
    </section>
  );
}

function SettingsSummaryPill({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-[20px] border border-white/60 bg-white/80 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur">
      <span className="text-[11px] font-semibold tracking-[0.16em] text-sky-700 uppercase">
        {label}
      </span>
      <strong className="mt-2 block text-sm font-semibold tracking-tight text-slate-900">
        {value}
      </strong>
    </div>
  );
}

function SettingsSection({
  title,
  description,
  children,
  helpContent,
}: {
  title: string;
  description: string;
  children: ReactNode;
  helpContent?: ReactNode;
}) {
  return (
    <section className="rounded-[26px] border border-border/70 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(248,250,252,0.94))] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <h4 className="text-sm font-semibold tracking-[0.08em] text-slate-900 uppercase">
            {title}
          </h4>
          <InfoTip content={helpContent ?? description} />
        </div>
        <p className="text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      <div className="mt-5 grid gap-4">{children}</div>
    </section>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-2.5">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-slate-900">{label}</span>
        {hint ? <InfoTip content={hint} /> : null}
      </div>
      {children}
    </label>
  );
}

function MetricTile({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "better" | "worse";
}) {
  return (
    <div
      className={
        tone === "better"
          ? "rounded-[18px] border border-emerald-200 bg-emerald-50/80 p-3"
          : tone === "worse"
            ? "rounded-[18px] border border-amber-200 bg-amber-50/80 p-3"
            : "rounded-[18px] border border-border/60 bg-muted/20 p-3"
      }
    >
      <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </span>
      <strong className="mt-2 block text-xl font-semibold text-slate-950">{value}</strong>
    </div>
  );
}

function metricTone(delta: number | null): "neutral" | "better" | "worse" {
  if (delta === null || Math.abs(delta) < 0.0005) {
    return "neutral";
  }
  return delta < 0 ? "better" : "worse";
}

function BooleanSelect({
  value,
  trueLabel,
  falseLabel,
  onChange,
}: {
  value: boolean;
  trueLabel: string;
  falseLabel: string;
  onChange: (nextValue: boolean) => void;
}) {
  return (
    <EnumSelect
      value={value ? "true" : "false"}
      options={[
        { value: "true", label: trueLabel },
        { value: "false", label: falseLabel },
      ]}
      onChange={(nextValue) => onChange(nextValue === "true")}
    />
  );
}

function EnumSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (nextValue: string) => void;
}) {
  return (
    <Select
      value={value}
      onValueChange={(nextValue) => {
        if (nextValue !== null) {
          onChange(nextValue);
        }
      }}
    >
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
