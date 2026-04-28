import type { ReactNode } from "react";

import { InfoTip } from "@/components/ui/info-tip";

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-2">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-slate-900">{label}</span>
        {hint ? <InfoTip content={hint} /> : null}
      </div>
      {children}
    </label>
  );
}

export function EmptyBlock({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[20px] border border-dashed border-border px-4 py-6 text-sm leading-6 text-muted-foreground">
      {children}
    </div>
  );
}

export function SampleBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-2">
      <span className="text-xs font-medium tracking-[0.16em] text-muted-foreground uppercase">
        {label}
      </span>
      <pre className="overflow-x-auto rounded-[18px] bg-muted px-4 py-3 text-sm text-slate-700">
        {value}
      </pre>
    </div>
  );
}

export function formatSourceLabel(source: string) {
  if (source === "luogu") {
    return "洛谷";
  }
  if (source === "leetcode") {
    return "LeetCode";
  }
  return "自定义";
}
