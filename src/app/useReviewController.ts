import { useEffect, useState } from "react";

import { getReviewQueue, submitReview } from "@/api";
import { ratingLabels } from "@/app/constants";
import { suggestReviewRating } from "@/reviewHeuristics";
import type { ReviewView } from "@/router/routeState";
import type { AppSettings, ReviewQueue, ReviewRating, UpdateSettingsInput } from "@/types";
import { buildPlaceholderHighlights } from "@/utils/cloze";
import {
  buildReviewGapHighlights,
  buildSolvedCodeSnippet,
  evaluateReviewDraft,
} from "@/utils/review";
import { asErrorMessage } from "@/utils/errors";

interface ReviewControllerOptions {
  reviewView: ReviewView;
  settings: AppSettings | null;
  settingsForm: UpdateSettingsInput;
  reviewedToday: number;
  selectedProjectId: number | null;
  refreshing: boolean;
  setRefreshing: (value: boolean) => void;
  refreshOverview: () => Promise<void>;
  loadProjectWorkspace: (projectId: number) => Promise<void>;
  openReviewView: (nextReviewView: ReviewView, options?: { replace?: boolean }) => void;
  setErrorMessage: (value: string | null) => void;
  setNotice: (value: string | null) => void;
}

export function useReviewController({
  reviewView,
  settings,
  settingsForm,
  reviewedToday,
  selectedProjectId,
  refreshing,
  setRefreshing,
  refreshOverview,
  loadProjectWorkspace,
  openReviewView,
  setErrorMessage,
  setNotice,
}: ReviewControllerOptions) {
  const [reviewQueue, setReviewQueue] = useState<ReviewQueue>({
    items: [],
    totalDue: 0,
    newDueCount: 0,
    reviewDueCount: 0,
  });
  const [reviewDraftCode, setReviewDraftCode] = useState("");
  const [answerVisible, setAnswerVisible] = useState(false);
  const [editCount, setEditCount] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [sessionPlannedCount, setSessionPlannedCount] = useState(0);
  const [sessionCompletedCount, setSessionCompletedCount] = useState(0);

  const currentReviewItem = reviewView === "session" ? reviewQueue.items[0] ?? null : null;
  const currentReviewEvaluation = currentReviewItem
    ? evaluateReviewDraft(currentReviewItem, reviewDraftCode)
    : null;
  const currentReviewSuggestion = suggestReviewRating({
    isCorrect: currentReviewEvaluation?.isCorrect ?? false,
    matchedCount: currentReviewEvaluation?.matchedCount ?? 0,
    totalCount: currentReviewEvaluation?.totalCount ?? 0,
    hintCount: 0,
    editCount,
    answerRevealed: answerVisible,
    elapsedSeconds,
  });
  const reviewDraftHighlights = currentReviewEvaluation
    ? buildReviewGapHighlights(currentReviewEvaluation)
    : buildPlaceholderHighlights(reviewDraftCode);

  useEffect(() => {
    if (reviewView !== "session" || !currentReviewItem) {
      setReviewDraftCode("");
      setAnswerVisible(false);
      setEditCount(0);
      setStartedAt(null);
      setElapsedSeconds(0);
      return;
    }

    setReviewDraftCode(currentReviewItem?.codeSnippet ?? "");
    setAnswerVisible(false);
    setEditCount(0);
    setStartedAt(Date.now());
    setElapsedSeconds(0);
  }, [reviewView, currentReviewItem?.id]);

  useEffect(() => {
    if (reviewView !== "session" || !currentReviewItem || startedAt === null) {
      return;
    }

    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [reviewView, currentReviewItem, startedAt]);

  async function handleReview(rating: ReviewRating) {
    if (!currentReviewItem) {
      return;
    }

    setErrorMessage(null);
    setNotice(null);
    try {
      const outcome = await submitReview({
        unitId: currentReviewItem.id,
        selfRating: rating,
        isCorrect: currentReviewEvaluation?.isCorrect ?? false,
        matchedCount: currentReviewEvaluation?.matchedCount ?? 0,
        totalCount: currentReviewEvaluation?.totalCount ?? 0,
        hintCount: 0,
        editCount,
        answerRevealed: answerVisible,
        elapsedSeconds,
      });
      setSessionCompletedCount((current) => current + 1);
      if (outcome.remainingDueCount === 0) {
        setReviewQueue({
          items: [],
          totalDue: 0,
          newDueCount: 0,
          reviewDueCount: 0,
        });
        openReviewView("finished", { replace: true });
        window.setTimeout(() => {
          void refreshOverview();
          if (selectedProjectId !== null) {
            void loadProjectWorkspace(selectedProjectId);
          }
        }, 0);
        return;
      }

      const nextQueue = await getReviewQueue(50);
      setReviewQueue(nextQueue);
      window.setTimeout(() => {
        void refreshOverview();
        if (selectedProjectId !== null) {
          void loadProjectWorkspace(selectedProjectId);
        }
      }, 0);
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    }
  }

  async function startReviewSession() {
    setErrorMessage(null);
    setRefreshing(true);
    try {
      const queue = await getReviewQueue(50);
      setReviewQueue(queue);
      setSessionPlannedCount(queue.totalDue);
      setSessionCompletedCount(0);
      openReviewView(queue.totalDue > 0 ? "session" : "finished");
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setRefreshing(false);
    }
  }

  function handleReviewDraftChange(nextValue: string) {
    setReviewDraftCode(nextValue);
    setEditCount((current) => current + 1);
  }

  function leaveReviewSession() {
    setStartedAt(null);
    setElapsedSeconds(0);
    setReviewDraftCode("");
    setAnswerVisible(false);
    setEditCount(0);
    openReviewView("home");
  }

  return {
    reviewQueue,
    setReviewQueue,
    reviewPageProps: {
      reviewView,
      currentReviewItem,
      sessionCompletedCount,
      sessionPlannedCount,
      reviewQueue,
      currentReviewMaterialTitle: currentReviewItem?.materialTitle ?? null,
      currentReviewProblemDescription:
        currentReviewItem?.materialProblemDescription ?? currentReviewItem?.prompt ?? null,
      reviewedToday,
      settings,
      settingsForm,
      refreshing,
      onStartReviewSession: () => void startReviewSession(),
      onLeaveReviewSession: leaveReviewSession,
      ratingLabels,
      elapsedSeconds,
      answerVisible,
      onToggleAnswer: () => setAnswerVisible((current) => !current),
      reviewDraftCode,
      onReviewDraftChange: handleReviewDraftChange,
      reviewDraftHighlights,
      solvedCodeSnippet: currentReviewItem ? buildSolvedCodeSnippet(currentReviewItem) : "",
      currentReviewSuggestion,
      currentReviewEvaluation,
      editCount,
      onRate: (rating: ReviewRating) => void handleReview(rating),
    },
  };
}
