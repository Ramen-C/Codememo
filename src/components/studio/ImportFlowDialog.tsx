import {
  BookOpenCheck,
  CircleHelp,
  FolderTree,
  Link2,
  NotebookPen,
  WandSparkles,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ImportFlowDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const importFlowItems = [
  {
    icon: FolderTree,
    title: "先选项目",
    description: "项目会决定卡片归档位置，也会影响默认语言识别和后续分析上下文。",
  },
  {
    icon: CircleHelp,
    title: "再定题面来源",
    description: "在线题库适合洛谷和 LeetCode，手动录入适合作业题、练习题和自己的笔记。",
  },
  {
    icon: BookOpenCheck,
    title: "确认题面后贴源码",
    description: "先把题目确认下来，再粘贴自己已经通过（AC）的完整代码。切换题目时系统会提醒你保护草稿。",
  },
  {
    icon: WandSparkles,
    title: "检查状态后生成卡片",
    description: "导入检查全部完成后，直接选择“生成卡片”，系统会立刻完成分析并带你进入浏览。",
  },
];

const importModes = [
  {
    icon: Link2,
    title: "在线题库导入",
    description: "适合抓取洛谷、LeetCode 题面，再补上你自己已经通过（AC）的完整源码。",
  },
  {
    icon: NotebookPen,
    title: "手动录入题面",
    description: "适合作业题、练习题和自己已经完成的代码片段。",
  },
];

const saveChecklist = ["项目已选定", "题面已确认", "源码已粘贴"];

export function ImportFlowDialog({ open, onOpenChange }: ImportFlowDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100vh-1.5rem)] max-w-[calc(100vw-1.5rem)] gap-0 overflow-y-auto rounded-[30px] border border-slate-200/90 bg-white p-0 shadow-[0_28px_90px_rgba(15,23,42,0.16)] sm:max-h-[min(88vh,860px)] sm:max-w-[min(90vw,820px)]"
        showCloseButton
      >
        <DialogHeader className="border-b border-slate-200/80 bg-[linear-gradient(180deg,#f8fbff_0%,#f5f9ff_58%,#ffffff_100%)] px-6 py-6 pr-14 sm:px-8 sm:py-8 sm:pr-16">
          <div className="space-y-4">
            <div className="inline-flex w-fit items-center rounded-full border border-sky-200/80 bg-white px-3 py-1 text-xs font-medium text-sky-900">
              Codememo 导入工作区
            </div>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(250px,0.92fr)] lg:items-end">
              <div className="space-y-3">
                <DialogTitle className="max-w-[12ch] text-[1.9rem] leading-[1.08] font-semibold tracking-[-0.045em] text-slate-950 sm:text-[2.2rem]">
                  四步完成一次清爽的卡片导入
                </DialogTitle>
                <DialogDescription className="max-w-[52ch] text-[15px] leading-7 text-slate-600">
                  第一次进入导入界面时会自动显示这份引导。之后你也可以通过右上角的“导入流程”再次打开，快速回忆正确顺序。
                </DialogDescription>
                <div className="max-w-[56ch] rounded-[18px] border border-amber-200/80 bg-amber-50/90 px-4 py-3 text-sm leading-6 text-amber-950">
                  本系统默认你已经学会这道题。导入时请优先粘贴你自己已经完成并通过（AC）的代码，用于后续记忆强化。
                </div>
              </div>

              <div className="overflow-hidden rounded-[20px] border border-slate-200/80 bg-white/88">
                {importModes.map((mode) => {
                  const Icon = mode.icon;
                  return (
                    <div
                      key={mode.title}
                      className="flex items-start gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0"
                    >
                      <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700">
                        <Icon className="size-3.5" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-sm font-semibold text-slate-950">{mode.title}</h3>
                        <p className="text-sm leading-6 text-slate-600">{mode.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="grid gap-6 px-6 py-6 sm:px-8 sm:py-7 lg:grid-cols-[minmax(0,1.2fr)_260px]">
          <section className="space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-950">推荐顺序</h3>
              <p className="text-sm leading-6 text-slate-600">
                先确定上下文，再抓题面，最后录入自己已 AC 的代码并生成卡片。这样后面的分析和浏览会更稳。
              </p>
            </div>

            <div className="relative overflow-hidden rounded-[24px] border border-slate-200/80 bg-[linear-gradient(180deg,#ffffff_0%,#fbfdff_100%)] px-5 py-2">
              <div className="absolute top-0 bottom-0 left-[2.05rem] w-px bg-slate-200" />
              {importFlowItems.map((item, index) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="relative flex gap-4 border-b border-slate-100 py-4 last:border-b-0"
                  >
                    <div className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-950 text-sm font-semibold text-white ring-8 ring-white">
                      {index + 1}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1 pt-0.5">
                      <div className="flex items-center gap-2">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700">
                          <Icon className="size-3.5" />
                        </div>
                        <h4 className="text-[15px] font-semibold text-slate-950">{item.title}</h4>
                      </div>
                      <p className="pl-10 text-sm leading-6 text-slate-600">{item.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <aside className="space-y-4">
            <div className="rounded-[24px] border border-slate-200/80 bg-slate-50/80 p-5">
              <p className="text-xs font-medium tracking-[0.16em] text-slate-500 uppercase">
                生成前检查
              </p>
              <div className="mt-4 space-y-3">
                {saveChecklist.map((item) => (
                  <div key={item} className="flex items-center gap-3 text-sm font-medium text-slate-800">
                    <span className="size-2 rounded-full bg-sky-500" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-sm leading-6 text-slate-600">
                只有这三项都完成，生成按钮才会解锁，能避免把未完成的导入直接提交出去。
              </p>
            </div>

            <div className="border-t border-dashed border-slate-300/80 pt-4 text-sm leading-6 text-slate-600">
              首次说明只会自动展示一次。后续可以通过导入界面右上角的“导入流程”重新打开。
            </div>
          </aside>
        </div>

        <DialogFooter className="gap-3 border-t border-slate-200/80 bg-white px-6 py-4 sm:flex-row sm:justify-between sm:px-8">
          <p className="hidden text-sm text-slate-500 sm:block">右上角也可以直接关闭这个弹窗。</p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              稍后再看
            </Button>
            <Button type="button" onClick={() => onOpenChange(false)}>
              开始导入
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
