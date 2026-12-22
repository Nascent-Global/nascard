"use client";

import { useState } from "react";
import Link from "next/link";
import {
  MoreHorizontal,
  Play,
  Plus,
  Search,
  Settings2,
  Trash2,
  Download,
  RotateCcw,
} from "lucide-react";
import type { DeckCounts } from "@/lib/db/types";
import { cn } from "@/lib/utils";

interface DeckRowProps {
  id: string;
  title: string;
  description: string;
  counts: DeckCounts;
  onAddCard: () => void;
  onSettings: () => void;
  onExportCsv: () => void;
  onReset: () => void;
  onDelete: () => void;
}

export default function Deck({
  id,
  title,
  description,
  counts,
  onAddCard,
  onSettings,
  onExportCsv,
  onReset,
  onDelete,
}: DeckRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="group relative flex items-center justify-between gap-2 border-b border-border px-4 py-3 last:border-0 hover:bg-muted/50 transition-colors">
      <Link
        href={`/study?deckId=${encodeURIComponent(id)}`}
        className="flex min-w-0 flex-1 flex-col"
      >
        <span className="truncate font-medium text-foreground group-hover:text-primary">
          {title}
        </span>
        {description && (
          <span className="truncate text-xs text-muted-foreground">{description}</span>
        )}
      </Link>

      <div className="flex shrink-0 items-center gap-2 sm:gap-4 tabular-nums text-sm font-medium">
        <span
          className={cn(
            "w-9 text-center",
            counts.newCount > 0 ? "text-count-new" : "text-muted-foreground/40"
          )}
          title="New cards remaining today"
        >
          {counts.newCount}
        </span>
        <span
          className={cn(
            "w-11 text-center",
            counts.learnCount > 0 ? "text-count-learn" : "text-muted-foreground/40"
          )}
          title="Learning / relearning cards"
        >
          {counts.learnCount}
        </span>
        <span
          className={cn(
            "w-9 text-center",
            counts.dueCount > 0 ? "text-count-due" : "text-muted-foreground/40"
          )}
          title="Due review cards"
        >
          {counts.dueCount}
        </span>
        <span
          className="hidden w-11 text-center text-xs text-muted-foreground sm:inline"
          title="Total cards in deck"
        >
          {counts.totalCount}
        </span>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            onBlur={() => setTimeout(() => setMenuOpen(false), 150)}
            aria-label={`Actions for ${title}`}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
          >
            <MoreHorizontal className="size-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-9 z-30 w-44 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg">
              <Link
                href={`/study?deckId=${encodeURIComponent(id)}`}
                className="flex items-center gap-2 rounded px-2.5 py-1.5 text-xs hover:bg-accent"
              >
                <Play className="size-3.5" /> Study Now
              </Link>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setMenuOpen(false);
                  onAddCard();
                }}
                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-accent cursor-pointer"
              >
                <Plus className="size-3.5" /> Add Card
              </button>
              <Link
                href={`/browse?deckId=${encodeURIComponent(id)}`}
                className="flex items-center gap-2 rounded px-2.5 py-1.5 text-xs hover:bg-accent"
              >
                <Search className="size-3.5" /> Browse Cards
              </Link>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setMenuOpen(false);
                  onSettings();
                }}
                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-accent cursor-pointer"
              >
                <Settings2 className="size-3.5" /> Deck Options
              </button>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setMenuOpen(false);
                  onExportCsv();
                }}
                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-accent cursor-pointer"
              >
                <Download className="size-3.5" /> Export CSV
              </button>
              <div className="my-1 border-t border-border" />
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setMenuOpen(false);
                  onReset();
                }}
                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-accent cursor-pointer"
              >
                <RotateCcw className="size-3.5" /> Reset Progress
              </button>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setMenuOpen(false);
                  onDelete();
                }}
                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs text-destructive hover:bg-destructive/10 cursor-pointer"
              >
                <Trash2 className="size-3.5" /> Delete Deck
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
