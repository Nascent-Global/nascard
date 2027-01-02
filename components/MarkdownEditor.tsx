"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from "react";
import { defaultKeymap, history, historyKeymap, indentMore } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { syntaxTree } from "@codemirror/language";
import { Compartment, EditorState, Prec } from "@codemirror/state";
import { EditorView, keymap, placeholder as placeholderText } from "@codemirror/view";
import IconButton from "@mui/material/IconButton";
import Button from "@mui/material/Button";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import CodeIcon from "@mui/icons-material/Code";
import DataObjectIcon from "@mui/icons-material/DataObject";
import FormatBoldIcon from "@mui/icons-material/FormatBold";
import FormatItalicIcon from "@mui/icons-material/FormatItalic";
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import FormatListNumberedIcon from "@mui/icons-material/FormatListNumbered";
import FormatQuoteIcon from "@mui/icons-material/FormatQuote";
import FunctionsIcon from "@mui/icons-material/Functions";
import HorizontalRuleIcon from "@mui/icons-material/HorizontalRule";
import ImageIcon from "@mui/icons-material/ImageOutlined";
import LinkIcon from "@mui/icons-material/Link";
import TerminalIcon from "@mui/icons-material/Terminal";
import TitleIcon from "@mui/icons-material/Title";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import MarkdownContent from "./MarkdownContent";
import { saveMediaBlob } from "@/lib/db/database";
import { livePreview, setEditorFocused } from "@/lib/editor/livePreview";
import "katex/dist/katex.min.css";
import { useAppStore } from "@/store/appStore";
import { cn } from "@/lib/utils";

export interface MarkdownEditorHandle {
  focus: () => void;
}

interface MarkdownEditorProps {
  /** Id of the visible label element */
  labelId: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Formats {{c1::...}} and shows the cloze button in the toolbar */
  cloze?: boolean;
  autoFocus?: boolean;
  onSubmitShortcut?: () => void;
  ref?: Ref<MarkdownEditorHandle>;
}

const editorTheme = EditorView.theme({
  "&": { color: "var(--mui-palette-text-primary)", backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "inherit",
    lineHeight: "1.65",
    minHeight: "7rem",
    maxHeight: "20rem",
    overflow: "auto",
  },
  ".cm-content": { padding: "0.75rem 0", caretColor: "var(--mui-palette-text-primary)" },
  ".cm-line": { padding: "0 0.75rem" },
  ".cm-placeholder": { color: "var(--mui-palette-text-secondary)" },
  ".cm-md-image img": {
    display: "inline-block",
    maxWidth: "100%",
    maxHeight: "14rem",
    borderRadius: "0.5rem",
    verticalAlign: "bottom",
  },
  ".cm-md-code": {
    fontFamily: "var(--font-mono)",
    fontSize: "0.88em",
    borderRadius: "0.3rem",
    padding: "0.1rem 0.25rem",
    backgroundColor: "var(--mui-palette-surface-container)",
  },
  ".cm-md-codeblock": {
    fontFamily: "var(--font-mono)",
    fontSize: "0.88em",
    backgroundColor: "var(--mui-palette-surface-container)",
  },
  ".cm-md-quote": {
    boxShadow: "inset 0.2rem 0 0 var(--mui-palette-divider)",
    color: "var(--mui-palette-text-secondary)",
  },
  ".cm-md-bullet": { display: "inline-block", width: "0.75em" },
  ".cm-md-rule": {
    display: "inline-block",
    width: "100%",
    verticalAlign: "middle",
    borderTop: "1px solid var(--mui-palette-divider)",
  },
  ".cm-md-cloze": {
    borderRadius: "0.25rem",
    color: "var(--mui-palette-brand-contrastText)",
    backgroundColor: "var(--mui-palette-brand-main)",
  },
  ".cm-md-cloze-number": {
    fontSize: "0.7em",
    fontWeight: "700",
    verticalAlign: "super",
    marginRight: "0.15rem",
    color: "var(--mui-palette-text-secondary)",
  },
});

const MAX_INDENT = 8;

/**
 * Indents a list item or a line of code while the caret is at its start. Anywhere else, and once a
 * line is fully indented, Tab moves to the next field, so the editor never traps the keyboard.
 */
function indentInBlock(view: EditorView): boolean {
  const { state } = view;
  const line = state.doc.lineAt(state.selection.main.head);
  const before = line.text.slice(0, state.selection.main.head - line.from);
  const isAtStart = /^\s*(?:(?:[-*+]|\d+[.)])\s*)?$/.test(before);
  const indent = line.text.length - line.text.trimStart().length;
  if (state.selection.main.empty && (!isAtStart || indent >= MAX_INDENT)) return false;
  let node: ReturnType<typeof syntaxTree>["topNode"] | null = syntaxTree(state).resolveInner(
    state.selection.main.head,
    -1
  );
  for (; node; node = node.parent) {
    if (node.name === "ListItem" || node.name === "FencedCode") return indentMore(view);
  }
  return false;
}

export default function MarkdownEditor({
  labelId,
  value,
  onChange,
  placeholder = "",
  cloze = false,
  autoFocus = false,
  onSubmitShortcut,
  ref,
}: MarkdownEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [activeTool, setActiveTool] = useState(0);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const toast = useAppStore((s) => s.toast);

  useImperativeHandle(ref, () => ({ focus: () => viewRef.current?.focus() }), []);

  const wrapSelection = (before: string, after = before, fallback = "text") => {
    const view = viewRef.current;
    if (!view) return;
    const { from, to } = view.state.selection.main;
    const selected = view.state.sliceDoc(from, to) || fallback;
    const anchor = from + before.length;
    view.dispatch({
      changes: { from, to, insert: before + selected + after },
      selection: { anchor, head: anchor + selected.length },
      scrollIntoView: true,
      userEvent: "input",
    });
    view.focus();
  };

  const insertPrefix = (prefix: string) => {
    const view = viewRef.current;
    if (!view) return;
    const line = view.state.doc.lineAt(view.state.selection.main.head);
    view.dispatch({
      changes: { from: line.from, insert: prefix },
      selection: { anchor: view.state.selection.main.head + prefix.length },
      userEvent: "input",
    });
    view.focus();
  };

  const insertImage = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast("Please choose an image file", "error");
      return;
    }
    try {
      const saved = await saveMediaBlob(file, file.name);
      const view = viewRef.current;
      if (!view) return;
      const label = file.name.replace(/\.[^.]+$/, "").replace(/[[\]\\]/g, "") || "image";
      const { from, to } = view.state.selection.main;
      const textBefore = view.state.sliceDoc(view.state.doc.lineAt(from).from, from).trim();
      // The image gets its own paragraph and typing continues below it
      const insert = `${textBefore ? "\n\n" : ""}![${label}](nascard-media://${saved.id})\n\n`;
      view.dispatch({
        changes: { from, to, insert },
        selection: { anchor: from + insert.length },
        scrollIntoView: true,
        userEvent: "input.paste",
      });
      view.focus();
    } catch {
      toast("Could not add the image", "error");
    }
  };

  // The editor lives outside React, so its handlers read the latest props from here
  const latest = useRef({ value, cloze, placeholder, onChange, onSubmitShortcut, insertImage });
  useEffect(() => {
    latest.current = { value, cloze, placeholder, onChange, onSubmitShortcut, insertImage };
  });

  const [compartment] = useState(() => new Compartment());

  const createState = useCallback(
    (doc: string) => {
      const wrap = (mark: string, fallback: string) => (view: EditorView) => {
        const { from, to } = view.state.selection.main;
        const selected = view.state.sliceDoc(from, to) || fallback;
        const anchor = from + mark.length;
        view.dispatch({
          changes: { from, to, insert: mark + selected + mark },
          selection: { anchor, head: anchor + selected.length },
          userEvent: "input",
        });
        return true;
      };

      return EditorState.create({
        doc,
        extensions: [
          Prec.highest(
            keymap.of([
              {
                key: "Mod-Enter",
                run: () => {
                  latest.current.onSubmitShortcut?.();
                  return true;
                },
              },
              { key: "Mod-b", run: wrap("**", "bold") },
              { key: "Mod-i", run: wrap("*", "italic"), stopPropagation: true },
              { key: "Tab", run: indentInBlock },
            ])
          ),
          history(),
          markdown({ base: markdownLanguage, completeHTMLTags: false }),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          compartment.of([
            livePreview({ cloze: latest.current.cloze }),
            placeholderText(latest.current.placeholder),
          ]),
          EditorView.lineWrapping,
          editorTheme,
          EditorView.contentAttributes.of({
            "aria-labelledby": labelId,
            spellcheck: "true",
            autocapitalize: "sentences",
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) latest.current.onChange(update.state.doc.toString());
          }),
          EditorView.domEventHandlers({
            paste: (event) => {
              const data = event.clipboardData;
              // Office apps add a picture of copied text, so text wins when there is any
              if (!data || data.getData("text/plain").trim()) return false;
              const image =
                Array.from(data.files).find((f) => f.type.startsWith("image/")) ??
                Array.from(data.items)
                  .find((item) => item.type.startsWith("image/"))
                  ?.getAsFile();
              if (!image) return false;
              event.preventDefault();
              void latest.current.insertImage(image);
              return true;
            },
            drop: (event, view) => {
              const image = Array.from(event.dataTransfer?.files ?? []).find((f) =>
                f.type.startsWith("image/")
              );
              if (!image) return false;
              event.preventDefault();
              const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
              if (pos !== null) view.dispatch({ selection: { anchor: pos } });
              void latest.current.insertImage(image);
              return true;
            },
          }),
        ],
      });
    },
    [compartment, labelId]
  );

  useEffect(() => {
    if (!containerRef.current) return;
    const view = new EditorView({
      state: createState(latest.current.value),
      parent: containerRef.current,
    });
    viewRef.current = view;
    if (autoFocus) view.focus();
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- autoFocus only applies on mount
  }, [createState]);

  // Another card was loaded, or the form was cleared: start over with a fresh undo history
  useEffect(() => {
    const view = viewRef.current;
    const normalized = value.replace(/\r\n?/g, "\n");
    if (!view || view.state.doc.toString() === normalized) return;
    view.setState(createState(normalized));
    view.dispatch({
      effects: setEditorFocused.of(view.hasFocus),
      selection: { anchor: view.state.doc.length },
    });
  }, [value, createState]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: compartment.reconfigure([livePreview({ cloze }), placeholderText(placeholder)]),
    });
  }, [cloze, placeholder, compartment]);

  const clozeTool = {
    icon: DataObjectIcon,
    label: "Cloze deletion",
    action: () => wrapSelection("{{c1::", "}}", "answer"),
  };

  const mainTools = [
    ...(cloze ? [clozeTool] : []),
    { icon: FormatBoldIcon, label: "Bold (Ctrl+B)", action: () => wrapSelection("**", "**", "bold") },
    { icon: FormatItalicIcon, label: "Italic (Ctrl+I)", action: () => wrapSelection("*", "*", "italic") },
    { icon: ImageIcon, label: "Add image", action: () => fileInputRef.current?.click() },
  ];

  const moreTools = [
    { icon: FormatListBulletedIcon, label: "Bullet list", action: () => insertPrefix("- ") },
    { icon: FormatListNumberedIcon, label: "Numbered list", action: () => insertPrefix("1. ") },
    { icon: TitleIcon, label: "Heading", action: () => insertPrefix("## ") },
    { icon: FormatQuoteIcon, label: "Quote", action: () => insertPrefix("> ") },
    { icon: CodeIcon, label: "Inline code", action: () => wrapSelection("`", "`", "code") },
    {
      icon: TerminalIcon,
      label: "Code block",
      action: () => wrapSelection("\n```ts\n", "\n```\n", "// code"),
    },
    { icon: FunctionsIcon, label: "Math", action: () => wrapSelection("$", "$", "E = mc^2") },
    { icon: LinkIcon, label: "Link", action: () => wrapSelection("[", "](https://)", "label") },
    {
      icon: ImageIcon,
      label: "Image from URL",
      action: () => wrapSelection("![", "](https://)", "alt"),
    },
    { icon: HorizontalRuleIcon, label: "Divider", action: () => wrapSelection("\n---\n", "", "") },
    ...(cloze ? [] : [clozeTool]),
  ];

  /** One tab stop for all tools, so Tab goes quickly from one text field to the next */
  const toolProps = (index: number) => ({
    tabIndex: index === activeTool ? 0 : -1,
    onFocus: () => setActiveTool(index),
  });
  const moreIndex = mainTools.length;
  const previewIndex = moreIndex + 1;

  const handleToolbarKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = {
      ArrowRight: (activeTool + 1) % (previewIndex + 1),
      ArrowLeft: (activeTool + previewIndex) % (previewIndex + 1),
      Home: 0,
      End: previewIndex,
    }[e.key];
    if (target === undefined) return;
    e.preventDefault();
    e.currentTarget.querySelectorAll("button")[target]?.focus();
  };

  return (
    <div className="flex flex-col overflow-hidden shrink-0 rounded-lg border border-outline bg-card focus-within:outline-2 focus-within:-outline-offset-1 focus-within:outline-primary">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void insertImage(f);
          e.target.value = "";
        }}
      />

      {/* Toolbar */}
      <div
        role="toolbar"
        aria-label="Formatting"
        onKeyDown={handleToolbarKeyDown}
        className="flex items-center justify-between gap-2 px-1.5 pt-1.5"
      >
        <div className="flex items-center">
          {mainTools.map(({ icon: Icon, label, action }, index) => (
            <IconButton
              key={label}
              size="small"
              onClick={action}
              title={label}
              aria-label={label}
              {...toolProps(index)}
            >
              <Icon fontSize="small" />
            </IconButton>
          ))}
          <IconButton
            size="small"
            onClick={(e) => setMenuAnchor(e.currentTarget)}
            title="More formatting"
            aria-label="More formatting"
            aria-haspopup="menu"
            {...toolProps(moreIndex)}
            aria-expanded={menuAnchor !== null}
          >
            <MoreHorizIcon fontSize="small" />
          </IconButton>
        </div>
        <Button
          size="small"
          aria-pressed={showPreview}
          onClick={() => setShowPreview((p) => !p)}
          {...toolProps(previewIndex)}
        >
          {showPreview ? "Hide preview" : "Preview"}
        </Button>
      </div>

      {/* Outside the toolbar, or its arrow keys would also move between the tools */}
      <Menu
        anchorEl={menuAnchor}
        open={menuAnchor !== null}
        onClose={() => setMenuAnchor(null)}
        // The chosen action moves focus to the text field itself
        disableRestoreFocus
      >
        {moreTools.map(({ icon: Icon, label, action }) => (
          <MenuItem
            key={label}
            onClick={() => {
              setMenuAnchor(null);
              setTimeout(action, 0);
            }}
          >
            <ListItemIcon>
              <Icon fontSize="small" />
            </ListItemIcon>
            {label}
          </MenuItem>
        ))}
      </Menu>

      {/* Body */}
      <div
        className={cn(
          "grid flex-1",
          showPreview ? "grid-cols-1 md:grid-cols-2 md:divide-x divide-border" : "grid-cols-1"
        )}
      >
        <div ref={containerRef} className="min-w-0 text-base" />
        {showPreview && (
          <div
            role="region"
            aria-label="Preview"
            // Focusable so the keyboard can scroll it
            tabIndex={0}
            className="max-h-80 overflow-y-auto border-t border-border p-3 md:border-t-0"
          >
            <MarkdownContent content={value} />
          </div>
        )}
      </div>
    </div>
  );
}
