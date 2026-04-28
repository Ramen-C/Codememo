import type { ReactNode } from "react";

interface StudioPageProps {
  importWorkbench: ReactNode;
}

export function StudioPage({ importWorkbench }: StudioPageProps) {
  return <section className="space-y-6">{importWorkbench}</section>;
}
