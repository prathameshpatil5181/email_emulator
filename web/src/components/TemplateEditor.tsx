import { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { html } from "@codemirror/lang-html";
import { oneDark } from "@codemirror/theme-one-dark";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { indentLess, indentMore, redo, toggleComment, undo } from "@codemirror/commands";
import { openSearchPanel } from "@codemirror/search";
import {
  IconCode,
  IconCollapse,
  IconComment,
  IconExpand,
  IconImage,
  IconIndent,
  IconLink,
  IconList,
  IconOrderedList,
  IconOutdent,
  IconQuote,
  IconRedo,
  IconSearch,
  IconUndo,
} from "./Icons";

interface TemplateEditorProps {
  value: string;
  onChange: (value: string) => void;
  expanded: boolean;
  onToggleExpanded: () => void;
}

const emulatorTheme = EditorView.theme(
  {
    "&": {
      height: "100%",
      fontSize: "12.5px",
      backgroundColor: "#0d1424",
    },
    ".cm-scroller": {
      fontFamily:
        "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', 'Courier New', monospace",
      lineHeight: "1.6",
      overflow: "auto",
    },
    ".cm-gutters": {
      backgroundColor: "#0d1424",
      border: "none",
      color: "#475569",
    },
    ".cm-lineNumbers .cm-gutterElement": {
      padding: "0 10px 0 12px",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(56, 189, 248, 0.06)",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "rgba(56, 189, 248, 0.06)",
      color: "#94a3b8",
    },
    ".cm-content": {
      caretColor: "#38bdf8",
      padding: "10px 0",
    },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": {
      backgroundColor: "rgba(56, 189, 248, 0.25) !important",
    },
    // basicSetup already enables bracket matching; make the pair clearly visible.
    ".cm-matchingBracket, &.cm-focused .cm-matchingBracket": {
      backgroundColor: "rgba(56, 189, 248, 0.26)",
      outline: "1px solid rgba(56, 189, 248, 0.55)",
      color: "#e0f2fe !important",
    },
    ".cm-nonmatchingBracket": {
      backgroundColor: "rgba(248, 113, 113, 0.24)",
      color: "#fecaca !important",
    },
    "&.cm-focused": {
      outline: "none",
    },
    ".cm-tooltip": {
      backgroundColor: "#1e293b",
      border: "1px solid rgba(148, 163, 184, 0.25)",
      borderRadius: "8px",
    },
    ".cm-foldGutter .cm-gutterElement": {
      color: "#64748b",
    },
    ".cm-panels": {
      backgroundColor: "#0b1322",
      color: "#e2e8f0",
    },
    ".cm-searchMatch": {
      backgroundColor: "rgba(251, 191, 36, 0.28)",
      outline: "1px solid rgba(251, 191, 36, 0.4)",
    },
    ".cm-searchMatch.cm-searchMatch-selected": {
      backgroundColor: "rgba(251, 191, 36, 0.5)",
    },
  },
  { dark: true },
);

export default function TemplateEditor({
  value,
  onChange,
  expanded,
  onToggleExpanded,
}: TemplateEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const initialValueRef = useRef(value);

  onChangeRef.current = onChange;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: initialValueRef.current,
        extensions: [
          basicSetup,
          html(),
          oneDark,
          emulatorTheme,
          EditorView.lineWrapping,
          EditorView.updateListener.of((update) => {
            if (update.docChanged) onChangeRef.current(update.state.doc.toString());
          }),
        ],
      }),
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  // Keep the editor in sync when the template is replaced from outside (disk reload / save).
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({ changes: { from: 0, to: current.length, insert: value } });
    }
  }, [value]);

  const runCommand = (command: (view: EditorView) => boolean) => {
    const view = viewRef.current;
    if (!view) return;
    command(view);
    view.focus();
  };

  const wrapInline = (before: string, after: string, placeholder: string) => {
    const view = viewRef.current;
    if (!view) return;
    const selection = view.state.selection.main;
    const selected = view.state.sliceDoc(selection.from, selection.to);
    const text = selected || placeholder;
    const insert = `${before}${text}${after}`;
    view.dispatch({
      changes: { from: selection.from, to: selection.to, insert },
      selection: {
        anchor: selection.from + before.length,
        head: selection.from + before.length + text.length,
      },
      scrollIntoView: true,
      userEvent: "input.format",
    });
    view.focus();
  };

  const insertLink = () => {
    const view = viewRef.current;
    if (!view) return;
    const selection = view.state.selection.main;
    const selected = view.state.sliceDoc(selection.from, selection.to).trim();
    const isUrl = /^https?:\/\//i.test(selected);
    const href = isUrl ? selected : "https://";
    const label = selected || "link text";
    const insert = `<a href="${href}">${label}</a>`;
    const hrefStart = selection.from + '<a href="'.length;
    view.dispatch({
      changes: { from: selection.from, to: selection.to, insert },
      selection: isUrl
        ? { anchor: selection.from + insert.length }
        : { anchor: hrefStart, head: hrefStart + href.length },
      scrollIntoView: true,
      userEvent: "input.format",
    });
    view.focus();
  };

  const insertImage = () => {
    const view = viewRef.current;
    if (!view) return;
    const selection = view.state.selection.main;
    const selected = view.state.sliceDoc(selection.from, selection.to).trim();
    const src = /^https?:\/\//i.test(selected) ? selected : "https://";
    const insert = `<img src="${src}" alt="" width="600" style="display: block; width: 100%; max-width: 600px; height: auto; border: 0;" />`;
    const srcStart = selection.from + '<img src="'.length;
    view.dispatch({
      changes: { from: selection.from, to: selection.to, insert },
      selection: { anchor: srcStart, head: srcStart + src.length },
      scrollIntoView: true,
      userEvent: "input.format",
    });
    view.focus();
  };

  const wrapList = (tag: "ul" | "ol") => {
    const view = viewRef.current;
    if (!view) return;
    const selection = view.state.selection.main;
    const startLine = view.state.doc.lineAt(selection.from);
    const endLine = view.state.doc.lineAt(selection.to);
    const lines: string[] = [];
    for (let lineNumber = startLine.number; lineNumber <= endLine.number; lineNumber++) {
      lines.push(view.state.doc.line(lineNumber).text.trim());
    }
    const items = lines
      .map((line) => `  <li>${line || "List item"}</li>`)
      .join("\n");
    const insert = `<${tag}>\n${items}\n</${tag}>`;
    view.dispatch({
      changes: { from: startLine.from, to: endLine.to, insert },
      selection: { anchor: startLine.from + insert.length },
      scrollIntoView: true,
      userEvent: "input.format",
    });
    view.focus();
  };

  return (
    <div className="editor-shell">
      <div
        className="editor-toolbar"
        role="toolbar"
        aria-label="Template formatting"
        onMouseDown={(event) => event.preventDefault()}
      >
        <button
          type="button"
          className="tool-btn"
          onClick={() => runCommand(undo)}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          <IconUndo size={15} />
        </button>
        <button
          type="button"
          className="tool-btn"
          onClick={() => runCommand(redo)}
          title="Redo (Ctrl+Shift+Z)"
          aria-label="Redo"
        >
          <IconRedo size={15} />
        </button>

        <span className="tool-sep" aria-hidden="true" />

        <button
          type="button"
          className="tool-btn tool-letter tool-bold"
          onClick={() => wrapInline("<b>", "</b>", "bold text")}
          title="Bold — wrap selection in <b>"
          aria-label="Bold"
        >
          B
        </button>
        <button
          type="button"
          className="tool-btn tool-letter tool-italic"
          onClick={() => wrapInline("<i>", "</i>", "italic text")}
          title="Italic — wrap selection in <i>"
          aria-label="Italic"
        >
          I
        </button>
        <button
          type="button"
          className="tool-btn tool-letter tool-underline"
          onClick={() => wrapInline("<u>", "</u>", "underlined text")}
          title="Underline — wrap selection in <u>"
          aria-label="Underline"
        >
          U
        </button>

        <span className="tool-sep" aria-hidden="true" />

        <button
          type="button"
          className="tool-btn"
          onClick={insertLink}
          title="Link — wrap selection in <a href>"
          aria-label="Insert link"
        >
          <IconLink size={15} />
        </button>
        <button
          type="button"
          className="tool-btn"
          onClick={insertImage}
          title="Image — insert an <img> tag"
          aria-label="Insert image"
        >
          <IconImage size={15} />
        </button>

        <span className="tool-sep" aria-hidden="true" />

        <button
          type="button"
          className="tool-btn tool-letter"
          onClick={() => wrapInline("<h2>", "</h2>", "Heading")}
          title="Heading — wrap selection in <h2>"
          aria-label="Heading"
        >
          H2
        </button>
        <button
          type="button"
          className="tool-btn"
          onClick={() => wrapList("ul")}
          title="Bulleted list — wrap selected lines in <ul><li>"
          aria-label="Bulleted list"
        >
          <IconList size={15} />
        </button>
        <button
          type="button"
          className="tool-btn"
          onClick={() => wrapList("ol")}
          title="Numbered list — wrap selected lines in <ol><li>"
          aria-label="Numbered list"
        >
          <IconOrderedList size={15} />
        </button>
        <button
          type="button"
          className="tool-btn"
          onClick={() => wrapInline("<blockquote>", "</blockquote>", "Quote")}
          title="Blockquote — wrap selection in <blockquote>"
          aria-label="Blockquote"
        >
          <IconQuote size={15} />
        </button>
        <button
          type="button"
          className="tool-btn"
          onClick={() => wrapInline("<code>", "</code>", "code")}
          title="Inline code — wrap selection in <code>"
          aria-label="Inline code"
        >
          <IconCode size={15} />
        </button>

        <span className="tool-sep" aria-hidden="true" />

        <button
          type="button"
          className="tool-btn"
          onClick={() => runCommand(indentMore)}
          title="Indent selection (Tab)"
          aria-label="Indent"
        >
          <IconIndent size={15} />
        </button>
        <button
          type="button"
          className="tool-btn"
          onClick={() => runCommand(indentLess)}
          title="Outdent selection (Shift+Tab)"
          aria-label="Outdent"
        >
          <IconOutdent size={15} />
        </button>
        <button
          type="button"
          className="tool-btn"
          onClick={() => runCommand(toggleComment)}
          title="Toggle HTML comment (Ctrl+/)"
          aria-label="Toggle comment"
        >
          <IconComment size={15} />
        </button>
        <button
          type="button"
          className="tool-btn"
          onClick={() => runCommand(openSearchPanel)}
          title="Find and replace (Ctrl+F)"
          aria-label="Find and replace"
        >
          <IconSearch size={15} />
        </button>

        <span className="tool-spacer" aria-hidden="true" />

        <button
          type="button"
          className="tool-btn tool-expand"
          onClick={onToggleExpanded}
          title={expanded ? "Collapse editor (Esc)" : "Expand editor to full screen"}
          aria-label={expanded ? "Collapse editor" : "Expand editor"}
        >
          {expanded ? <IconCollapse size={15} /> : <IconExpand size={15} />}
        </button>
      </div>

      <div className="editor-host" ref={hostRef} />
    </div>
  );
}
