"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import SearchIcon from "@mui/icons-material/Search";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import StarIcon from "@mui/icons-material/Star";
import TuneIcon from "@mui/icons-material/Tune";
import VolumeUpIcon from "@mui/icons-material/VolumeUpOutlined";
import Disclosure from "./Disclosure";
import SelectField from "./SelectField";
import { CardsSkeleton } from "./skeletons";
import { CardStateTag, Tag } from "./common";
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
import { isActivatable, isTypingTarget } from "./logic/handleKeyboard";
import { useAppStore } from "@/store/appStore";
import { confirmAction } from "@/store/confirmStore";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";
import { cn } from "@/lib/utils";

type StateFilter = "all" | "new" | "learning" | "review" | "relearning" | "suspended" | "starred";
type SortField = "createdAt" | "due" | "interval" | "lapses";

const STATE_OPTIONS: Array<{ value: StateFilter; label: string }> = [
  { value: "all", label: "All states" },
  { value: "new", label: "New" },
  { value: "learning", label: "Learning" },
  { value: "review", label: "Review" },
  { value: "relearning", label: "Relearning" },
  { value: "starred", label: "Starred" },
  { value: "suspended", label: "Suspended" },
];

const SORT_OPTIONS = [
  { value: "createdAt-desc", label: "Newest first" },
  { value: "createdAt-asc", label: "Oldest first" },
  { value: "due-asc", label: "Due soonest" },
  { value: "due-desc", label: "Due latest" },
  { value: "interval-desc", label: "Longest interval" },
  { value: "interval-asc", label: "Shortest interval" },
  { value: "lapses-desc", label: "Most lapses" },
  { value: "lapses-asc", label: "Fewest lapses" },
];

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
  const [showFilters, setShowFilters] = useState(false);
  const [moveAnchor, setMoveAnchor] = useState<HTMLElement | null>(null);
  const [bulkAnchor, setBulkAnchor] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setDeckFilter(initialDeckId);
  }, [initialDeckId]);

  const cards = useLiveQuery(async () => {
    if (!profile) return undefined;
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

  /** Moves the real focus along, so the row scrolls into view and screen readers read it */
  const focusRow = useCallback((id: string | undefined) => {
    if (!id) return;
    setFocusedId(id);
    document.getElementById(`card-row-${id}`)?.focus();
  }, []);

  const toggleRow = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const deleteWithConfirm = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const count = `${ids.length} ${ids.length === 1 ? "card" : "cards"}`;
      const confirmed = await confirmAction({
        title: ids.length === 1 ? "Delete card?" : "Delete cards?",
        message: `${count} will be deleted. This cannot be undone.`,
        confirmLabel: ids.length === 1 ? "Delete card" : "Delete cards",
        destructive: true,
      });
      if (!confirmed) return;
      await deleteCards(ids);
      toast(`Deleted ${count}`, "info");
      setSelectedIds(new Set());
    },
    [toast]
  );

  // Page shortcuts. The full list is in AboutDialog.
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
        // The first press steps onto the current row, later ones move on from it
        const isOnRow = document.activeElement?.closest("[data-card-row]");
        focusRow(filteredCards[Math.min(filteredCards.length - 1, isOnRow ? idx + 1 : idx)]?.id);
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        focusRow(filteredCards[Math.max(0, idx - 1)]?.id);
      } else if (e.key === "Home" || e.key === "End") {
        e.preventDefault();
        focusRow(filteredCards.at(e.key === "Home" ? 0 : -1)?.id);
      } else if (e.key.toLowerCase() === "x" && focusedCard) {
        e.preventDefault();
        toggleRow(focusedCard.id);
      } else if (e.key === "Delete" && focusedCard) {
        e.preventDefault();
        void deleteWithConfirm(selectedIds.size > 0 ? Array.from(selectedIds) : [focusedCard.id]);
      } else if (
        ((e.key === "Enter" && !isActivatable(e.target)) || e.key.toLowerCase() === "e") &&
        focusedCard
      ) {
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
    focusRow,
    toggleRow,
    deleteWithConfirm,
    selectedIds,
  ]);

  const activeFilterCount = (stateFilter !== "all" ? 1 : 0) + (tagFilter !== "all" ? 1 : 0);

  const handleRowClick = (id: string) => {
    setFocusedId(id);
    // There is no preview pane on small screens, so go straight to the card
    if (!window.matchMedia("(min-width: 1024px)").matches) openEditCard(id);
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

  const selectedArray = Array.from(selectedIds);

  const handleBulkMove = async (targetDeckId: string) => {
    setMoveAnchor(null);
    if (selectedArray.length === 0) return;
    await moveCards(selectedArray, targetDeckId);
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
    const confirmed = await confirmAction({
      title: "Reset progress?",
      message: `${selectedArray.length} selected card(s) become New again and lose their scheduling.`,
      confirmLabel: "Reset progress",
      destructive: true,
    });
    if (!confirmed) return;
    await resetCardsProgress(selectedArray);
    toast(`Reset ${selectedArray.length} card(s)`, "info");
    setSelectedIds(new Set());
  };

  if (!cards) return <CardsSkeleton />;

  const deckOptions = decks.map((d) => ({ value: d.id, label: d.title }));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">
      <div>
        <Typography variant="h1">Cards</Typography>
        <p className="mt-1 text-sm text-muted-foreground tabular-nums">
          {filteredCards.length === cards.length
            ? `${filteredCards.length} cards`
            : `${filteredCards.length} of ${cards.length} cards`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <TextField
          inputRef={searchInputRef}
          label="Search cards"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && focusedId) {
              e.preventDefault();
              focusRow(focusedId);
            }
          }}
          className="min-w-56 flex-1"
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
        <SelectField
          label="Deck"
          value={deckFilter}
          onChange={setDeckFilter}
          options={[{ value: "all", label: "All decks" }, ...deckOptions]}
          className="w-48"
        />
        <Button
          startIcon={<TuneIcon />}
          aria-expanded={showFilters}
          onClick={() => setShowFilters((f) => !f)}
        >
          {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : "Filters"}
        </Button>
      </div>

      {showFilters && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SelectField
            label="State"
            value={stateFilter}
            onChange={setStateFilter}
            options={STATE_OPTIONS}
          />
          <SelectField
            label="Tag"
            value={tagFilter}
            onChange={setTagFilter}
            options={[
              { value: "all", label: "All tags" },
              ...allTags.map((t) => ({ value: t, label: `#${t}` })),
            ]}
          />
          <SelectField
            label="Sort by"
            value={`${sortField}-${sortAsc ? "asc" : "desc"}`}
            onChange={(v) => {
              const [field, direction] = v.split("-");
              setSortField(field as SortField);
              setSortAsc(direction === "asc");
            }}
            options={SORT_OPTIONS}
          />
        </div>
      )}

      {selectedArray.length > 0 && (
        <div
          role="toolbar"
          aria-label="Actions for selected cards"
          className="flex flex-wrap items-center gap-1 rounded-xl bg-accent px-4 py-2"
        >
          <span className="mr-auto text-sm font-medium tabular-nums">
            {selectedArray.length} selected
          </span>
          <Button aria-haspopup="menu" onClick={(e) => setMoveAnchor(e.currentTarget)}>
            Move
          </Button>
          <Menu
            anchorEl={moveAnchor}
            open={moveAnchor !== null}
            onClose={() => setMoveAnchor(null)}
          >
            {decks.map((d) => (
              <MenuItem key={d.id} onClick={() => void handleBulkMove(d.id)}>
                {d.title}
              </MenuItem>
            ))}
          </Menu>
          <Button color="error" onClick={() => void deleteWithConfirm(selectedArray)}>
            Delete
          </Button>
          <IconButton
            aria-label="More actions for selected cards"
            aria-haspopup="menu"
            onClick={(e) => setBulkAnchor(e.currentTarget)}
          >
            <MoreVertIcon />
          </IconButton>
          <Menu
            anchorEl={bulkAnchor}
            open={bulkAnchor !== null}
            onClose={() => setBulkAnchor(null)}
          >
            {(
              [
                ["Suspend", () => handleBulkSuspend(true)],
                ["Unsuspend", () => handleBulkSuspend(false)],
                ["Reset progress", handleBulkReset],
              ] as const
            ).map(([label, action]) => (
              <MenuItem
                key={label}
                onClick={() => {
                  setBulkAnchor(null);
                  setTimeout(() => void action(), 0);
                }}
              >
                {label}
              </MenuItem>
            ))}
          </Menu>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <TableContainer component={Paper} variant="outlined">
          <Table className="table-fixed">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" className="w-14">
                  <Checkbox
                    size="small"
                    checked={allVisibleSelected}
                    indeterminate={selectedArray.length > 0 && !allVisibleSelected}
                    onChange={toggleSelectAll}
                    slotProps={{ input: { "aria-label": "Select all cards" } }}
                  />
                </TableCell>
                <TableCell>Card</TableCell>
                <TableCell className="w-28" align="right">
                  Due
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredCards.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} align="center" className="py-12 text-muted-foreground">
                    {cards.length === 0 ? "No cards yet." : "No cards match your filters."}
                  </TableCell>
                </TableRow>
              ) : (
                filteredCards.map((card) => {
                  const preview = stripMarkdownPreview(card.question);
                  return (
                    <TableRow
                      key={card.id}
                      id={`card-row-${card.id}`}
                      data-card-row=""
                      // One tab stop for the whole table; arrow keys move between rows
                      tabIndex={focusedId === card.id ? 0 : -1}
                      onFocus={() => setFocusedId(card.id)}
                      onClick={() => handleRowClick(card.id)}
                      onDoubleClick={() => openEditCard(card.id)}
                      className={cn(
                        "cursor-pointer transition-colors focus-visible:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
                        focusedId === card.id ? "lg:bg-accent" : "hover:bg-muted",
                        card.suspended && "opacity-60"
                      )}
                    >
                      <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          size="small"
                          tabIndex={focusedId === card.id ? 0 : -1}
                          checked={selectedIds.has(card.id)}
                          onChange={() => toggleRow(card.id)}
                          slotProps={{ input: { "aria-label": `Select card ${preview}` } }}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-medium">{preview}</span>
                          {card.isStarred && (
                            <StarIcon
                              fontSize="small"
                              className="shrink-0 text-hard"
                              titleAccess="Starred"
                            />
                          )}
                        </div>
                        {deckFilter === "all" && (
                          <div className="truncate text-xs text-muted-foreground">
                            {deckNameMap.get(card.deckId) ?? "—"}
                          </div>
                        )}
                      </TableCell>
                      <TableCell align="right" className="text-muted-foreground tabular-nums">
                        {card.suspended ? "Suspended" : formatDueRelative(card)}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>

        {/* Side-pane Live Preview */}
        <Paper
          component="aside"
          variant="outlined"
          aria-label="Card preview"
          className="sticky top-4 hidden flex-col gap-5 p-5 lg:flex"
        >
          {!focusedCard ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Select a card to preview it here.
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <CardStateTag state={focusedCard.state} suspended={focusedCard.suspended} />
                  <span className="truncate text-muted-foreground">
                    {deckNameMap.get(focusedCard.deckId) ?? ""}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {isTtsSupported() && (
                    <IconButton
                      size="small"
                      onClick={() => speakText(focusedCard.question)}
                      title="Read aloud"
                      aria-label="Read aloud"
                    >
                      <VolumeUpIcon fontSize="small" />
                    </IconButton>
                  )}
                  <IconButton
                    size="small"
                    onClick={() =>
                      void updateCard(focusedCard.id, { isStarred: !focusedCard.isStarred })
                    }
                    title="Star card"
                    aria-label="Star card"
                    aria-pressed={focusedCard.isStarred}
                  >
                    {focusedCard.isStarred ? (
                      <StarIcon fontSize="small" className="text-hard" />
                    ) : (
                      <StarBorderIcon fontSize="small" />
                    )}
                  </IconButton>
                  <Button
                    size="small"
                    variant="tonal"
                    onClick={() => openEditCard(focusedCard.id)}
                  >
                    Edit
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-3 text-sm">
                <div>
                  <div className="mb-1 text-xs font-medium text-muted-foreground">Front</div>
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
                  <div className="mb-1 text-xs font-medium text-muted-foreground">Back</div>
                  <MarkdownContent
                    content={
                      focusedCard.cardType === "cloze"
                        ? renderClozeText(focusedCard.question, focusedCard.clozeIndex ?? 1, "back")
                        : focusedCard.answer
                    }
                  />
                </div>
              </div>

              {focusedCard.tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {focusedCard.tags.map((t) => (
                    <Tag key={t}>#{t}</Tag>
                  ))}
                </div>
              )}

              <Disclosure label="Scheduling details">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-muted p-3 text-xs tabular-nums">
                  {(
                    [
                      ["Due", formatDueRelative(focusedCard)],
                      ["Interval", formatIntervalDays(focusedCard.interval)],
                      ["Ease", `${Math.round(focusedCard.easeFactor * 100)}%`],
                      ["Lapses", String(focusedCard.lapses)],
                      ["Stability", focusedCard.stability !== undefined && `${focusedCard.stability}d`],
                      [
                        "Difficulty",
                        focusedCard.difficulty !== undefined && `${focusedCard.difficulty}/10`,
                      ],
                    ] as const
                  ).map(
                    ([label, value]) =>
                      value !== false && (
                        <div key={label} className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">{label}</dt>
                          <dd className="font-medium">{value}</dd>
                        </div>
                      )
                  )}
                </dl>
              </Disclosure>
            </>
          )}
        </Paper>
      </div>
    </div>
  );
}
