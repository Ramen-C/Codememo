import { type CSSProperties, type MouseEvent as ReactMouseEvent, useEffect, useState } from "react";

type SidebarLayout = {
  collapsed: boolean;
  width: number;
};

const SIDEBAR_LAYOUT_STORAGE_KEY = "codememo.sidebar-layout";
const LEGACY_SIDEBAR_LAYOUT_STORAGE_KEY = "memory-note.sidebar-layout";
const DEFAULT_SIDEBAR_WIDTH = 272;
const MIN_SIDEBAR_WIDTH = 216;
const MAX_SIDEBAR_WIDTH = 360;
const COLLAPSED_SIDEBAR_WIDTH = 88;

export function clampSidebarWidth(value: number) {
  return Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, value));
}

export function readStoredSidebarLayout(): SidebarLayout {
  if (typeof window === "undefined") {
    return {
      collapsed: false,
      width: DEFAULT_SIDEBAR_WIDTH,
    };
  }

  try {
    const raw =
      window.localStorage.getItem(SIDEBAR_LAYOUT_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_SIDEBAR_LAYOUT_STORAGE_KEY);
    if (!raw) {
      return {
        collapsed: false,
        width: DEFAULT_SIDEBAR_WIDTH,
      };
    }

    const parsed = JSON.parse(raw) as {
      collapsed?: boolean;
      width?: number;
    };

    return {
      collapsed: parsed.collapsed ?? false,
      width: clampSidebarWidth(parsed.width ?? DEFAULT_SIDEBAR_WIDTH),
    };
  } catch {
    return {
      collapsed: false,
      width: DEFAULT_SIDEBAR_WIDTH,
    };
  }
}

export function useSidebarLayout() {
  const [sidebarLayout, setSidebarLayout] = useState<SidebarLayout>(readStoredSidebarLayout);

  useEffect(() => {
    window.localStorage.setItem(
      SIDEBAR_LAYOUT_STORAGE_KEY,
      JSON.stringify(sidebarLayout),
    );
  }, [sidebarLayout]);

  const sidebarCollapsed = sidebarLayout.collapsed;
  const sidebarWidth = sidebarLayout.width;
  const shellStyle = {
    "--workspace-sidebar-width": `${
      sidebarCollapsed ? COLLAPSED_SIDEBAR_WIDTH : sidebarWidth
    }px`,
  } as CSSProperties;

  function toggleSidebarCollapse() {
    setSidebarLayout((current) => ({
      ...current,
      collapsed: !current.collapsed,
    }));
  }

  function resetSidebarWidth() {
    setSidebarLayout((current) => ({
      ...current,
      collapsed: false,
      width: DEFAULT_SIDEBAR_WIDTH,
    }));
  }

  function startSidebarResize(event: ReactMouseEvent<HTMLElement>) {
    event.preventDefault();
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const handlePointerMove = (moveEvent: MouseEvent) => {
      setSidebarLayout((current) => ({
        ...current,
        collapsed: false,
        width: clampSidebarWidth(moveEvent.clientX),
      }));
    };

    const handlePointerUp = () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseup", handlePointerUp);
    };

    window.addEventListener("mousemove", handlePointerMove);
    window.addEventListener("mouseup", handlePointerUp);
  }

  return {
    shellStyle,
    sidebarCollapsed,
    toggleSidebarCollapse,
    resetSidebarWidth,
    startSidebarResize,
  };
}
