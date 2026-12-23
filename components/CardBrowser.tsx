"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Ban,
  CheckCircle,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Volume2,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import MarkdownContent from "./MarkdownContent";
import OcclusionCardView from "./OcclusionCardView";
import AudioAttachmentPlayer from "./AudioAttachmentPlayer";
import {
  db,
  deleteCards,
  moveCards,
  resetCardsProgress,
  setCardsSuspended,
  updateCard,
} from "@/lib/db/database";
import { formatDueRelative, formatIntervalDays } from "@/lib/srs/sm2";
import { renderClozeText, stripClozeSyntax } from "@/lib/srs/cloze";
import { isTtsSupported, speakText } from "@/lib/media/tts";
import { isTypingTarget } from "./logic/handleKeyboard";
import { useAppStore } from "@/store/appStore";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";
import { cn } from "@/lib/utils";

type StateFilter = "all" | "new" | "learning" | "review" | "relearning" | "suspended" | "starred";
type SortField = "createdAt" | "due" | "interval" | "easeFactor" | "lapses";

function stripMarkdownPreview(text: string): string {
  return stripClozeSyntax(text)
    .replace(/```[\s\S]*?```/g, "[code]")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "[image]")
    .replace(/[#*_`>~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export default function CardBrowser() {
  const searchParams = useSearchParams();
  const initialDeckId = searchParams.get("deckId") ?? "all";

  const profile = useActiveProfile();
  const decks = useProfileDecks(profile?.id);
  const openAddCard = useAppStore((s) => s.openAddCard);
  const openEditCard = useAppStore((s) => s.openEditCard);
  const isCardDialogOpen = useAppStore((s) => s.isCardDialogOpen);
  const isCommandPaletteOpen = useAppStore((s) => s.isCommandPaletteOpen);
  const toast = useAppStore((s) => s.toast);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [deckFilter, setDeckFilter] = useState(initialDeckId);
  const [stateFilter, setStateFilter] = useState<StateFilter>("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [sortField, setSortField] = useState<SortField>("createdAt");
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [moveTargetId, setMoveTargetId] = useState("");

  useEffect(() => {
    setDeckFilter(initialDeckId);
  }, [initialDeckId]);

  const cards = useLiveQuery(async () => {
    if (!profile) return [];
    return db.cards.where("profileId").equals(profile.id).toArray();
  }, [profile]);

  const deckNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of decks) map.set(d.id, d.title);
    return map;
  }, [decks]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const c of cards ?? []) {
      for (const t of c.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [cards]);

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (cards ?? []).filter((c) => {
      if (deckFilter !== "all" && c.deckId !== deckFilter) return false;
      if (stateFilter === "suspended" && !c.suspended) return false;
      if (stateFilter === "starred" && !c.isStarred) return false;
      if (
        stateFilter !== "all" &&
        stateFilter !== "suspended" &&
        stateFilter !== "starred" &&
        c.state !== stateFilter
      ) {
        return false;
      }
      if (tagFilter !== "all" && !c.tags.includes(tagFilter)) return false;
      if (q) {
        const hay = `${c.question} ${c.answer} ${c.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const av = a[sortField];
      const bv = b[sortField];
      return sortAsc ? av - bv : bv - av;
    });
    return list;
  }, [cards, deckFilter, stateFilter, tagFilter, query, sortField, sortAsc]);

  // Keep focused card pointing to a visible row
  useEffect(() => {
    if (filteredCards.length === 0) {
      setFocusedId(null);
      return;
    }
    if (!focusedId || !filteredCards.some((c) => c.id === focusedId)) {
      setFocusedId(filteredCards[0].id);
    }
  }, [filteredCards, focusedId]);

  const focusedCard = useMemo(
    () => filteredCards.find((c) => c.id === focusedId) ?? null,
    [filteredCards, focusedId]
  );

  // Keyboard-driven browser navigation (j/k/ArrowUp/ArrowDown, Enter/e edit, s suspend, * star, / search)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isCardDialogOpen || isCommandPaletteOpen || isTypingTarget(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (filteredCards.length === 0) return;

      const idx = Math.max(
        0,
        filteredCards.findIndex((c) => c.id === focusedId)
      );

      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        const next = filteredCards[Math.min(filteredCards.length - 1, idx + 1)];
        if (next) setFocusedId(next.id);
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        const prev = filteredCards[Math.max(0, idx - 1)];
        if (prev) setFocusedId(prev.id);
      } else if ((e.key === "Enter" || e.key.toLowerCase() === "e") && focusedCard) {
        e.preventDefault();
        openEditCard(focusedCard.id);
      } else if (e.key.toLowerCase() === "s" && focusedCard) {
        e.preventDefault();
        void updateCard(focusedCard.id, { suspended: !focusedCard.suspended });
        toast(focusedCard.suspended ? "Unsuspended card" : "Suspended card", "info");
      } else if (e.key === "*" && focusedCard) {
        e.preventDefault();
        void updateCard(focusedCard.id, { isStarred: !focusedCard.isStarred });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isCardDialogOpen,
    isCommandPaletteOpen,
    filteredCards,
    focusedId,
    focusedCard,
    openEditCard,
    toast,
  ]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((a) => !a);
    } else {
      setSortField(field);
      setSortAsc(field === "due");
    }
  };

  const allVisibleSelected =
    filteredCards.length > 0 && filteredCards.every((c) => selectedIds.has(c.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredCards.map((c) => c.id)));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedArray = Array.from(selectedIds);

  const handleBulkMove = async () => {
    if (!moveTargetId || selectedArray.length === 0) return;
    await moveCards(selectedArray, moveTargetId);
    toast(`Moved ${selectedArray.length} card(s)`, "success");
    setSelectedIds(new Set());
  };

  const handleBulkSuspend = async (suspended: boolean) => {
    if (selectedArray.length === 0) return;
    await setCardsSuspended(selectedArray, suspended);
    toast(
      `${suspended ? "Suspended" : "Unsuspended"} ${selectedArray.length} card(s)`,
      "info"
    );
    setSelectedIds(new Set());
  };

  const handleBulkReset = async () => {
    if (selectedArray.length === 0) return;
    if (!window.confirm(`Reset progress for ${selectedArray.length} selected card(s)?`)) return;
    await resetCardsProgress(selectedArray);
    toast(`Reset ${selectedArray.length} card(s)`, "info");
    setSelectedIds(new Set());
  };

  const handleBulkDelete = async () => {
    if (selectedArray.length === 0) return;
    if (!window.confirm(`Delete ${selectedArray.length} selected card(s)?`)) return;
    await deleteCards(selectedArray);
    toast(`Deleted ${selectedArray.length} card(s)`, "info");
    setSelectedIds(new Set());
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">Card Browser</h1>
          <p className="text-xs text-muted-foreground">
            {filteredCards.length} of {(cards ?? []).length} cards shown ·{" "}
            <span className="hidden sm:inline">
              <kbd className="rounded border border-border px-1 font-mono">j</kbd>/
              <kbd className="rounded border border-border px-1 font-mono">k</kbd> move ·{" "}
              <kbd className="rounded border border-border px-1 font-mono">Enter</kbd> edit ·{" "}
              <kbd className="rounded border border-border px-1 font-mono">s</kbd> suspend ·{" "}
              <kbd className="rounded border border-border px-1 font-mono">/</kbd> search
            </span>
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => openAddCard(deckFilter !== "all" ? deckFilter : null)}
        >
          <Plus className="size-4" /> Add Card
        </Button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input
            ref={searchInputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search front, back, or tag… (/)"
            className="pl-8"
          />
        </div>

        <Select value={deckFilter} onValueChange={setDeckFilter}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="All decks" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All decks</SelectItem>
            {decks.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={stateFilter} onValueChange={(v) => setStateFilter(v as StateFilter)}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="All states" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All states</SelectItem>
            <SelectItem value="new">New</SelectItem>
            <SelectItem value="learning">Learning</SelectItem>
            <SelectItem value="review">Review</SelectItem>
            <SelectItem value="relearning">Relearning</SelectItem>
            <SelectItem value="starred">Starred</SelectItem>
            <SelectItem value="suspended">Suspended</SelectItem>
          </SelectContent>
        </Select>

        <Select value={tagFilter} onValueChange={setTagFilter}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="All tags" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All tags</SelectItem>
            {allTags.map((t) => (
              <SelectItem key={t} value={t}>
                #{t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Bulk actions bar */}
      {selectedArray.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs">
          <span className="font-semibold">{selectedArray.length} selected</span>
          <div className="flex items-center gap-1.5">
            <Select value={moveTargetId} onValueChange={setMoveTargetId}>
              <SelectTrigger size="sm" className="w-36 bg-card">
                <SelectValue placeholder="Move to deck…" />
              </SelectTrigger>
              <SelectContent>
                {decks.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="outline"
              disabled={!moveTargetId}
              onClick={() => void handleBulkMove()}
            >
              Move
            </Button>
          </div>
          <Button size="sm" variant="outline" onClick={() => void handleBulkSuspend(true)}>
            <Ban className="size-3.5" /> Suspend
          </Button>
          <Button size="sm" variant="outline" onClick={() => void handleBulkSuspend(false)}>
            <CheckCircle className="size-3.5" /> Unsuspend
          </Button>
          <Button size="sm" variant="outline" onClick={() => void handleBulkReset()}>
            <RotateCcw className="size-3.5" /> Reset
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="text-destructive hover:text-destructive"
            onClick={() => void handleBulkDelete()}
          >
            <Trash2 className="size-3.5" /> Delete
          </Button>
        </div>
      )}

      {/* Split Layout: Table + Live Side Preview */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-xs lg:col-span-2">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="w-9 px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all cards"
                  />
                </th>
                <th className="w-7 px-1 py-2.5" />
                <th className="px-3 py-2.5">Front</th>
                <th className="px-3 py-2.5">Deck</th>
                <th className="px-3 py-2.5">State</th>
                <th
                  className="cursor-pointer px-3 py-2.5 hover:text-foreground"
                  onClick={() => toggleSort("due")}
                >
                  Due {sortField === "due" ? (sortAsc ? "↑" : "↓") : ""}
                </th>
                <th
                  className="cursor-pointer px-3 py-2.5 hover:text-foreground"
                  onClick={() => toggleSort("interval")}
                >
                  Interval {sortField === "interval" ? (sortAsc ? "↑" : "↓") : ""}
                </th>
                <th
                  className="cursor-pointer px-3 py-2.5 hover:text-foreground"
                  onClick={() => toggleSort("lapses")}
                >
                  Lapses {sortField === "lapses" ? (sortAsc ? "↑" : "↓") : ""}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredCards.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-muted-foreground">
                    No cards match your filters.
                  </td>
                </tr>
              ) : (
                filteredCards.map((card) => {
                  const isFocused = focusedId === card.id;
                  return (
                    <tr
                      key={card.id}
                      onClick={() => setFocusedId(card.id)}
                      onDoubleClick={() => openEditCard(card.id)}
                      className={cn(
                        "cursor-pointer border-b border-border last:border-0 transition-colors",
                        isFocused ? "bg-accent/70" : "hover:bg-muted/40",
                        card.suspended && "opacity-60"
                      )}
                    >
                      <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(card.id)}
                          onChange={() => toggleRow(card.id)}
                          aria-label={`Select card ${stripMarkdownPreview(card.question)}`}
                        />
                      </td>
                      <td className="px-1 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => void updateCard(card.id, { isStarred: !card.isStarred })}
                          className={cn(
                            "cursor-pointer text-muted-foreground/40 hover:text-amber-500",
                            card.isStarred && "text-amber-500"
                          )}
                          aria-label="Toggle star"
                        >
                          <Star className={cn("size-3.5", card.isStarred && "fill-current")} />
                        </button>
                      </td>
                      <td className="max-w-[260px] px-3 py-2.5">
                        <div className="truncate font-medium text-foreground">
                          {stripMarkdownPreview(card.question)}
                        </div>
                        {card.tags.length > 0 && (
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {card.tags.slice(0, 3).map((t) => (
                              <span
                                key={t}
                                className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground"
                              >
                                #{t}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-muted-foreground">
                        {deckNameMap.get(card.deckId) ?? "—"}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5 text-[11px] font-medium capitalize",
                            card.suspended
                              ? "bg-muted text-muted-foreground"
                              : card.state === "new"
                                ? "bg-blue-500/15 text-count-new"
                                : card.state === "review"
                                  ? "bg-emerald-500/15 text-count-due"
                                  : "bg-amber-500/15 text-count-learn"
                          )}
                        >
                          {card.suspended ? "suspended" : card.state}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs tabular-nums text-muted-foreground">
                        {formatDueRelative(card)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs tabular-nums">
                        {formatIntervalDays(card.interval)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs tabular-nums">
                        {card.lapses}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Side-pane Live Preview */}
        <aside className="hidden lg:flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs h-fit sticky top-4">
          {!focusedCard ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Select a card to preview it here.
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="rounded bg-muted px-1.5 py-0.5 font-medium capitalize">
                    {focusedCard.cardType ?? "basic"}
                  </span>
                  <span className="text-muted-foreground truncate max-w-[140px]">
                    {deckNameMap.get(focusedCard.deckId) ?? ""}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {isTtsSupported() && (
                    <button
                      type="button"
                      onClick={() => speakText(focusedCard.question)}
                      title="Read aloud"
                      className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                    >
                      <Volume2 className="size-3.5" />
                    </button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() => openEditCard(focusedCard.id)}
                  >
                    <Pencil className="size-3" /> Edit
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-3 text-sm">
                <div>
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Front
                  </div>
                  <MarkdownContent
                    content={
                      focusedCard.cardType === "cloze"
                        ? renderClozeText(focusedCard.question, focusedCard.clozeIndex ?? 1, "front")
                        : focusedCard.question
                    }
                  />
                </div>

                {focusedCard.audioMediaId && (
                  <AudioAttachmentPlayer mediaId={focusedCard.audioMediaId} />
                )}

                {focusedCard.cardType === "occlusion" && focusedCard.occlusion && (
                  <OcclusionCardView occlusion={focusedCard.occlusion} revealed={true} />
                )}

                <div className="border-t border-border pt-3">
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Back
                  </div>
                  <MarkdownContent
                    content={
                      focusedCard.cardType === "cloze"
                        ? renderClozeText(focusedCard.question, focusedCard.clozeIndex ?? 1, "back")
                        : focusedCard.answer
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-border pt-3 text-xs text-muted-foreground tabular-nums">
                <div>Due: <strong className="text-foreground">{formatDueRelative(focusedCard)}</strong></div>
                <div>Interval: <strong className="text-foreground">{formatIntervalDays(focusedCard.interval)}</strong></div>
                <div>Ease: <strong className="text-foreground">{Math.round(focusedCard.easeFactor * 100)}%</strong></div>
                <div>Lapses: <strong className="text-foreground">{focusedCard.lapses}</strong></div>
                {focusedCard.stability !== undefined && (
                  <div>Stability: <strong className="text-foreground">{focusedCard.stability}d</strong></div>
                )}
                {focusedCard.difficulty !== undefined && (
                  <div>Difficulty: <strong className="text-foreground">{focusedCard.difficulty}/10</strong></div>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
