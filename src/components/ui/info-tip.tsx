import {
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { createPortal } from "react-dom";

import { CircleHelp } from "lucide-react";

import { cn } from "@/lib/utils";

interface InfoTipProps {
  content: ReactNode;
  label?: string;
  className?: string;
  contentClassName?: string;
}

export function InfoTip({
  content,
  label = "查看说明",
  className,
  contentClassName,
}: InfoTipProps) {
  const tooltipId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({
    top: 0,
    left: 0,
    placement: "bottom" as "top" | "bottom",
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !tooltipRef.current) {
      return;
    }

    const updatePosition = () => {
      const trigger = triggerRef.current;
      const tooltip = tooltipRef.current;

      if (!trigger || !tooltip) {
        return;
      }

      const gap = 10;
      const viewportPadding = 12;
      const triggerRect = trigger.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();
      const tooltipWidth = tooltipRect.width;
      const tooltipHeight = tooltipRect.height;

      let left = triggerRect.right - tooltipWidth;
      left = Math.max(viewportPadding, left);
      left = Math.min(left, window.innerWidth - tooltipWidth - viewportPadding);

      let top = triggerRect.bottom + gap;
      let placement: "top" | "bottom" = "bottom";

      if (top + tooltipHeight > window.innerHeight - viewportPadding) {
        const fallbackTop = triggerRect.top - tooltipHeight - gap;
        if (fallbackTop >= viewportPadding) {
          top = fallbackTop;
          placement = "top";
        } else {
          top = Math.max(
            viewportPadding,
            window.innerHeight - tooltipHeight - viewportPadding,
          );
        }
      }

      setPosition({ top, left, placement });
    };

    updatePosition();
    const frameId = window.requestAnimationFrame(updatePosition);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [content, open]);

  const tooltip =
    mounted && open
      ? createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            className={cn(
              "pointer-events-none fixed z-[140] max-w-[min(18rem,calc(100vw-24px))] rounded-[16px] border border-border/70 bg-white/98 px-4 py-3 text-sm leading-6 text-slate-600 shadow-xl transition duration-150",
              position.placement === "top" ? "origin-bottom-right" : "origin-top-right",
              contentClassName,
            )}
            style={{
              top: position.top,
              left: position.left,
            }}
          >
            <div className="break-words whitespace-normal">{content}</div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <span
        className={cn("inline-flex shrink-0", className)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
      >
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-describedby={open ? tooltipId : undefined}
        className="inline-flex size-5 items-center justify-center rounded-full border border-border/70 bg-background/92 text-muted-foreground transition hover:border-sky-300 hover:text-sky-700 focus-visible:border-sky-300 focus-visible:text-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200"
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            event.currentTarget.blur();
          }
        }}
      >
        <CircleHelp className="size-3.5" />
      </button>
      </span>
      {tooltip}
    </>
  );
}
