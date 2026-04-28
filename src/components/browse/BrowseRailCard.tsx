import {
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { ArrowDown, ArrowUp, Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { BrowseCard, CardState } from "../../types";

type BrowseSortKey = "title" | "source" | "due";
type BrowseSortDirection = "asc" | "desc";
type ResizeBoundary = "title-source" | "source-due";

const TITLE_MIN_WIDTH = 148;
const SOURCE_MIN_WIDTH = 54;
const DUE_MIN_WIDTH = 76;

interface BrowseRailCardProps {
  browseRows: BrowseCard[];
  contentSearch: string;
  selectedBrowseCardId: number | null;
  onContentSearchChange: (value: string) => void;
  onSelectCard: (card: BrowseCard) => void;
  formatProblemSource: (source: string | null) => string;
  formatDueLabel: (value: string, cardState?: CardState | null) => string;
  formatDateTime: (value: string | null) => string;
}

export function BrowseRailCard({
  browseRows,
  contentSearch,
  selectedBrowseCardId,
  onContentSearchChange,
  onSelectCard,
  formatProblemSource,
  formatDueLabel,
  formatDateTime,
}: BrowseRailCardProps) {
  const [sortKey, setSortKey] = useState<BrowseSortKey>("due");
  const [sortDirection, setSortDirection] = useState<BrowseSortDirection>("asc");
  const [columnWidths, setColumnWidths] = useState<{
    title: number;
    source: number;
    due: number;
  } | null>(null);
  const [activeBoundary, setActiveBoundary] = useState<ResizeBoundary | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    boundary: ResizeBoundary;
    startX: number;
    widths: {
      title: number;
      source: number;
      due: number;
    };
  } | null>(null);

  const sortedRows = useMemo(() => {
    const rows = [...browseRows];
    const directionFactor = sortDirection === "asc" ? 1 : -1;

    rows.sort((left, right) => {
      if (sortKey === "due") {
        const leftDue = left.dueAt ?? "9999-12-31T23:59:59Z";
        const rightDue = right.dueAt ?? "9999-12-31T23:59:59Z";
        return leftDue.localeCompare(rightDue) * directionFactor;
      }

      if (sortKey === "source") {
        return (
          formatProblemSource(left.materialProblemSource).localeCompare(
            formatProblemSource(right.materialProblemSource),
            "zh-Hans-CN",
            { numeric: true, sensitivity: "base" },
          ) * directionFactor
        );
      }

      return (
        (left.materialTitle ?? left.title).localeCompare(
          right.materialTitle ?? right.title,
          "zh-Hans-CN",
          { numeric: true, sensitivity: "base" },
        ) * directionFactor
      );
    });

    return rows;
  }, [browseRows, formatProblemSource, sortDirection, sortKey]);

  useEffect(() => {
    const element = railRef.current;
    if (!element) {
      return;
    }

    const host = element.parentElement;

    const updateWidths = (containerWidth: number) => {
      const availableWidth = Math.max(
        TITLE_MIN_WIDTH + SOURCE_MIN_WIDTH + DUE_MIN_WIDTH,
        Math.floor(containerWidth - 32),
      );

      setColumnWidths((current) => {
        if (!current) {
          return normalizeColumnWidths(availableWidth, {
            title: availableWidth - 76 - 88,
            source: 76,
            due: 88,
          });
        }

        return normalizeColumnWidths(availableWidth, current);
      });
    };

    updateWidths(host?.clientWidth ?? element.clientWidth);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }
      updateWidths(entry.contentRect.width);
    });
    observer.observe(host ?? element);

    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!activeBoundary) {
      return;
    }

    const handlePointerMove = (event: MouseEvent) => {
      const dragState = dragStateRef.current;
      if (!dragState) {
        return;
      }

      const delta = event.clientX - dragState.startX;
      setColumnWidths((current) => {
        const base = current ?? dragState.widths;
        const total = base.title + base.source + base.due;

        if (dragState.boundary === "title-source") {
          const title = clamp(
            dragState.widths.title + delta,
            TITLE_MIN_WIDTH,
            total - SOURCE_MIN_WIDTH - dragState.widths.due,
          );

          return {
            title,
            source: total - dragState.widths.due - title,
            due: dragState.widths.due,
          };
        }

        const source = clamp(
          dragState.widths.source + delta,
          SOURCE_MIN_WIDTH,
          total - dragState.widths.title - DUE_MIN_WIDTH,
        );

        return {
          title: dragState.widths.title,
          source,
          due: total - dragState.widths.title - source,
        };
      });
    };

    const handlePointerUp = () => {
      dragStateRef.current = null;
      setActiveBoundary(null);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseup", handlePointerUp);
    };

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", handlePointerMove);
    window.addEventListener("mouseup", handlePointerUp);

    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseup", handlePointerUp);
    };
  }, [activeBoundary]);

  const gridTemplateColumns = columnWidths
    ? `${columnWidths.title}px ${columnWidths.source}px ${columnWidths.due}px`
    : "minmax(0,1.45fr) 76px 88px";

  function toggleSort(nextKey: BrowseSortKey) {
    if (nextKey === sortKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setSortKey(nextKey);
    setSortDirection(nextKey === "due" ? "asc" : "desc");
  }

  function renderSortIndicator(column: BrowseSortKey) {
    if (sortKey !== column) {
      return <span className="text-slate-300">·</span>;
    }

    return sortDirection === "asc" ? (
      <ArrowUp className="size-3.5" />
    ) : (
      <ArrowDown className="size-3.5" />
    );
  }

  function startResize(boundary: ResizeBoundary) {
    return (event: ReactMouseEvent<HTMLButtonElement>) => {
      if (!columnWidths) {
        return;
      }

      event.preventDefault();
      dragStateRef.current = {
        boundary,
        startX: event.clientX,
        widths: columnWidths,
      };
      setActiveBoundary(boundary);
    };
  }

  return (
    <section className="min-w-0 w-full max-w-full">
      <div
        ref={railRef}
        className="min-w-0 w-full max-w-full overflow-hidden rounded-[14px] border border-border/70 bg-background/98 shadow-sm"
      >
        <div className="flex items-center gap-2 border-b border-border/60 px-2.5 py-2">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={contentSearch}
              onChange={(event) => onContentSearchChange(event.target.value)}
              placeholder="搜索卡片"
              className="h-8 rounded-[9px] border-border/60 bg-background pl-9 text-[12.5px] shadow-none"
            />
          </label>
          <span className="shrink-0 text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
            {browseRows.length} 张
          </span>
        </div>

        <div className="relative border-b border-border/60 bg-slate-50/85 px-2.5 py-1">
          <div
            className="grid gap-2 text-[11px] font-medium tracking-[0.06em] text-slate-500 uppercase"
            style={{ gridTemplateColumns }}
          >
            <HeaderButton label="标题" active={sortKey === "title"} onClick={() => toggleSort("title")}>
              {renderSortIndicator("title")}
            </HeaderButton>
            <HeaderButton label="来源" active={sortKey === "source"} align="center" onClick={() => toggleSort("source")}>
              {renderSortIndicator("source")}
            </HeaderButton>
            <HeaderButton label="到期" active={sortKey === "due"} align="right" onClick={() => toggleSort("due")}>
              {renderSortIndicator("due")}
            </HeaderButton>
          </div>

          {columnWidths ? (
            <>
              <ResizeHandle
                left={columnWidths.title}
                active={activeBoundary === "title-source"}
                onMouseDown={startResize("title-source")}
              />
              <ResizeHandle
                left={columnWidths.title + columnWidths.source}
                active={activeBoundary === "source-due"}
                onMouseDown={startResize("source-due")}
              />
            </>
          ) : null}
        </div>

        <div className="max-h-[calc(100vh-220px)] overflow-auto">
          {sortedRows.length > 0 ? (
            <div>
              {sortedRows.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  className={cn(
                    "relative grid w-full items-center gap-2 border-b border-border/40 px-2.5 py-1.5 text-left transition last:border-b-0",
                    selectedBrowseCardId === card.id
                      ? "bg-sky-50/85 text-slate-950"
                      : "hover:bg-slate-50/80"
                  )}
                  style={{ gridTemplateColumns }}
                  onClick={() => onSelectCard(card)}
                >
                  {selectedBrowseCardId === card.id ? (
                    <span className="absolute top-0 left-0 bottom-0 w-0.5 bg-sky-500" />
                  ) : null}
                  <div className="min-w-0">
                    <div
                      className="truncate text-[12.5px] font-medium leading-5 text-slate-900"
                      title={`${card.materialTitle ?? card.title}${card.projectName ? ` · ${card.projectName}` : ""}`}
                    >
                      {card.materialTitle ?? card.title}
                    </div>
                    {selectedBrowseCardId === card.id && card.projectName ? (
                      <div className="truncate text-[11px] leading-4 text-muted-foreground">
                        {card.projectName}
                      </div>
                    ) : null}
                  </div>

                  <div
                    className="truncate text-center text-[11.5px] text-slate-600"
                    title={formatProblemSource(card.materialProblemSource)}
                  >
                    {formatProblemSource(card.materialProblemSource)}
                  </div>

                  <div className="text-right text-[11.5px] font-medium tabular-nums text-muted-foreground">
                    <span
                      title={
                        card.dueAt
                          ? `${formatDueLabel(card.dueAt, card.cardState ?? undefined)} · ${formatDateTime(card.dueAt)}`
                          : "等待进入调度"
                      }
                    >
                      {formatDueLabel(card.dueAt, card.cardState ?? undefined)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="px-5 py-8 text-center">
              <p className="text-sm leading-6 text-muted-foreground">还没有可浏览的卡片。</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ResizeHandle({
  left,
  active,
  onMouseDown,
}: {
  left: number;
  active: boolean;
  onMouseDown: (event: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      className={cn(
        "absolute top-0 bottom-0 z-10 w-6 -translate-x-1/2 cursor-col-resize",
        active ? "bg-sky-100/55" : "bg-transparent hover:bg-slate-200/55"
      )}
      style={{ left }}
      onMouseDown={onMouseDown}
      aria-label="调整列宽"
      title="拖动调整列宽"
    >
      <span className="mx-auto mt-1.5 block h-[calc(100%-0.75rem)] w-px bg-slate-300" />
    </button>
  );
}

function normalizeColumnWidths(
  total: number,
  widths: { title: number; source: number; due: number },
) {
  let source = clamp(widths.source, SOURCE_MIN_WIDTH, total - TITLE_MIN_WIDTH - DUE_MIN_WIDTH);
  let due = clamp(widths.due, DUE_MIN_WIDTH, total - TITLE_MIN_WIDTH - source);
  let title = total - source - due;

  if (title < TITLE_MIN_WIDTH) {
    let deficit = TITLE_MIN_WIDTH - title;
    const reducibleSource = Math.max(0, source - SOURCE_MIN_WIDTH);
    const sourceReduction = Math.min(deficit, reducibleSource);
    source -= sourceReduction;
    deficit -= sourceReduction;

    if (deficit > 0) {
      const reducibleDue = Math.max(0, due - DUE_MIN_WIDTH);
      const dueReduction = Math.min(deficit, reducibleDue);
      due -= dueReduction;
    }

    title = total - source - due;
  }

  return { title, source, due };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function HeaderButton({
  label,
  active,
  align = "left",
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  align?: "left" | "center" | "right";
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={cn(
        "flex items-center gap-1.5 transition hover:text-slate-700",
        align === "center" ? "justify-center" : null,
        align === "right" ? "justify-end" : null,
        active ? "text-slate-700" : null,
      )}
      onClick={onClick}
    >
      <span>{label}</span>
      {children}
    </button>
  );
}
