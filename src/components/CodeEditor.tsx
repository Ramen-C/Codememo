import { memo, useMemo } from "react";

import CodeMirror from "@uiw/react-codemirror";
import { Extension, RangeSetBuilder } from "@codemirror/state";
import { cpp } from "@codemirror/lang-cpp";
import { python } from "@codemirror/lang-python";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";

export interface CodeSelection {
  from: number;
  to: number;
  text: string;
}

export interface CodeHighlightRange {
  from: number;
  to: number;
  className?: string;
}

interface CodeEditorProps {
  value: string;
  onChange?: (value: string) => void;
  onSelectionChange?: (selection: CodeSelection | null) => void;
  language: string;
  readOnly?: boolean;
  minHeight?: string;
  highlights?: CodeHighlightRange[];
}

function languageExtension(language: string) {
  const normalized = language.trim().toLowerCase();

  if (["c++", "cpp", "c", "cc", "cxx"].includes(normalized)) {
    return cpp();
  }

  if (normalized === "python" || normalized === "py") {
    return python();
  }

  return null;
}

const codeEditorTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "#f8fafc",
      color: "#18212f",
      fontSize: "15px",
    },
    ".cm-content": {
      caretColor: "#0f766e",
    },
    ".cm-scroller": {
      fontFamily:
        '"SFMono-Regular", "SF Mono", "Menlo", "Monaco", "JetBrains Mono", monospace',
      lineHeight: "1.68",
    },
    ".cm-gutters": {
      backgroundColor: "#f1f5f9",
      color: "#94a3b8",
      borderRight: "1px solid #e2e8f0",
    },
    ".cm-activeLine": {
      backgroundColor: "#eef6ff",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "#e8f1ff",
    },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": {
      backgroundColor: "rgba(250, 204, 21, 0.38) !important",
    },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: "#0f766e",
    },
    ".cm-cloze-gap": {
      backgroundColor: "rgba(250, 204, 21, 0.22)",
      boxShadow: "inset 0 -2px 0 rgba(202, 138, 4, 0.45)",
      borderRadius: "4px",
      fontWeight: "600",
    },
    ".cm-cloze-selection-target": {
      backgroundColor: "rgba(250, 204, 21, 0.3)",
      boxShadow: "inset 0 0 0 1px rgba(217, 119, 6, 0.55), inset 0 -2px 0 rgba(217, 119, 6, 0.58)",
      borderRadius: "4px",
    },
    ".cm-cloze-placeholder": {
      backgroundColor: "rgba(16, 185, 129, 0.16)",
      boxShadow: "inset 0 -2px 0 rgba(13, 148, 136, 0.45)",
      borderRadius: "4px",
      fontWeight: "700",
      color: "#0f766e",
    },
    ".cm-cloze-correct": {
      backgroundColor: "rgba(34, 197, 94, 0.16)",
      boxShadow: "inset 0 -2px 0 rgba(22, 163, 74, 0.42)",
      borderRadius: "4px",
      fontWeight: "700",
      color: "#166534",
    },
    ".cm-cloze-mismatch": {
      backgroundColor: "rgba(239, 68, 68, 0.15)",
      boxShadow: "inset 0 -2px 0 rgba(220, 38, 38, 0.45)",
      borderRadius: "4px",
      fontWeight: "700",
      color: "#991b1b",
    },
  },
);

const codeEditorHighlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.modifier], color: "#7c3aed", fontWeight: "600" },
  { tag: [t.string, t.special(t.string)], color: "#0f766e" },
  { tag: [t.comment], color: "#94a3b8", fontStyle: "italic" },
  { tag: [t.number, t.bool, t.null], color: "#dc2626" },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: "#2563eb" },
  { tag: [t.className, t.typeName], color: "#1d4ed8" },
  { tag: [t.operator, t.punctuation], color: "#334155" },
  { tag: [t.variableName, t.propertyName], color: "#111827" },
]);

function buildHighlightExtension(ranges: CodeHighlightRange[]): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = buildDecorations(view, ranges);
      }

      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged) {
          this.decorations = buildDecorations(update.view, ranges);
        }
      }
    },
    {
      decorations: (value) => value.decorations,
    },
  );
}

function buildDecorations(view: EditorView, ranges: CodeHighlightRange[]) {
  const builder = new RangeSetBuilder<Decoration>();
  const docLength = view.state.doc.length;

  for (const range of ranges) {
    const from = Math.max(0, Math.min(range.from, docLength));
    const to = Math.max(from, Math.min(range.to, docLength));
    if (from === to) {
      continue;
    }
    builder.add(
      from,
      to,
      Decoration.mark({
        class: range.className ?? "cm-cloze-gap",
      }),
    );
  }

  return builder.finish();
}

function buildSelectionListener(
  onSelectionChange?: (selection: CodeSelection | null) => void,
): Extension | null {
  if (!onSelectionChange) {
    return null;
  }

  return EditorView.updateListener.of((update) => {
    if (!update.selectionSet && !update.docChanged) {
      return;
    }

    const selection = update.state.selection.main;
    if (!selection || selection.empty) {
      onSelectionChange(null);
      return;
    }

    onSelectionChange({
      from: selection.from,
      to: selection.to,
      text: update.state.doc.sliceString(selection.from, selection.to),
    });
  });
}

export const CodeEditor = memo(function CodeEditor({
  value,
  onChange,
  onSelectionChange,
  language,
  readOnly = false,
  minHeight = "220px",
  highlights = [],
}: CodeEditorProps) {
  const extension = useMemo(() => languageExtension(language), [language]);
  const selectionListener = useMemo(
    () => buildSelectionListener(onSelectionChange),
    [onSelectionChange],
  );
  const highlightPlugin = useMemo(
    () => (highlights.length > 0 ? buildHighlightExtension(highlights) : null),
    [highlights],
  );
  const extensions = useMemo(() => {
    const items: Extension[] = [
      EditorView.lineWrapping,
      codeEditorTheme,
      syntaxHighlighting(codeEditorHighlightStyle),
    ];

    if (extension) {
      items.push(extension);
    }
    if (selectionListener) {
      items.push(selectionListener);
    }
    if (highlightPlugin) {
      items.push(highlightPlugin);
    }

    return items;
  }, [extension, highlightPlugin, selectionListener]);

  return (
    <div className={readOnly ? "code-editor code-editor--readonly" : "code-editor"}>
      <CodeMirror
        value={value}
        height={minHeight}
        extensions={extensions}
        editable={!readOnly}
        readOnly={readOnly}
        basicSetup={{
          lineNumbers: true,
          foldGutter: false,
          highlightActiveLine: !readOnly,
          highlightActiveLineGutter: !readOnly,
        }}
        onChange={(nextValue) => {
          if (!readOnly && onChange) {
            onChange(nextValue);
          }
        }}
      />
    </div>
  );
});
