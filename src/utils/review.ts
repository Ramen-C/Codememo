import type { CodeHighlightRange } from "../components/CodeEditor";
import type { ClozeGap, MemoryUnit } from "../types";

export interface ReviewGapResult {
  placeholder: string;
  expected: string;
  actual: string;
  matches: boolean;
  from: number | null;
  to: number | null;
}

export interface ReviewDraftEvaluation {
  isCorrect: boolean;
  matchedCount: number;
  totalCount: number;
  gapResults: ReviewGapResult[];
}

export function buildSolvedCodeSnippet(unit: MemoryUnit) {
  return [...unit.gaps]
    .sort((left, right) => right.index - left.index)
    .reduce((code, gap) => code.split(gap.placeholder).join(gap.answer), unit.codeSnippet);
}

export function evaluateReviewDraft(unit: MemoryUnit, draftCode: string): ReviewDraftEvaluation {
  if (unit.gaps.length === 0) {
    return {
      isCorrect: false,
      matchedCount: 0,
      totalCount: 0,
      gapResults: [],
    };
  }

  const extractedAnswers = extractDraftGapAnswers(unit.codeSnippet, unit.gaps, draftCode);
  const gapResults = unit.gaps.map((gap) => {
    const extracted = extractedAnswers.get(gap.placeholder);
    const actual = extracted?.text ?? "";
    return {
      placeholder: gap.placeholder,
      expected: gap.answer,
      actual,
      matches: normalizeGapAnswer(actual) === normalizeGapAnswer(gap.answer),
      from: extracted?.from ?? null,
      to: extracted?.to ?? null,
    };
  });
  const matchedCount = gapResults.filter((gap) => gap.matches).length;

  return {
    isCorrect: matchedCount === unit.gaps.length,
    matchedCount,
    totalCount: unit.gaps.length,
    gapResults,
  };
}

export function buildReviewGapHighlights(
  evaluation: ReviewDraftEvaluation,
): CodeHighlightRange[] {
  return evaluation.gapResults
    .filter((gap) => gap.from !== null && gap.to !== null && gap.from !== gap.to)
    .map((gap) => ({
      from: gap.from ?? 0,
      to: gap.to ?? 0,
      className: gap.matches ? "cm-cloze-correct" : "cm-cloze-mismatch",
    }));
}

function extractDraftGapAnswers(template: string, gaps: ClozeGap[], draftCode: string) {
  const orderedGaps = [...gaps].sort((left, right) => left.index - right.index);
  const answers = new Map<
    string,
    {
      text: string;
      from: number;
      to: number;
    }
  >();
  let cursor = 0;

  const firstPlaceholderIndex = template.indexOf(orderedGaps[0]?.placeholder ?? "");
  if (firstPlaceholderIndex < 0) {
    return answers;
  }

  const prefix = template.slice(0, firstPlaceholderIndex);
  if (!draftCode.startsWith(prefix)) {
    return answers;
  }
  cursor = prefix.length;

  for (let index = 0; index < orderedGaps.length; index += 1) {
    const gap = orderedGaps[index];
    const placeholderIndex = template.indexOf(gap.placeholder);
    const placeholderEnd = placeholderIndex + gap.placeholder.length;
    const nextPlaceholder = orderedGaps[index + 1]?.placeholder ?? null;
    const nextBoundary = nextPlaceholder ? template.indexOf(nextPlaceholder) : template.length;
    const suffix = template.slice(placeholderEnd, nextBoundary);

    if (!suffix) {
      answers.set(gap.placeholder, {
        text: draftCode.slice(cursor),
        from: cursor,
        to: draftCode.length,
      });
      cursor = draftCode.length;
      continue;
    }

    const nextSuffixIndex = draftCode.indexOf(suffix, cursor);
    if (nextSuffixIndex < 0) {
      answers.set(gap.placeholder, {
        text: "",
        from: cursor,
        to: cursor,
      });
      continue;
    }
    answers.set(gap.placeholder, {
      text: draftCode.slice(cursor, nextSuffixIndex),
      from: cursor,
      to: nextSuffixIndex,
    });
    cursor = nextSuffixIndex + suffix.length;
  }

  return answers;
}

function normalizeGapAnswer(value: string) {
  return value.replace(/\s+/g, "").trim();
}
