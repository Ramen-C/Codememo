import { type FormEvent, type ReactNode, useEffect, useState } from "react";

import { FileCode2, Save, Sparkles, Trash2 } from "lucide-react";

import { CodeEditor } from "@/components/CodeEditor";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InfoTip } from "@/components/ui/info-tip";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { CodeHighlightRange, CodeSelection } from "@/components/CodeEditor";
import type {
  BrowseCard,
  ClozeGap,
  CreateMemoryUnitInput,
  GeneratedClozeUnitDraft,
  Material,
} from "../../types";

interface BrowseDetailCardProps {
  selectedBrowseCard: BrowseCard | null;
  linkedSource: Material | null;
  siblingCards: BrowseCard[];
  analysisDrafts: GeneratedClozeUnitDraft[];
  activeDraftId: string | null;
  analysisBusy: boolean;
  editingUnitId: number | null;
  unitForm: Omit<CreateMemoryUnitInput, "projectId">;
  gapLimit: number;
  tagDraft: string;
  sourceSelection: CodeSelection | null;
  sourceHighlightRanges: CodeHighlightRange[];
  onAnalyzeMaterial: () => void;
  onSelectDraft: (draftId: string) => void;
  onAddGapFromSelection: () => void;
  onSourceSelectionChange: (selection: CodeSelection | null) => void;
  onRemoveGap: (gap: ClozeGap) => void;
  onUnitFormChange: (nextValue: Omit<CreateMemoryUnitInput, "projectId">) => void;
  onTagDraftChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onDeleteEditingUnit: () => void;
  formatProblemSource: (source: string | null) => string;
  formatDueLabel: (value: string, cardState?: BrowseCard["cardState"] | null) => string;
}

export function BrowseDetailCard({
  selectedBrowseCard,
  linkedSource,
  siblingCards,
  analysisDrafts,
  activeDraftId,
  analysisBusy,
  editingUnitId,
  unitForm,
  gapLimit,
  tagDraft,
  sourceSelection,
  sourceHighlightRanges,
  onAnalyzeMaterial,
  onSelectDraft,
  onAddGapFromSelection,
  onSourceSelectionChange,
  onRemoveGap,
  onUnitFormChange,
  onTagDraftChange,
  onSubmit,
  onDeleteEditingUnit,
  formatProblemSource,
  formatDueLabel,
}: BrowseDetailCardProps) {
  const [reanalyzeConfirmOpen, setReanalyzeConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  useEffect(() => {
    setReanalyzeConfirmOpen(false);
    setDeleteConfirmOpen(false);
  }, [selectedBrowseCard?.id, linkedSource?.id]);

  const activeDraft =
    analysisDrafts.find((draft) => draft.draftId === activeDraftId) ?? analysisDrafts[0] ?? null;
  const isPersistedCard = editingUnitId !== null;
  const canAddGap =
    Boolean(sourceSelection?.text.trim()) && unitForm.gaps.length < gapLimit;
  const headerTitle =
    unitForm.title.trim() ||
    selectedBrowseCard?.title ||
    linkedSource?.title ||
    "未命名卡片";
  const cardSource =
    linkedSource?.problemSource ?? selectedBrowseCard?.materialProblemSource ?? null;
  const reanalysisCardCount = siblingCards.length;
  const editorHighlights = sourceSelection?.text.trim()
    ? [
        ...sourceHighlightRanges,
        {
          from: sourceSelection.from,
          to: sourceSelection.to,
          className: "cm-cloze-selection-target",
        },
      ]
    : sourceHighlightRanges;

  function requestAnalyzeMaterial() {
    if (!linkedSource) {
      return;
    }

    if (reanalysisCardCount > 0) {
      setReanalyzeConfirmOpen(true);
      return;
    }

    onAnalyzeMaterial();
  }

  function confirmAnalyzeMaterial() {
    setReanalyzeConfirmOpen(false);
    onAnalyzeMaterial();
  }

  function confirmDeleteEditingUnit() {
    setDeleteConfirmOpen(false);
    onDeleteEditingUnit();
  }

  if (!selectedBrowseCard && !linkedSource) {
    return (
      <section className="rounded-[24px] border border-border/70 bg-background/95 px-5 py-6 text-center shadow-sm">
        <h3 className="text-lg font-semibold text-slate-950">先从左侧选一张卡片</h3>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          左侧像文件列表一样负责切换，右侧直接编辑当前卡片的源码、题面和补充信息。
        </p>
      </section>
    );
  }

  return (
    <>
      {linkedSource ? (
        <ConfirmDialog
          open={reanalyzeConfirmOpen}
          title="重新生成卡片"
          description={`确认根据完整源码重新生成卡片「${linkedSource.title}」吗？系统会删除当前关联的 ${reanalysisCardCount} 张旧卡片及其复习记录，然后生成新的待编辑版本。此操作不可撤销。`}
          confirmLabel="删除旧卡片并重新生成"
          confirmBusyLabel="重新分析中…"
          busy={analysisBusy}
          onConfirm={confirmAnalyzeMaterial}
          onOpenChange={setReanalyzeConfirmOpen}
        />
      ) : null}

      {isPersistedCard ? (
        <ConfirmDialog
          open={deleteConfirmOpen}
          title="删除卡片"
          description={
            linkedSource
              ? `确认删除卡片「${selectedBrowseCard?.title ?? headerTitle}」吗？对应的完整源码、原题快照和复习记录都会一起删除。`
              : `确认删除卡片「${selectedBrowseCard?.title ?? headerTitle}」吗？对应的复习记录也会一起删除。`
          }
          confirmLabel="删除卡片"
          confirmBusyLabel="删除中…"
          onConfirm={confirmDeleteEditingUnit}
          onOpenChange={setDeleteConfirmOpen}
        />
      ) : null}

      <form
        className="overflow-hidden rounded-[24px] border border-border/70 bg-background/95 shadow-sm"
        onSubmit={onSubmit}
      >
        <div className="border-b border-border/70 px-5 py-4 sm:px-6">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
            <div className="min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={isPersistedCard ? "secondary" : "outline"} className="rounded-full px-2.5 py-0.5">
                  {isPersistedCard ? "已保存卡片" : "待保存草稿"}
                </Badge>
                {cardSource ? (
                  <Badge variant="outline" className="rounded-full px-2.5 py-0.5">
                    {formatProblemSource(cardSource)}
                  </Badge>
                ) : null}
                {selectedBrowseCard?.dueAt ? (
                  <Badge variant="outline" className="rounded-full px-2.5 py-0.5">
                    {formatDueLabel(selectedBrowseCard.dueAt, selectedBrowseCard.cardState)}
                  </Badge>
                ) : null}
                <Badge variant="outline" className="rounded-full px-2.5 py-0.5">
                  {unitForm.gaps.length} / {gapLimit} 个空位
                </Badge>
              </div>

              <div className="flex items-center gap-2">
                <h3 className="truncate text-[1.15rem] font-semibold tracking-tight text-slate-950 sm:text-[1.25rem]">
                  {headerTitle}
                </h3>
                <InfoTip content="左侧切换，右侧直接改卡片内容，不再额外弹窗。" />
              </div>

              {analysisDrafts.length > 1 ? (
                <div className="flex flex-wrap gap-1.5">
                  {analysisDrafts.map((draft) => {
                    const isActive = draft.draftId === activeDraft?.draftId;
                    return (
                      <Button
                        key={draft.draftId}
                        type="button"
                        variant={isActive ? "default" : "outline"}
                        onClick={() => onSelectDraft(draft.draftId)}
                      >
                        {draft.focusLabel}
                      </Button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2 self-start">
              <Button type="submit" size="sm" className="shrink-0">
                <Save className="size-4" />
                {isPersistedCard ? "保存修改" : "保存卡片"}
              </Button>
              {linkedSource ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  onClick={requestAnalyzeMaterial}
                  disabled={analysisBusy}
                >
                  <Sparkles className="size-4" />
                  {analysisBusy ? "生成中…" : "重新生成"}
                </Button>
              ) : null}
              {isPersistedCard ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                  onClick={() => setDeleteConfirmOpen(true)}
                >
                  <Trash2 className="size-4" />
                  删除卡片
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="grid gap-6 px-5 py-5 sm:px-6">
          <EditorSection
            title="代码"
            description="直接维护进入复习的代码，选中表达式后即可设为空位。"
          >
            <div className="grid gap-4">
              <div className="grid gap-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button type="button" size="sm" onClick={onAddGapFromSelection} disabled={!canAddGap}>
                    设为空位
                  </Button>
                  {sourceSelection?.text.trim() ? (
                    <code className="max-w-full overflow-x-auto rounded-lg border border-amber-300/80 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-950">
                      {sourceSelection.text.trim()}
                    </code>
                  ) : (
                    <span className="text-xs text-muted-foreground sm:text-sm">
                      先在代码里选中一段关键表达式，再设为空位。
                    </span>
                  )}
                  <InfoTip content="直接编辑代码时请保留现有空位占位符；删除占位符就等于删除这一个空位。" />
                </div>
                <CodeEditor
                  value={unitForm.codeSnippet}
                  language={unitForm.language}
                  minHeight="320px"
                  highlights={editorHighlights}
                  onSelectionChange={onSourceSelectionChange}
                  onChange={(codeSnippet) =>
                    onUnitFormChange({
                      ...unitForm,
                      codeSnippet,
                    })
                  }
                />
              </div>

              <div className="grid gap-2.5">
                <div className="flex items-center justify-between gap-3">
                  <strong className="text-sm font-semibold text-slate-950">空位列表</strong>
                  <span className="text-xs text-muted-foreground">
                    当前最多支持 {gapLimit} 个空位
                  </span>
                </div>
                {unitForm.gaps.length > 0 ? (
                  <div className="grid gap-2.5">
                    {unitForm.gaps.map((gap) => (
                      <div
                        key={gap.placeholder}
                        className="grid gap-2.5 rounded-[16px] border border-border/60 bg-background/80 p-3 lg:grid-cols-[minmax(0,auto)_minmax(0,1fr)_auto]"
                      >
                        <div className="space-y-1">
                          <strong className="block text-sm font-semibold text-slate-900">
                            {gap.placeholder}
                          </strong>
                          <span className="text-xs text-muted-foreground">{gap.label}</span>
                        </div>
                        <code className="overflow-x-auto rounded bg-muted px-2.5 py-1.5 text-sm text-slate-700">
                          {gap.answer}
                        </code>
                        <div className="lg:justify-self-end">
                          <Button type="button" size="sm" variant="outline" onClick={() => onRemoveGap(gap)}>
                            删除空位
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-[16px] border border-dashed border-border px-4 py-4 text-sm leading-6 text-muted-foreground">
                    还没有空位。可以直接重新生成，或者在上面的代码区里选中一段关键代码后点“设为空位”。
                  </div>
                )}
              </div>
            </div>
          </EditorSection>

          <div className="grid gap-6 xl:grid-cols-2">
            <EditorSection title="题目详情" description="复习时展示的题面和任务说明。">
              <div className="grid gap-3">
                <Field label="卡片标题">
                  <Input
                    value={unitForm.title}
                    onChange={(event) =>
                      onUnitFormChange({
                        ...unitForm,
                        title: event.target.value,
                      })
                    }
                    placeholder="例如：K 个一组翻转链表"
                  />
                </Field>
                <Field label="题目详情">
                  <Textarea
                    rows={6}
                    value={unitForm.prompt}
                    onChange={(event) =>
                      onUnitFormChange({
                        ...unitForm,
                        prompt: event.target.value,
                      })
                    }
                    placeholder="输入你希望在浏览和复习里看到的题目描述"
                  />
                </Field>
              </div>
            </EditorSection>

            <EditorSection title="补充信息" description="解析和标签跟着卡片一起维护。">
              <div className="grid gap-3">
                <Field label="解析说明">
                  <Textarea
                    rows={5}
                    value={unitForm.explanation}
                    onChange={(event) =>
                      onUnitFormChange({
                        ...unitForm,
                        explanation: event.target.value,
                      })
                    }
                    placeholder="解释这张卡片背后的关键思路"
                  />
                </Field>
                <Field label="标签（英文逗号分隔）">
                  <Input
                    value={tagDraft}
                    onChange={(event) => onTagDraftChange(event.target.value)}
                    placeholder="链表, 分组翻转, 指针"
                  />
                </Field>
              </div>
            </EditorSection>
          </div>
        </div>
      </form>
    </>
  );
}

function EditorSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-3 border-b border-border/70 pb-6 last:border-b-0 last:pb-0">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <FileCode2 className="size-3.5 text-slate-400" />
          <h4 className="text-[15px] font-semibold tracking-tight text-slate-950">{title}</h4>
        </div>
        {description ? <p className="text-sm leading-5 text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[13px] font-medium text-slate-900">{label}</span>
      {children}
    </label>
  );
}
