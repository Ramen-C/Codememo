import type { ReactNode } from "react";

import {
  BarChart3,
  BookMarked,
  FolderKanban,
  Import,
  Settings2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type WorkspaceTab = "overview" | "studio" | "browse" | "review" | "settings";

interface WorkspaceSidebarProps {
  activeTab: WorkspaceTab | null;
  collapsed: boolean;
  dueNow: number;
  studyStreak: number;
  onNavigateHome: () => void;
  onOpenStudio: () => void;
  onOpenBrowse: () => void;
  onOpenReview: () => void;
  onOpenOverview: () => void;
  onOpenSettings: () => void;
}

export function WorkspaceSidebar({
  activeTab,
  collapsed,
  dueNow,
  studyStreak,
  onNavigateHome,
  onOpenStudio,
  onOpenBrowse,
  onOpenReview,
  onOpenOverview,
  onOpenSettings,
}: WorkspaceSidebarProps) {
  return (
    <aside
      className={cn(
        "grid min-h-screen grid-rows-[auto_1fr_auto] gap-6 overflow-hidden border-r border-border/70 bg-[linear-gradient(180deg,rgba(248,250,252,0.98),rgba(241,245,249,0.96))] py-6 transition-[padding] duration-200",
        collapsed ? "px-3" : "px-4",
      )}
    >
      <div className={cn("grid gap-3", collapsed ? "justify-items-center" : "")}>
        <button
          type="button"
          className={cn(
            "w-full rounded-[22px] text-left transition hover:bg-white/75",
            collapsed ? "grid size-14 place-items-center p-0" : "px-2 py-2",
          )}
          onClick={onNavigateHome}
          aria-label="返回首页"
          title="首页"
        >
          {collapsed ? (
            <span className="inline-flex size-10 items-center justify-center rounded-[18px] bg-sky-100 text-sm font-semibold tracking-tight text-sky-800">
              CM
            </span>
          ) : (
            <div className="grid gap-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex size-11 items-center justify-center rounded-[18px] bg-sky-100 text-sm font-semibold tracking-tight text-sky-800">
                  CM
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold tracking-[0.18em] text-sky-700 uppercase">
                    Codememo
                  </div>
                  <h1 className="text-lg font-semibold tracking-tight text-slate-950">
                    代码记忆系统
                  </h1>
                </div>
              </div>
            </div>
          )}
        </button>
      </div>

      <nav className="grid content-start gap-1.5" aria-label="侧栏导航">
        <NavButton
          icon={<Import className="size-4" />}
          collapsed={collapsed}
          active={activeTab === "studio"}
          onClick={onOpenStudio}
          label="导入"
        />
        <NavButton
          icon={<FolderKanban className="size-4" />}
          collapsed={collapsed}
          active={activeTab === "browse"}
          onClick={onOpenBrowse}
          label="浏览"
        />
        <NavButton
          icon={<BookMarked className="size-4" />}
          collapsed={collapsed}
          active={activeTab === "review"}
          onClick={onOpenReview}
          label="复习"
        />
        <NavButton
          icon={<BarChart3 className="size-4" />}
          collapsed={collapsed}
          active={activeTab === "overview"}
          onClick={onOpenOverview}
          label="统计"
        />
        <NavButton
          icon={<Settings2 className="size-4" />}
          collapsed={collapsed}
          active={activeTab === "settings"}
          onClick={onOpenSettings}
          label="设置"
        />
      </nav>

      <div className="grid gap-3 border-t border-border/70 pt-4">
        {collapsed ? (
          <div className="grid gap-2">
            <CompactStat label="复习" value={`${dueNow}`} />
            <CompactStat label="连续" value={`${studyStreak}`} />
          </div>
        ) : (
          <div className="grid gap-3 px-2">
            <SidebarStat label="待复习" value={`${dueNow}`} />
            <SidebarStat label="连续学习" value={`${studyStreak} 天`} />
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary" className="rounded-full px-3 py-1">
                今日节奏
              </Badge>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function NavButton({
  icon,
  collapsed,
  active,
  onClick,
  label,
}: {
  icon: ReactNode;
  collapsed: boolean;
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      className={cn(
        "h-auto w-full rounded-[18px] text-left transition-[padding,background,color,border-color] duration-200",
        collapsed ? "justify-center px-2 py-2.5" : "justify-start px-3 py-3",
        active
          ? "border border-sky-300/70 bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-white"
          : "border border-transparent text-slate-700 hover:border-border/60 hover:bg-white/80"
      )}
      onClick={onClick}
      title={label}
    >
      <div className={cn("flex w-full gap-3", collapsed ? "justify-center" : "items-start")}>
        <span
          className={cn(
            "mt-0.5 inline-flex size-8 items-center justify-center rounded-full",
            active ? "bg-sky-100 text-sky-700" : "bg-slate-100 text-slate-600"
          )}
        >
          {icon}
        </span>
        {!collapsed ? (
          <span className="text-sm font-semibold">{label}</span>
        ) : null}
      </div>
    </Button>
  );
}

function CompactStat({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-[18px] border border-border/60 bg-white/80 px-2 py-3 text-center">
      <div className="text-[10px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
        {label}
      </div>
      <div className="mt-1 text-sm font-semibold tracking-tight text-slate-950">{value}</div>
    </div>
  );
}

function SidebarStat({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[18px] border border-border/60 bg-white/70 px-3 py-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <strong className="text-sm font-semibold text-slate-950">{value}</strong>
    </div>
  );
}
