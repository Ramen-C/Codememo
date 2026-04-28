import type { CodeHighlightRange, CodeSelection } from "../components/CodeEditor";
import type { ClozeGap, CreateMemoryUnitInput } from "../types";

type UnitDraftInput = Omit<CreateMemoryUnitInput, "projectId">;

export function buildPlaceholderHighlights(content: string): CodeHighlightRange[] {
  const matches = content.matchAll(/__GAP_\d+__/g);
  return [...matches].map((match) => ({
    from: match.index ?? 0,
    to: (match.index ?? 0) + match[0].length,
    className: "cm-cloze-placeholder",
  }));
}

export function createGapFromSelection(
  sourceContent: string,
  sourceStartLine: number,
  selection: CodeSelection,
  index: number,
): ClozeGap {
  const start = offsetToLineColumn(sourceContent, selection.from);
  const end = offsetToLineColumn(sourceContent, selection.to);
  return {
    index,
    placeholder: `__GAP_${index}__`,
    answer: selection.text,
    line: sourceStartLine + start.line - 1,
    startColumn: start.column,
    endColumn: end.column,
    label: inferGapLabel(selection.text),
  };
}

export function insertGapIntoCodeSnippet(
  current: UnitDraftInput,
  selection: CodeSelection,
): UnitDraftInput {
  const tempPlaceholder = `__TMP_GAP_${Date.now()}__`;
  const nextSnippet =
    current.codeSnippet.slice(0, selection.from) +
    tempPlaceholder +
    current.codeSnippet.slice(selection.to);
  const nextGap = {
    ...createGapFromSelection(current.codeSnippet, current.sourceStartLine, selection, current.gaps.length + 1),
    placeholder: tempPlaceholder,
  };

  return finalizeSnippetDraft(current, nextSnippet, [...current.gaps, nextGap]);
}

export function removeGapFromCodeSnippet(
  current: UnitDraftInput,
  gapToRemove: ClozeGap,
): UnitDraftInput {
  const nextSnippet = current.codeSnippet.split(gapToRemove.placeholder).join(gapToRemove.answer);
  const remainingGaps = current.gaps.filter((gap) => gap.placeholder !== gapToRemove.placeholder);

  return finalizeSnippetDraft(current, nextSnippet, remainingGaps);
}

export function syncGapMetadataFromCodeSnippet(
  current: UnitDraftInput,
  codeSnippet: string,
): UnitDraftInput {
  return finalizeSnippetDraft(current, codeSnippet, current.gaps);
}

function computeLineOffsets(content: string) {
  const offsets = [0];
  for (let index = 0; index < content.length; index += 1) {
    if (content[index] === "\n") {
      offsets.push(index + 1);
    }
  }
  return offsets;
}

function offsetToLineColumn(content: string, offset: number) {
  const offsets = computeLineOffsets(content);
  let line = 1;
  for (let index = 0; index < offsets.length; index += 1) {
    const start = offsets[index];
    const next = offsets[index + 1] ?? content.length + 1;
    if (offset >= start && offset < next) {
      line = index + 1;
      break;
    }
  }
  const lineStart = offsets[line - 1] ?? 0;
  return { line, column: offset - lineStart };
}

function finalizeSnippetDraft(
  current: UnitDraftInput,
  codeSnippet: string,
  rawGaps: ClozeGap[],
): UnitDraftInput {
  const ordered = rawGaps
    .map((gap, originalIndex) => ({
      gap,
      originalIndex,
      position: codeSnippet.indexOf(gap.placeholder),
    }))
    .filter((item) => item.position >= 0)
    .sort((left, right) => left.position - right.position || left.originalIndex - right.originalIndex);

  let normalizedSnippet = codeSnippet;
  ordered.forEach((item, index) => {
    normalizedSnippet = normalizedSnippet.split(item.gap.placeholder).join(`__TMP_GAP_${index}__`);
  });

  let finalSnippet = normalizedSnippet;
  const normalizedGaps = ordered.map((item, index) => {
    const placeholder = `__GAP_${index + 1}__`;
    finalSnippet = finalSnippet.split(`__TMP_GAP_${index}__`).join(placeholder);
    return {
      ...item.gap,
      index: index + 1,
      placeholder,
    };
  });

  const finalizedGaps = normalizedGaps.map((gap) => {
    const offset = finalSnippet.indexOf(gap.placeholder);
    const { line, column } = offsetToLineColumn(finalSnippet, Math.max(offset, 0));
    return {
      ...gap,
      line: current.sourceStartLine + line - 1,
      startColumn: column,
      endColumn: column + gap.placeholder.length,
    };
  });

  const lineCount = finalSnippet.split(/\r?\n/).length;

  return {
    ...current,
    codeSnippet: finalSnippet,
    gaps: finalizedGaps,
    answer: finalizedGaps.map((gap) => `[${gap.index}] ${gap.answer}`).join("\n"),
    sourceEndLine: current.sourceStartLine + lineCount - 1,
  };
}

function inferGapLabel(text: string) {
  const normalized = text.trim();
  if (["==", "!=", "<=", ">=", "<", ">", "&&", "||"].some((token) => normalized.includes(token))) {
    return "条件判断";
  }
  if (normalized.includes("return")) {
    return "关键返回";
  }
  if (normalized.includes("(") && normalized.includes(")")) {
    return "关键调用";
  }
  if (normalized.includes("=")) {
    return "状态转移";
  }
  return "关键结构";
}
