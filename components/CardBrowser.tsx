"use client";

import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import { defaultRangeExtractor, useVirtualizer, type Range } from "@tanstack/react-virtual";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import CloseIcon from "@mui/icons-material/Close";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import SearchIcon from "@mui/icons-material/Search";
import StarIcon from "@mui/icons-material/Star";
import TuneIcon from "@mui/icons-material/Tune";
import BrowseFilters, {
  matchesState,
  stateFilterLabel,
  type StateFilter,
} from "./BrowseFilters";
import CardDetails from "./CardDetails";
import SelectField from "./SelectField";
import { CardsSkeleton } from "./skeletons";
import {
  deleteCards,
  moveCards,
  resetCardsProgress,
  setCardsSuspended,
  updateCard,
} from "@/lib/db/database";
import { formatDueRelative, getStudyDayStart, DAY_MS } from "@/lib/srs/sm2";
import { getDeckAndDescendantIds, getDeckLeafName, isDeckOrDescendantTitle } from "@/lib/srs/deckTree";
import { stripClozeSyntax } from "@/lib/srs/cloze";
import { isActivatable, isTypingTarget } from "./logic/handleKeyboard";
import { useAppStore } from "@/store/appStore";
import { confirmAction } from "@/store/confirmStore";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";
import { useProfileRows } from "./logic/useProfileRows";
import type { Card } from "@/lib/db/types";
import { cn } from "@/lib/utils";

type SortField = "createdAt" | "due" | "interval" | "lapses";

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

/** In px at normal zoom */
const ROW_HEIGHT = 56;

function stripMarkdownPreview(text: string): string {
  return stripClozeSyntax(text)
    .replace(/```[\s\S]*?```/g, "[code]")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "[image]")
    .replace(/[#*_`>~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Remembers the text made from a card. A changed card is a new object, so it is never outdated. */
function perCard(create: (card: Card) => string): (card: Card) => string {
  const known = new WeakMap<Card, string>();
  return (card) => {
    let text = known.get(card);
    if (text === undefined) {
      text = create(card);
      known.set(card, text);
    }
    return text;
  };
}

const previewOf = perCard((card) => stripMarkdownPreview(card.question));
const searchTextOf = perCard((card) =>
  `${card.question} ${card.answer} ${card.tags.join(" ")}`.toLowerCase(),
);

interface CardRowProps {
  card: Card;
  deckTitle: string;
  index: number;
  height: number;
  top: number;
  isCurrent: boolean;
  isSelected: boolean;
  onFocus: (id: string) => void;
  onClick: (id: string) => void;
  onEdit: (id: string) => void;
  onToggle: (id: string) => void;
}

const CardRow = memo(function CardRow({
  card,
  deckTitle,
  index,
  height,
  top,
  isCurrent,
  isSelected,
  onFocus,
  onClick,
  onEdit,
  onToggle,
}: CardRowProps) {
  const preview = previewOf(card);
  return (
    <div
      id={`card-row-${card.id}`}
      data-card-row=""
      role="row"
      aria-rowindex={index + 2}
      aria-selected={isSelected}
      // One tab stop for the whole list; arrow keys move between rows
      tabIndex={isCurrent ? 0 : -1}
      onFocus={() => onFocus(card.id)}
      onClick={() => onClick(card.id)}
      onDoubleClick={() => onEdit(card.id)}
      style={{ height, transform: `translateY(${top}px)` }}
      className={cn(
        "absolute inset-x-0 top-0 flex cursor-pointer items-center gap-2 border-b border-border pr-5 pl-2 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:pl-3",
        isCurrent ? "lg:bg-selected" : "hover:bg-muted",
      )}
    >
      <span role="gridcell" onClick={(e) => e.stopPropagation()}>
        <Checkbox
          size="small"
          tabIndex={isCurrent ? 0 : -1}
          checked={isSelected}
          onChange={() => onToggle(card.id)}
          slotProps={{ input: { "aria-label": `Select card ${preview}` } }}
        />
      </span>
      <div role="gridcell" className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              "truncate font-medium",
              card.suspended && "text-muted-foreground",
            )}
          >
            {preview}
          </span>
          {card.isStarred && (
            <StarIcon
              className="shrink-0 text-base text-hard"
              titleAccess="Starred"
            />
          )}
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {deckTitle}
        </div>
      </div>
      <span
        role="gridcell"
        className="shrink-0 text-right text-xs text-muted-foreground tabular-nums"
      >
        {card.suspended ? "Suspended" : formatDueRelative(card)}
      </span>
    </div>
  );
});

/** With `rootDeckId` it only shows that deck and its subdecks, as a section of another page. */
export default function CardBrowser({ rootDeckId }: { rootDeckId?: string }) {
  const searchParams = useSearchParams();
  const linkedDeckId = searchParams.get("deckId");

  const profile = useActiveProfile();
  const allDecks = useProfileDecks(profile?.id);
  const decks = useMemo(() => {
    if (!rootDeckId) return allDecks;
    const ids = new Set(getDeckAndDescendantIds(allDecks, rootDeckId));
    return allDecks.filter((d) => ids.has(d.id));
  }, [allDecks, rootDeckId]);
  const openEditCard = useAppStore((s) => s.openEditCard);
  const isCardDialogOpen = useAppStore((s) => s.isCardDialogOpen);
  const isCommandPaletteOpen = useAppStore((s) => s.isCommandPaletteOpen);
  const toast = useAppStore((s) => s.toast);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const filtersButtonRef = useRef<HTMLButtonElement>(null);

  const [query, setQuery] = useState("");
  /** Undefined follows the link that opened the page; null is every deck */
  const [pickedDeckPath, setPickedDeckPath] = useState<string | null | undefined>(undefined);
  const [stateFilter, setStateFilter] = useState<StateFilter>("all");
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [sortField, setSortField] = useState<SortField>("createdAt");
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const [showFilters, setShowFilters] = useState(false);
  const [moveAnchor, setMoveAnchor] = useState<HTMLElement | null>(null);
  const [bulkAnchor, setBulkAnchor] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setPickedDeckPath(undefined);
  }, [linkedDeckId]);

  const deckPath =
    pickedDeckPath === undefined
      ? (decks.find((d) => d.id === linkedDeckId)?.title ?? null)
      : pickedDeckPath;

  const rows = useProfileRows(profile?.id);
  const cards = useMemo(() => {
    if (!rows || !rootDeckId) return rows?.cards;
    const ids = new Set(getDeckAndDescendantIds(rows.decks, rootDeckId));
    return rows.cards.filter((c) => ids.has(c.deckId));
  }, [rows, rootDeckId]);

  const deckNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of decks) map.set(d.id, d.title);
    return map;
  }, [decks]);

  const dayEnd = getStudyDayStart(Date.now(), profile?.dayRolloverHour) + DAY_MS;

  // Apart from the filters, so that typing does not sort everything again
  const sortedCards = useMemo(
    () =>
      [...(cards ?? [])].sort((a, b) =>
        sortAsc ? a[sortField] - b[sortField] : b[sortField] - a[sortField],
      ),
    [cards, sortField, sortAsc],
  );

  // The list follows when there is time, so that typing never waits for it
  const deferredQuery = useDeferredValue(query);
  const filteredCards = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const deckIds =
      deckPath === null
        ? null
        : new Set(decks.filter((d) => isDeckOrDescendantTitle(d.title, deckPath)).map((d) => d.id));
    return sortedCards.filter((c) => {
      if (deckIds && !deckIds.has(c.deckId)) return false;
      if (!matchesState(c, stateFilter, dayEnd)) return false;
      if (tagFilter !== null && !c.tags.includes(tagFilter)) return false;
      return !q || searchTextOf(c).includes(q);
    });
  }, [sortedCards, decks, deckPath, stateFilter, tagFilter, dayEnd, deferredQuery]);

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
    [filteredCards, focusedId],
  );

  const listRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef(false);
  const focusedIndex = filteredCards.findIndex((c) => c.id === focusedId);
  const zoomLevel = useAppStore((s) => s.zoomLevel);

  const virtualizer = useVirtualizer({
    count: filteredCards.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => ROW_HEIGHT * zoomLevel,
    getItemKey: (index) => filteredCards[index].id,
    overscan: 8,
    // The current row is always in the page, because it is the only tab stop of the list
    rangeExtractor: useCallback(
      (range: Range) => {
        const rows = defaultRangeExtractor(range);
        if (focusedIndex === -1 || rows.includes(focusedIndex)) return rows;
        return [...rows, focusedIndex].sort((a, b) => a - b);
      },
      [focusedIndex],
    ),
  });

  useEffect(() => {
    virtualizer.measure();
  }, [virtualizer, zoomLevel]);

  /** Moves the real focus along, so screen readers read the row */
  const focusRow = useCallback((id: string | undefined) => {
    if (!id) return;
    pendingFocusRef.current = true;
    setFocusedId(id);
    setFocusRequest((n) => n + 1);
  }, []);

  // Runs once the row is in the page
  useLayoutEffect(() => {
    if (!pendingFocusRef.current || focusedIndex === -1) return;
    pendingFocusRef.current = false;
    virtualizer.scrollToIndex(focusedIndex);
    document
      .getElementById(`card-row-${filteredCards[focusedIndex].id}`)
      ?.focus({ preventScroll: true });
  }, [focusRequest, focusedIndex, filteredCards, virtualizer]);

  /** Small screens have no room for the details of the current card */
  const hasDetails = useMediaQuery("(min-width: 1024px)", { noSsr: true });
  const handleRowClick = useCallback(
    (id: string) => {
      setFocusedId(id);
      if (!hasDetails) openEditCard(id);
    },
    [hasDetails, openEditCard],
  );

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
    [toast],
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
        filteredCards.findIndex((c) => c.id === focusedId),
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

  const activeFilters: Array<{ key: string; label: string; clear: () => void }> = [];
  if (stateFilter !== "all") {
    activeFilters.push({
      key: "state",
      label: stateFilterLabel(stateFilter),
      clear: () => setStateFilter("all"),
    });
  }
  if (deckPath !== null) {
    activeFilters.push({
      key: "deck",
      label: getDeckLeafName(deckPath),
      clear: () => setPickedDeckPath(null),
    });
  }
  if (tagFilter !== null) {
    activeFilters.push({ key: "tag", label: `#${tagFilter}`, clear: () => setTagFilter(null) });
  }

  /** The chip that was used disappears, so the focus moves to the Filters button */
  const clearFilters = (filters: typeof activeFilters) => {
    for (const filter of filters) filter.clear();
    filtersButtonRef.current?.focus();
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
    toast(`${suspended ? "Suspended" : "Unsuspended"} ${selectedArray.length} card(s)`, "info");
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

  return (
    <div className="flex min-h-0 flex-1">
      <Drawer
        anchor="right"
        open={showFilters}
        onClose={() => setShowFilters(false)}
        slotProps={{ paper: { className: "w-72 rounded-none p-3" } }}
      >
        <div className="mb-3 flex items-center justify-between pl-2.5">
          <Typography variant="h2">Filters</Typography>
          <IconButton aria-label="Close filters" onClick={() => setShowFilters(false)}>
            <CloseIcon />
          </IconButton>
        </div>
        <BrowseFilters
          cards={cards}
          decks={decks}
          dayEnd={dayEnd}
          state={stateFilter}
          onStateChange={setStateFilter}
          deckPath={deckPath}
          onDeckChange={setPickedDeckPath}
          tag={tagFilter}
          onTagChange={setTagFilter}
        />
      </Drawer>

      <section aria-label="Cards" className="flex min-w-0 flex-1 flex-col gap-3 pt-5">
        <div className="flex shrink-0 items-baseline justify-between gap-3 px-4 sm:px-5">
          {!rootDeckId && (
            <Typography variant="h1" noWrap>
              {deckPath === null ? "All cards" : getDeckLeafName(deckPath)}
            </Typography>
          )}
          <p className="shrink-0 text-sm text-muted-foreground tabular-nums">
            {filteredCards.length === cards.length
              ? `${cards.length} cards`
              : `${filteredCards.length} of ${cards.length} cards`}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 px-4 sm:px-5">
          <TextField
            inputRef={searchInputRef}
            placeholder="Search cards"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" && focusedId) {
                e.preventDefault();
                focusRow(focusedId);
              }
            }}
            className="min-w-40 basis-full sm:flex-1 sm:basis-0"
            slotProps={{
              htmlInput: { "aria-label": "Search cards" },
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
            label="Sort by"
            value={`${sortField}-${sortAsc ? "asc" : "desc"}`}
            onChange={(v) => {
              const [field, direction] = v.split("-");
              setSortField(field as SortField);
              setSortAsc(direction === "asc");
            }}
            options={SORT_OPTIONS}
            className="w-40 flex-1 sm:flex-none"
          />
          <Button
            ref={filtersButtonRef}
            variant="outlined"
            startIcon={<TuneIcon />}
            aria-haspopup="dialog"
            onClick={() => setShowFilters(true)}
            className="h-10"
          >
            Filters
          </Button>
        </div>

        {activeFilters.length > 0 && (
          <div
            role="group"
            aria-label="Active filters"
            className="flex shrink-0 flex-wrap items-center gap-2 px-4 sm:px-5"
            onKeyDown={(e) => {
              // On a chip these remove the filter; the page would delete the current card
              if (e.key === "Delete" || e.key === "Backspace") e.stopPropagation();
            }}
          >
            {activeFilters.map((filter) => (
              <Chip
                key={filter.key}
                label={filter.label}
                aria-label={`Remove filter ${filter.label}`}
                onClick={() => clearFilters([filter])}
                onDelete={() => clearFilters([filter])}
                className="max-w-60"
              />
            ))}
            {activeFilters.length > 1 && (
              <Button size="small" onClick={() => clearFilters(activeFilters)}>
                Clear all
              </Button>
            )}
          </div>
        )}

        {selectedArray.length > 0 && (
          <div className="px-4 sm:px-5">
            <div
              role="toolbar"
              aria-label="Actions for selected cards"
              className="flex shrink-0 flex-wrap items-center gap-1 rounded-lg bg-accent py-1 pr-1 pl-4"
            >
              <span className="mr-auto text-sm font-medium tabular-nums">
                {selectedArray.length} selected
              </span>
              <Button
                size="small"
                aria-haspopup="menu"
                onClick={(e) => setMoveAnchor(e.currentTarget)}
              >
                Move
              </Button>
              <Menu
                anchorEl={moveAnchor}
                open={moveAnchor !== null}
                onClose={() => setMoveAnchor(null)}
              >
                {allDecks.map((d) => (
                  <MenuItem key={d.id} onClick={() => void handleBulkMove(d.id)}>
                    {d.title}
                  </MenuItem>
                ))}
              </Menu>
              <Button
                size="small"
                color="error"
                onClick={() => void deleteWithConfirm(selectedArray)}
              >
                Delete
              </Button>
              <IconButton
                aria-label="More actions for selected cards"
                aria-haspopup="menu"
                onClick={(e) => setBulkAnchor(e.currentTarget)}
              >
                <MoreHorizIcon />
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
          </div>
        )}

        <div
          role="grid"
          aria-label="Cards"
          aria-multiselectable="true"
          aria-rowcount={filteredCards.length + 1}
          className="flex min-h-0 flex-1 flex-col border-t border-border"
        >
          <div
            role="row"
            aria-rowindex={1}
            className="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-muted pr-5 pl-2 text-xs font-medium text-muted-foreground sm:pl-3"
          >
            <span role="columnheader">
              <Checkbox
                size="small"
                checked={allVisibleSelected}
                indeterminate={selectedArray.length > 0 && !allVisibleSelected}
                onChange={toggleSelectAll}
                slotProps={{ input: { "aria-label": "Select all cards" } }}
              />
            </span>
            <span role="columnheader" className="flex-1">
              Question
            </span>
            <span role="columnheader">Due</span>
          </div>

          <div
            ref={listRef}
            role="rowgroup"
            className="min-h-0 flex-1 overflow-y-auto pb-24 sm:pb-0"
          >
            {filteredCards.length === 0 && (
              <p className="px-4 py-16 text-center text-sm text-muted-foreground">
                {cards.length === 0 ? "No cards yet" : "No cards match your filters"}
              </p>
            )}
            <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
              {virtualizer.getVirtualItems().map((item) => {
                const card = filteredCards[item.index];
                return (
                  <CardRow
                    key={item.key}
                    card={card}
                    deckTitle={deckNameMap.get(card.deckId) ?? "—"}
                    index={item.index}
                    height={item.size}
                    top={item.start}
                    isCurrent={focusedId === card.id}
                    isSelected={selectedIds.has(card.id)}
                    onFocus={setFocusedId}
                    onClick={handleRowClick}
                    onEdit={openEditCard}
                    onToggle={toggleRow}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {hasDetails && (
        <CardDetails
          card={focusedCard}
          deckTitle={focusedCard ? (deckNameMap.get(focusedCard.deckId) ?? "") : ""}
          onEdit={openEditCard}
        />
      )}
    </div>
  );
}
