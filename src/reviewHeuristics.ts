import type { ReviewRating } from "./types";

export interface ReviewSuggestionInput {
  isCorrect: boolean;
  matchedCount: number;
  totalCount: number;
  hintCount: number;
  editCount: number;
  answerRevealed: boolean;
  elapsedSeconds: number;
}

export interface ReviewSuggestion {
  rating: ReviewRating;
  reasons: string[];
}

export function suggestReviewRating(input: ReviewSuggestionInput): ReviewSuggestion {
  const { matchRatio, nearlyRemembered, partiallyRemembered } = summarizeRecall(input);

  if (!input.isCorrect) {
    if (!partiallyRemembered) {
      return {
        rating: "again",
        reasons: ["当前只回忆出少量关键空位，系统建议尽快重新学习这张卡。"],
      };
    }
  }

  let score = input.isCorrect ? 3 : nearlyRemembered ? 3 : 2;
  const reasons: string[] = [];

  if (!input.isCorrect) {
    reasons.push(
      nearlyRemembered
        ? "虽然没有完全匹配，但大部分空位已经回忆出来，系统仍会倾向建议 Good。"
        : `虽然没有完全匹配，但你已经回忆出 ${Math.round(matchRatio * 100)}% 的关键空位，系统更倾向建议 Hard。`,
    );
  } else if (
    input.hintCount === 0 &&
    input.editCount <= 1 &&
    input.elapsedSeconds <= 60
  ) {
    score = 4;
  }

  if (input.answerRevealed) {
    reasons.push("你查看了答案用于核对，但系统不会仅因为这一步就直接下调建议评分。");
  }

  if (input.hintCount > 0) {
    score = Math.min(score, input.isCorrect ? 3 : 2);
    reasons.push("你参考了提示，系统会收紧到 Good 或 Hard。");
  }

  if (input.elapsedSeconds >= 300) {
    score = Math.min(score, 2);
    reasons.push("本次作答耗时很长，系统会更保守地建议评分。");
  } else if (input.elapsedSeconds >= 180) {
    score = Math.min(score, input.isCorrect ? 3 : 2);
    reasons.push(
      input.isCorrect
        ? "本次作答耗时偏长，系统通常不会建议 Easy。"
        : "虽然接近答对，但这次回忆成本偏高，系统更倾向于 Hard。",
    );
  }

  if (input.editCount >= 10) {
    score = Math.min(score, 2);
    reasons.push("修改次数很多，说明回忆过程比较吃力。");
  } else if (input.editCount >= 5) {
    score = Math.min(score, input.isCorrect ? 3 : 2);
    reasons.push(
      input.isCorrect
        ? "修改次数偏多，系统会倾向于 Good 或 Hard。"
        : "虽然接近答对，但修改次数偏多，系统更倾向于 Hard。",
    );
  }

  if (reasons.length === 0) {
    if (score === 4) {
      reasons.push("这次回忆流畅、快速，且没有依赖提示。");
    } else if (!input.isCorrect) {
      reasons.push("虽然有个别空位没完全匹配，但整体已经基本想起来了。");
    } else {
      reasons.push("你答对了，而且回忆成本处于正常范围内。");
    }
  }

  return {
    rating: reviewRatingFromScore(score),
    reasons,
  };
}

function reviewRatingFromScore(score: number): ReviewRating {
  switch (score) {
    case 1:
      return "again";
    case 2:
      return "hard";
    case 3:
      return "good";
    case 4:
      return "easy";
    default:
      return "again";
  }
}

function summarizeRecall(input: ReviewSuggestionInput) {
  const totalCount = Math.max(0, input.totalCount);
  const matchedCount = Math.max(
    0,
    Math.min(input.matchedCount, totalCount > 0 ? totalCount : input.matchedCount),
  );
  const matchRatio = totalCount > 0 ? matchedCount / totalCount : input.isCorrect ? 1 : 0;

  return {
    matchRatio,
    nearlyRemembered: totalCount > 0 && matchRatio >= 2 / 3,
    partiallyRemembered: totalCount > 0 && matchRatio >= 1 / 2,
  };
}
