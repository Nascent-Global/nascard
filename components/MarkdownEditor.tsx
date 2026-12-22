"use client";

import { useRef, useState } from "react";
import {
  Bold,
  Code,
  FileCode2,
  Heading2,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  Sigma,
} from "lucide-react";
import MarkdownContent from "./MarkdownContent";
import { cn } from "@/lib/utils";

type EditorMode = "write" | "split" | "preview";

interface MarkdownEditorProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minHeightClass?: string;
  defaultMode?: EditorMode;
  autoFocus?: boolean;
  onSubmitShortcut?: () => void;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
}

export default function MarkdownEditor({
  id,
  value,
  onChange,
  placeholder = "Write Markdown… supports **bold**, `code`, tables, and $math$",
  minHeightClass = "min-h-[160px]",
  defaultMode = "split",
  autoFocus = false,
  onSubmitShortcut,
  inputRef,
}: MarkdownEditorProps) {
  const internalRef = useRef<HTMLTextAreaElement>(null);
  const textareaRef = inputRef ?? internalRef;
  const [mode, setMode] = useState<EditorMode>(defaultMode);

  const wrapSelection = (before: string, after = before, fallback = "text") => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || fallback;
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const insertPrefix = (prefix: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const next = value.slice(0, lineStart) + prefix + value.slice(lineStart);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const isCtrl = e.ctrlKey || e.metaKey;
    if (isCtrl && e.key === "Enter" && onSubmitShortcut) {
      e.preventDefault();
      onSubmitShortcut();
      return;
    }
    if (isCtrl && e.key.toLowerCase() === "b") {
      e.preventDefault();
      wrapSelection("**", "**", "bold");
      return;
    }
    if (isCtrl && e.key.toLowerCase() === "i") {
      e.preventDefault();
      wrapSelection("*", "*", "italic");
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = value.slice(0, start) + "  " + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        el.setSelectionRange(start + 2, start + 2);
      });
    }
  };

  const tools = [
    { icon: Bold, label: "Bold (Ctrl+B)", action: () => wrapSelection("**", "**", "bold") },
    { icon: Italic, label: "Italic (Ctrl+I)", action: () => wrapSelection("*", "*", "italic") },
    { icon: Heading2, label: "Heading", action: () => insertPrefix("## ") },
    { icon: Code, label: "Inline code", action: () => wrapSelection("`", "`", "code") },
    {
      icon: FileCode2,
      label: "Code block",
      action: () => wrapSelection("\n```ts\n", "\n```\n", "// code"),
    },
    {
      icon: Sigma,
      label: "Math ($...$)",
      action: () => wrapSelection("$", "$", "E = mc^2"),
    },
    { icon: List, label: "Bullet list", action: () => insertPrefix("- ") },
    { icon: ListOrdered, label: "Numbered list", action: () => insertPrefix("1. ") },
    { icon: Quote, label: "Quote", action: () => insertPrefix("> ") },
    { icon: LinkIcon, label: "Link", action: () => wrapSelection("[", "](https://)", "label") },
    {
      icon: ImageIcon,
      label: "Image URL",
      action: () => wrapSelection("![", "](https://)", "alt"),
    },
    { icon: Minus, label: "Divider", action: () => wrapSelection("\n---\n", "", "") },
  ];

  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-input bg-card">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/50 px-2 py-1.5">
        <div className="flex flex-wrap items-center gap-0.5">
          {tools.map(({ icon: Icon, label, action }) => (
            <button
              key={label}
              type="button"
              onClick={action}
              title={label}
              aria-label={label}
              className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer transition-colors"
            >
              <Icon className="size-3.5" />
            </button>
          ))}
        </div>

        <div className="flex items-center rounded-md border border-border bg-background p-0.5 text-xs">
          {(["write", "split", "preview"] as EditorMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn(
                "rounded px-2 py-0.5 capitalize cursor-pointer transition-colors",
                mode === m
                  ? "bg-primary text-primary-foreground font-medium"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div
        className={cn(
          "grid flex-1",
          mode === "split" ? "grid-cols-1 md:grid-cols-2 md:divide-x divide-border" : "grid-cols-1"
        )}
      >
        {(mode === "write" || mode === "split") && (
          <textarea
            id={id}
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            autoFocus={autoFocus}
            className={cn(
              "w-full resize-none bg-card p-3 font-mono text-sm leading-relaxed text-card-foreground placeholder:text-muted-foreground focus:outline-none",
              minHeightClass
            )}
          />
        )}
        {(mode === "preview" || mode === "split") && (
          <div
            className={cn(
              "overflow-y-auto bg-card/60 p-3 text-sm border-t border-border md:border-t-0",
              minHeightClass
            )}
          >
            <MarkdownContent content={value} />
          </div>
        )}
      </div>
    </div>
  );
}
