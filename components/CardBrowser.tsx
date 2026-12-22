"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Ban,
  CheckCircle,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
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
import {
  db,
  deleteCards,
  moveCards,
  resetCardsProgress,
  setCardsSuspended,
  updateCard,
} from "@/lib/db/database";
import { formatDueRelative, formatIntervalDays } from "@/lib/srs/sm2";
import { stripClozeSyntax } from "@/lib/srs/cloze";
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
  const toast = useAppStore((s) => s.toast);

  const [query, setQuery] = useState("");
  const [deckFilter, setDeckFilter] = useState(initialDeckId);
  const [stateFilter, setStateFilter] = useState<StateFilter>("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [sortField, setSortField] = useState<SortField>("createdAt");
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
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
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">Card Browser</h1>
          <p className="text-xs text-muted-foreground">
            {filteredCards.length} of {(cards ?? []).length} cards shown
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
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search front, back, or tag…"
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

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-xs">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="w-10 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAll}
                  aria-label="Select all cards"
                />
              </th>
              <th className="w-8 px-1 py-2.5" />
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
                onClick={() => toggleSort("easeFactor")}
              >
                Ease {sortField === "easeFactor" ? (sortAsc ? "↑" : "↓") : ""}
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
                <td colSpan={9} className="px-4 py-12 text-center text-sm text-muted-foreground">
                  No cards match your filters.
                </td>
              </tr>
            ) : (
              filteredCards.map((card) => (
                <tr
                  key={card.id}
                  className={cn(
                    "border-b border-border last:border-0 hover:bg-muted/40 transition-colors",
                    card.suspended && "opacity-60"
                  )}
                >
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(card.id)}
                      onChange={() => toggleRow(card.id)}
                      aria-label={`Select card ${stripMarkdownPreview(card.question)}`}
                    />
                  </td>
                  <td className="px-1 py-2.5">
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
                  <td
                    onClick={() => openEditCard(card.id)}
                    className="max-w-[300px] cursor-pointer px-3 py-2.5"
                  >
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
                    {Math.round(card.easeFactor * 100)}%
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-xs tabular-nums">
                    {card.lapses}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
