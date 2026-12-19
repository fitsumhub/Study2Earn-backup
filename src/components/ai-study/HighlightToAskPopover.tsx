import { HelpCircle, Layers, Sparkles } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { HighlightActionType } from "./workspace-types";

interface PopoverCoords {
  top: number;
  left: number;
  placement: "above" | "below";
}

export interface HighlightToAskPopoverProps {
  /** DOM container ref where text selection triggers this mini-toolbar */
  containerRef: React.RefObject<HTMLElement | null>;
  onAction: (action: HighlightActionType, selectedText: string) => void;
}

export function HighlightToAskPopover({
  containerRef,
  onAction,
}: HighlightToAskPopoverProps) {
  const [selectedText, setSelectedText] = useState("");
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dismiss = () => {
      setSelectedText("");
      setCoords(null);
    };

    const inspectSelection = () => {
      const container = containerRef.current;
      if (!container) return;

      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        dismiss();
        return;
      }

      const raw = selection.toString().replace(/\s+/g, " ").trim();
      if (raw.length < 6 || raw.length > 900) {
        dismiss();
        return;
      }

      const range = selection.getRangeAt(0);
      const commonNode = range.commonAncestorContainer;
      const anchorElement =
        commonNode.nodeType === Node.ELEMENT_NODE
          ? (commonNode as HTMLElement)
          : commonNode.parentElement;

      if (!anchorElement || !container.contains(anchorElement)) {
        dismiss();
        return;
      }

      if (anchorElement.closest("input, textarea, button, [data-no-highlight-popover]")) {
        dismiss();
        return;
      }

      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        dismiss();
        return;
      }

      const viewportWidth = window.innerWidth;
      const estimatedWidth = Math.min(356, viewportWidth - 24);
      const centerX = rect.left + rect.width / 2;
      const clampedLeft = Math.max(
        12 + estimatedWidth / 2,
        Math.min(viewportWidth - 12 - estimatedWidth / 2, centerX),
      );
      const showAbove = rect.top > 92;

      setSelectedText(raw);
      setCoords({
        left: clampedLeft,
        top: showAbove ? rect.top - 10 : rect.bottom + 10,
        placement: showAbove ? "above" : "below",
      });
    };

    const handleMouseUp = () => {
      requestAnimationFrame(inspectSelection);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        window.getSelection()?.removeAllRanges();
        dismiss();
        return;
      }
      if (e.shiftKey) {
        requestAnimationFrame(inspectSelection);
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (popoverRef.current && popoverRef.current.contains(e.target as Node)) {
        return;
      }
      if (!window.getSelection()?.toString()) {
        dismiss();
      }
    };

    document.addEventListener("mouseup", handleMouseUp);
    document.addEventListener("keyup", handleKeyUp);
    document.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("scroll", dismiss, true);

    return () => {
      document.removeEventListener("mouseup", handleMouseUp);
      document.removeEventListener("keyup", handleKeyUp);
      document.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [containerRef]);

  if (!coords || !selectedText) return null;

  const trigger = (action: HighlightActionType) => {
    const snippet = selectedText;
    window.getSelection()?.removeAllRanges();
    setSelectedText("");
    setCoords(null);
    onAction(action, snippet);
  };

  const popover = (
    <div
      ref={popoverRef}
      role="toolbar"
      aria-label="Highlight actions"
      style={{
        left: `${coords.left}px`,
        top: `${coords.top}px`,
        transform:
          coords.placement === "above"
            ? "translate(-50%, -100%)"
            : "translate(-50%, 0)",
      }}
      className="fixed z-50 flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/95 p-1 text-slate-100 shadow-xl backdrop-blur-md transition-opacity duration-150 dark:border-slate-700 dark:bg-slate-800 print:hidden"
    >
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => trigger("simplify")}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-100 transition-colors duration-150 hover:bg-slate-800 focus-visible:rounded-lg dark:hover:bg-slate-700"
      >
        <Sparkles className="size-3.5 text-sky-400" aria-hidden />
        <span>Explain Simpler</span>
      </button>

      <div className="h-4 w-px bg-slate-700" aria-hidden="true" />

      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => trigger("quiz")}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-100 transition-colors duration-150 hover:bg-slate-800 focus-visible:rounded-lg dark:hover:bg-slate-700"
      >
        <HelpCircle className="size-3.5 text-emerald-400" aria-hidden />
        <span>Quiz Me</span>
      </button>

      <div className="h-4 w-px bg-slate-700" aria-hidden="true" />

      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => trigger("flashcard")}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-100 transition-colors duration-150 hover:bg-slate-800 focus-visible:rounded-lg dark:hover:bg-slate-700"
      >
        <Layers className="size-3.5 text-amber-400" aria-hidden />
        <span>Add Card</span>
      </button>
    </div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(popover, document.body);
}
