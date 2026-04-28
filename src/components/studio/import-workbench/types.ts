import type { ImportSource } from "@/types";

export interface ImportSourceOption {
  id: ImportSource;
  label: string;
  note: string;
}

export interface ImportChecklistItem {
  id: string;
  label: string;
  done: boolean;
  pending?: boolean;
}
