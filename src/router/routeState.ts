export type Tab = "overview" | "studio" | "browse" | "review" | "settings";
export type ReviewView = "home" | "session" | "finished";
export type StudioEntry = "quick" | "custom";

export type RouteState = {
  tab: Tab | null;
};

export type AppRouteSnapshot = {
  route: RouteState;
  reviewView: ReviewView;
  browseCardId: number | null;
};

export const defaultRoute: RouteState = { tab: null };

function normalizePathname(pathname: string) {
  if (!pathname) {
    return "/workspace";
  }

  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }

  return pathname;
}

export function parseAppPath(pathname: string): AppRouteSnapshot {
  const normalizedPathname = normalizePathname(pathname);

  if (normalizedPathname === "/workspace") {
    return {
      route: defaultRoute,
      reviewView: "home",
      browseCardId: null,
    };
  }

  if (
    normalizedPathname === "/workspace/import" ||
    normalizedPathname === "/workspace/studio" ||
    normalizedPathname === "/workspace/studio/quick" ||
    normalizedPathname === "/workspace/studio/custom"
  ) {
    return {
      route: { tab: "studio" },
      reviewView: "home",
      browseCardId: null,
    };
  }

  if (normalizedPathname === "/workspace/browse") {
    return {
      route: { tab: "browse" },
      reviewView: "home",
      browseCardId: null,
    };
  }

  const browseDetailMatch = normalizedPathname.match(/^\/workspace\/browse\/(\d+)$/);
  if (browseDetailMatch) {
    return {
      route: { tab: "browse" },
      reviewView: "home",
      browseCardId: Number(browseDetailMatch[1]),
    };
  }

  if (normalizedPathname === "/workspace/review/home") {
    return {
      route: { tab: "review" },
      reviewView: "home",
      browseCardId: null,
    };
  }

  if (normalizedPathname === "/workspace/review/session") {
    return {
      route: { tab: "review" },
      reviewView: "session",
      browseCardId: null,
    };
  }

  if (normalizedPathname === "/workspace/review/finished") {
    return {
      route: { tab: "review" },
      reviewView: "finished",
      browseCardId: null,
    };
  }

  if (normalizedPathname === "/workspace/overview") {
    return {
      route: { tab: "overview" },
      reviewView: "home",
      browseCardId: null,
    };
  }

  if (normalizedPathname === "/workspace/settings") {
    return {
      route: { tab: "settings" },
      reviewView: "home",
      browseCardId: null,
    };
  }

  return {
    route: defaultRoute,
    reviewView: "home",
    browseCardId: null,
  };
}

export function buildAppPath(
  route: RouteState,
  options?: {
    reviewView?: ReviewView;
    browseCardId?: number | null;
  },
) {
  if (route.tab === null) {
    return "/workspace";
  }

  if (route.tab === "studio") {
    return "/workspace/import";
  }

  if (route.tab === "browse") {
    return options?.browseCardId ? `/workspace/browse/${options.browseCardId}` : "/workspace/browse";
  }

  if (route.tab === "review") {
    return `/workspace/review/${options?.reviewView ?? "home"}`;
  }

  if (route.tab === "overview") {
    return "/workspace/overview";
  }

  return "/workspace/settings";
}
