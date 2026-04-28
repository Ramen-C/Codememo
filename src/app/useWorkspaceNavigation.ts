import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import {
  buildAppPath,
  parseAppPath,
  type ReviewView,
  type RouteState,
  type Tab,
} from "@/router/routeState";

interface UseWorkspaceNavigationOptions {
  selectedBrowseCardId: number | null;
}

export function useWorkspaceNavigation({
  selectedBrowseCardId,
}: UseWorkspaceNavigationOptions) {
  const location = useLocation();
  const navigate = useNavigate();
  const routeSnapshot = parseAppPath(location.pathname);
  const [routeHistory, setRouteHistory] = useState<string[]>(() => [location.pathname]);
  const [routeIndex, setRouteIndex] = useState(0);
  const canGoBack = routeIndex > 0;
  const canGoForward = routeIndex < routeHistory.length - 1;

  useEffect(() => {
    const currentPath = routeHistory[routeIndex];
    if (currentPath === location.pathname) {
      return;
    }

    const existingIndex = routeHistory.lastIndexOf(location.pathname);
    if (existingIndex >= 0) {
      setRouteIndex(existingIndex);
      return;
    }

    const nextHistory = [...routeHistory.slice(0, routeIndex + 1), location.pathname];
    setRouteHistory(nextHistory);
    setRouteIndex(nextHistory.length - 1);
  }, [location.pathname, routeHistory, routeIndex]);

  function pushPath(nextPath: string) {
    if (nextPath === location.pathname) {
      return;
    }

    const nextHistory = [...routeHistory.slice(0, routeIndex + 1), nextPath];
    setRouteHistory(nextHistory);
    setRouteIndex(nextHistory.length - 1);
    navigate(nextPath);
  }

  function replaceCurrentPath(nextPath: string) {
    if (nextPath === location.pathname) {
      return;
    }

    setRouteHistory((current) => {
      if (current.length === 0) {
        return [nextPath];
      }

      const nextHistory = [...current];
      nextHistory[Math.min(routeIndex, nextHistory.length - 1)] = nextPath;
      return nextHistory;
    });
    navigate(nextPath, { replace: true });
  }

  function navigateTo(
    nextRoute: RouteState,
    options?: {
      replace?: boolean;
      reviewView?: ReviewView;
      browseCardId?: number | null;
    },
  ) {
    const nextPath = buildAppPath(nextRoute, {
      reviewView: options?.reviewView,
      browseCardId:
        options?.browseCardId ?? (nextRoute.tab === "browse" ? selectedBrowseCardId : null),
    });

    if (options?.replace) {
      replaceCurrentPath(nextPath);
      return;
    }

    pushPath(nextPath);
  }

  function openReviewView(nextReviewView: ReviewView, options?: { replace?: boolean }) {
    navigateTo(
      {
        tab: "review",
      },
      {
        replace: options?.replace,
        reviewView: nextReviewView,
      },
    );
  }

  function navigateHome() {
    navigateTo({
      tab: null,
    });
  }

  function goBack() {
    if (!canGoBack) {
      return;
    }

    const nextIndex = Math.max(0, routeIndex - 1);
    const nextPath = routeHistory[nextIndex];
    if (!nextPath) {
      return;
    }

    setRouteIndex(nextIndex);
    navigate(nextPath);
  }

  function goForward() {
    if (!canGoForward) {
      return;
    }

    const nextIndex = Math.min(routeHistory.length - 1, routeIndex + 1);
    const nextPath = routeHistory[nextIndex];
    if (!nextPath) {
      return;
    }

    setRouteIndex(nextIndex);
    navigate(nextPath);
  }

  function openWorkspace(tab: Tab) {
    navigateTo(
      {
        tab,
      },
      {
        reviewView: tab === "review" ? "home" : undefined,
      },
    );
  }

  return {
    routeSnapshot,
    activeTab: routeSnapshot.route.tab,
    reviewView: routeSnapshot.reviewView,
    canGoBack,
    canGoForward,
    navigateTo,
    openReviewView,
    navigateHome,
    goBack,
    goForward,
    openWorkspace,
  };
}
