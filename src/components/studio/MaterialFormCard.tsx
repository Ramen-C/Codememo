import type { FormEvent, ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CodeEditor } from "../CodeEditor";
import type { CreateMaterialInput } from "../../types";

interface MaterialFormCardProps {
  open: boolean;
  editingMaterialId: number | null;
  selectedProjectId: number | null;
  materialForm: Omit<CreateMaterialInput, "projectId">;
  detectedLanguageLabel: string;
  onMaterialFormChange: (nextValue: Omit<CreateMaterialInput, "projectId">) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onDelete?: () => void;
  onOpenChange: (open: boolean) => void;
  onCancel: () => void;
}

export function MaterialFormCard({
  open,
  editingMaterialId,
  selectedProjectId,
  materialForm,
  detectedLanguageLabel,
  onMaterialFormChange,
  onSubmit,
  onDelete,
  onOpenChange,
  onCancel,
}: MaterialFormCardProps) {
  const isEditing = editingMaterialId !== null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-[min(96vw,1160px)] gap-0 overflow-hidden rounded-[30px] p-0 sm:max-w-[1080px]">
        <DialogHeader className="gap-3 border-b border-border/60 bg-[linear-gradient(180deg,rgba(248,250,252,0.96),rgba(255,255,255,0.98))] px-6 py-5 sm:px-7">
          <div className="space-y-2 pr-10">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={isEditing ? "outline" : "secondary"} className="rounded-full px-3 py-1">
                {isEditing ? "编辑材料" : "手动录入"}
              </Badge>
              <Badge variant="outline" className="rounded-full px-3 py-1">
                代码片段
              </Badge>
            </div>
            <div className="space-y-1">
              <DialogTitle>{isEditing ? "修改现有代码材料" : "录入一份学习材料"}</DialogTitle>
              <DialogDescription>
                编辑类操作统一通过弹窗完成，保存后材料列表会立即同步。
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form
          id="material-form-dialog"
          className="max-h-[calc(92vh-172px)] space-y-5 overflow-y-auto px-6 py-6 sm:px-7"
          onSubmit={onSubmit}
        >
          <Field label="材料标题">
            <Input
              value={materialForm.title}
              onChange={(event) =>
                onMaterialFormChange({
                  ...materialForm,
                  title: event.target.value,
                })
              }
              placeholder="例如：并查集模板总结"
            />
          </Field>

          <div className="rounded-[22px] border border-border/60 bg-muted/20 p-4">
            <strong className="block text-sm font-semibold text-slate-900">语言识别</strong>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              系统会根据源码内容自动识别语言并保存。当前识别结果：{detectedLanguageLabel}
            </p>
          </div>

          <div className="grid gap-4">
            <Field label="原始内容">
              <CodeEditor
                language={detectedLanguageLabel}
                value={materialForm.rawContent}
                onChange={(rawContent) =>
                  onMaterialFormChange({
                    ...materialForm,
                    rawContent,
                  })
                }
                minHeight="360px"
              />
            </Field>
          </div>
        </form>

        <div className="flex flex-col gap-3 border-t border-border/60 bg-muted/35 px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <div className="flex flex-1 justify-start">
            {isEditing ? (
              <Button type="button" variant="destructive" onClick={onDelete}>
                删除材料
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <Button type="button" variant="outline" onClick={onCancel}>
              取消
            </Button>
            <Button
              type="submit"
              form="material-form-dialog"
              disabled={selectedProjectId === null}
            >
              {isEditing ? "保存材料修改" : "保存材料"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({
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
      <div className="space-y-1">
        <span className="text-sm font-medium text-slate-900">{label}</span>
        {hint ? <p className="text-xs leading-5 text-muted-foreground">{hint}</p> : null}
      </div>
      {children}
    </label>
  );
}
