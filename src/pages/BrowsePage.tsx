import type { ReactNode } from "react";

import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";

interface BrowsePageProps {
  browseRail: ReactNode;
  browseDetail: ReactNode;
  hasMaterials: boolean;
  onGoStudio: () => void;
}

export function BrowsePage({
  browseRail,
  browseDetail,
  hasMaterials,
  onGoStudio,
}: BrowsePageProps) {
  return (
    <section className="space-y-4">
      <section className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)] 2xl:grid-cols-[440px_minmax(0,1fr)]">
        <aside className="min-w-0 grid content-start gap-4 lg:sticky lg:top-2">{browseRail}</aside>
        <div className="min-w-0 grid content-start gap-4">
          {hasMaterials ? (
            browseDetail
          ) : (
            <section className="rounded-[24px] border border-border/70 bg-background/95 px-5 py-6 shadow-sm">
              <h3 className="text-lg font-semibold text-slate-950">先去导入界面生成卡片</h3>
              <Button type="button" className="mt-4" onClick={onGoStudio}>
                去导入界面
                <ArrowRight className="size-4" />
              </Button>
            </section>
          )}
        </div>
      </section>
    </section>
  );
}
