import { ChevronLeft, ChevronRight, CircleHelp, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { InfoTip } from "@/components/ui/info-tip";

interface WorkspaceToolbarProps {
  canGoBack: boolean;
  canGoForward: boolean;
  title: string;
  description?: string;
  contextLabel: string | null;
  refreshing: boolean;
  helpLabel?: string;
  onGoBack: () => void;
  onGoForward: () => void;
  onRefresh: () => void;
  onHelp?: () => void;
}

export function WorkspaceToolbar({
  canGoBack,
  canGoForward,
  title,
  description,
  contextLabel,
  refreshing,
  helpLabel,
  onGoBack,
  onGoForward,
  onRefresh,
  onHelp,
}: WorkspaceToolbarProps) {
  return (
    <header className="flex flex-col gap-4 border-b border-border/70 pb-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 items-start gap-4">
        <div className="flex items-center gap-1 rounded-full border border-border/60 bg-white/75 p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={onGoBack}
            disabled={!canGoBack}
            aria-label="后退"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={onGoForward}
            disabled={!canGoForward}
            aria-label="前进"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex min-w-0 items-center gap-2">
            <strong className="block truncate text-lg font-semibold tracking-tight text-slate-950">
              {title}
            </strong>
            {description ? <InfoTip content={description} /> : null}
          </div>
          {contextLabel ? (
            <div className="text-sm text-muted-foreground">{contextLabel}</div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {onHelp ? (
          <Button type="button" variant="outline" onClick={onHelp}>
            <CircleHelp className="size-4" />
            {helpLabel ?? "帮助"}
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={onRefresh} disabled={refreshing}>
          <RefreshCw className={refreshing ? "size-4 animate-spin" : "size-4"} />
          {refreshing ? "刷新中..." : "刷新"}
        </Button>
      </div>
    </header>
  );
}
