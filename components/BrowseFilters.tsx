"use client";

import { useMemo, useState } from "react";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import type { SvgIconComponent } from "@mui/icons-material";
import LayersIcon from "@mui/icons-material/LayersOutlined";
import PauseIcon from "@mui/icons-material/PauseCircleOutlined";
import ScheduleIcon from "@mui/icons-material/ScheduleOutlined";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import { RowHeading, RowList, rowClass } from "./RowList";
import type { Card, Deck } from "@/lib/db/types";
import { buildDeckTree, flattenDeckTree } from "@/lib/srs/deckTree";
import { cn } from "@/lib/utils";

export type StateFilter =
  | "all"
  | "due"
  | "starred"
  | "suspended"
  | "new"
  | "learning"
  | "review"
  | "relearning";

const LIBRARY: Array<{ value: StateFilter; label: string; icon: SvgIconComponent }> = [
  { value: "all", label: "All cards", icon: LayersIcon },
  { value: "due", label: "Due today", icon: ScheduleIcon },
  { value: "starred", label: "Starred", icon: StarBorderIcon },
  { value: "suspended", label: "Suspended", icon: PauseIcon },
];

const STATES: Array<{ value: StateFilter; label: string; dot: string }> = [
  { value: "new", label: "New", dot: "bg-easy" },
  { value: "learning", label: "Learning", dot: "bg-hard" },
  { value: "relearning", label: "Relearning", dot: "bg-again" },
  { value: "review", label: "Review", dot: "bg-good" },
];

export function stateFilterLabel(filter: StateFilter): string {
  return [...LIBRARY, ...STATES].find(({ value }) => value === filter)?.label ?? "";
}

const TAGS_SHOWN = 12;

/** `dayEnd` is when the current study day is over */
export function matchesState(card: Card, filter: StateFilter, dayEnd: number): boolean {
  switch (filter) {
    case "all":
      return true;
    case "due":
      return !card.suspended && card.state !== "new" && card.due < dayEnd;
    case "starred":
      return card.isStarred;
    case "suspended":
      return card.suspended;
    default:
      return card.state === filter;
  }
}

interface BrowseFiltersProps {
  cards: Card[];
  decks: Deck[];
  dayEnd: number;
  state: StateFilter;
  onStateChange: (state: StateFilter) => void;
  deckPath: string | null;
  onDeckChange: (path: string | null) => void;
  tag: string | null;
  onTagChange: (tag: string | null) => void;
}

export default function BrowseFilters({
  cards,
  decks,
  dayEnd,
  state,
  onStateChange,
  deckPath,
  onDeckChange,
  tag,
  onTagChange,
}: BrowseFiltersProps) {
  const [showAllTags, setShowAllTags] = useState(false);

  const stateCounts = useMemo(() => {
    const counts = {} as Record<StateFilter, number>;
    for (const { value } of [...LIBRARY, ...STATES]) {
      counts[value] = cards.filter((c) => matchesState(c, value, dayEnd)).length;
    }
    return counts;
  }, [cards, dayEnd]);

  const deckNodes = useMemo(() => {
    const totals = new Map<string, number>();
    for (const c of cards) totals.set(c.deckId, (totals.get(c.deckId) ?? 0) + 1);
    const tree = buildDeckTree(
      decks.map((deck) => ({
        deck,
        counts: {
          newCount: 0,
          learnCount: 0,
          dueCount: 0,
          suspendedCount: 0,
          totalCount: totals.get(deck.id) ?? 0,
        },
      }))
    );
    return flattenDeckTree(tree, new Set());
  }, [cards, decks]);

  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of cards) for (const t of c.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    return Array.from(counts).sort(([a], [b]) => a.localeCompare(b));
  }, [cards]);
  const shownTags = showAllTags
    ? tags
    : tags.filter(([name], i) => i < TAGS_SHOWN || name === tag);

  return (
    <RowList label="Filters" className="flex flex-col gap-5 pb-4">
      <section>
        <RowHeading>Library</RowHeading>
        {LIBRARY.map(({ value, label, icon: Icon }) => (
          <ButtonBase
            key={value}
            data-row=""
            aria-pressed={state === value}
            onClick={() => onStateChange(value)}
            className={rowClass(state === value)}
          >
            <Icon className="text-lg" />
            <span className="flex-1">{label}</span>
            <span className="text-xs tabular-nums">{stateCounts[value]}</span>
          </ButtonBase>
        ))}
        {STATES.map(({ value, label, dot }) => (
          <ButtonBase
            key={value}
            data-row=""
            tabIndex={state === value ? 0 : -1}
            aria-pressed={state === value}
            onClick={() => onStateChange(state === value ? "all" : value)}
            className={rowClass(state === value)}
          >
            <span className="flex w-4.5 justify-center">
              <span className={cn("size-2 rounded-full", dot)} />
            </span>
            <span className="flex-1">{label}</span>
            <span className="text-xs tabular-nums">{stateCounts[value]}</span>
          </ButtonBase>
        ))}
      </section>

      {deckNodes.length > 0 && (
        <section>
          <RowHeading>Subjects</RowHeading>
          {deckNodes.map((node, i) => {
            const active = deckPath === node.path;
            return (
              <ButtonBase
                key={node.path}
                data-row=""
                tabIndex={active || (deckPath === null && i === 0) ? 0 : -1}
                aria-pressed={active}
                title={node.path}
                onClick={() => onDeckChange(active ? null : node.path)}
                className={rowClass(active)}
                style={node.depth > 0 ? { paddingLeft: `${0.625 + node.depth * 0.75}rem` } : undefined}
              >
                <span className="min-w-0 flex-1 truncate">{node.label}</span>
                <span className="text-xs tabular-nums">{node.rolledCounts.totalCount}</span>
              </ButtonBase>
            );
          })}
        </section>
      )}

      {tags.length > 0 && (
        <section>
          <RowHeading>Tags</RowHeading>
          {shownTags.map(([name, count], i) => {
            const active = tag === name;
            return (
              <ButtonBase
                key={name}
                data-row=""
                tabIndex={active || (tag === null && i === 0) ? 0 : -1}
                aria-pressed={active}
                onClick={() => onTagChange(active ? null : name)}
                className={rowClass(active)}
              >
                <span className="min-w-0 flex-1 truncate">#{name}</span>
                <span className="text-xs tabular-nums">{count}</span>
              </ButtonBase>
            );
          })}
          {tags.length > TAGS_SHOWN && (
            <Button size="small" color="secondary" onClick={() => setShowAllTags((v) => !v)}>
              {showAllTags ? "Show fewer" : `Show all ${tags.length}`}
            </Button>
          )}
        </section>
      )}
    </RowList>
  );
}
