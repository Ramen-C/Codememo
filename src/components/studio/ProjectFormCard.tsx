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
import { Textarea } from "@/components/ui/textarea";
import type { CreateProjectInput } from "../../types";

interface ProjectFormCardProps {
  open: boolean;
  editingProjectId: number | null;
  projectForm: CreateProjectInput;
  onProjectFormChange: (nextValue: CreateProjectInput) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onDelete?: () => void;
  onOpenChange: (open: boolean) => void;
  onCancel: () => void;
}

export function ProjectFormCard({
  open,
  editingProjectId,
  projectForm,
  onProjectFormChange,
  onSubmit,
  onDelete,
  onOpenChange,
  onCancel,
}: ProjectFormCardProps) {
  const isEditing = editingProjectId !== null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[min(92vw,720px)] gap-0 overflow-hidden rounded-[28px] p-0 sm:max-w-[680px]">
        <DialogHeader className="gap-3 border-b border-border/60 bg-[linear-gradient(180deg,rgba(248,250,252,0.96),rgba(255,255,255,0.98))] px-6 py-5 sm:px-7">
          <div className="space-y-2">
            <Badge variant={isEditing ? "outline" : "secondary"} className="rounded-full px-3 py-1">
              {isEditing ? "编辑项目" : "新建项目"}
            </Badge>
            <div className="space-y-1">
              <DialogTitle>{isEditing ? "修改当前项目" : "创建一个学习项目"}</DialogTitle>
              <DialogDescription>
                {isEditing
                  ? "调整项目名称和说明，导入界面会立即同步。"
                  : "项目是材料和卡片的归档容器，建议按课程、主题或语言来划分。"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form id="project-form-dialog" className="space-y-5 px-6 py-6 sm:px-7" onSubmit={onSubmit}>
          <Field label="项目名称">
            <Input
              value={projectForm.name}
              onChange={(event) =>
                onProjectFormChange({
                  ...projectForm,
                  name: event.target.value,
                })
              }
              placeholder="例如：数据结构期末复习"
            />
          </Field>

          <Field label="项目说明">
            <Textarea
              rows={4}
              value={projectForm.description}
              onChange={(event) =>
                onProjectFormChange({
                  ...projectForm,
                  description: event.target.value,
                })
              }
              placeholder="描述这个项目的学习范围、目标或课程来源。"
            />
          </Field>

        </form>

        <div className="flex flex-col gap-3 border-t border-border/60 bg-muted/35 px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <div className="flex flex-1 justify-start">
            {isEditing ? (
              <Button type="button" variant="destructive" onClick={onDelete}>
                删除项目
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <Button type="button" variant="outline" onClick={onCancel}>
              取消
            </Button>
            <Button type="submit" form="project-form-dialog">
              {isEditing ? "完成" : "创建项目"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-2">
      <span className="text-sm font-medium text-slate-900">{label}</span>
      {children}
    </label>
  );
}
