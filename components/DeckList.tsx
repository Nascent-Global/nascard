"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import CheckCircleIcon from "@mui/icons-material/CheckCircleOutlined";
import FireIcon from "@mui/icons-material/LocalFireDepartment";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import SearchIcon from "@mui/icons-material/Search";
import UploadIcon from "@mui/icons-material/FileUploadOutlined";
import BackupReminder from "./BackupReminder";
import Deck, { DeckListHeader } from "./Deck";
import SelectField from "./SelectField";
import { PageMessage } from "./common";
import { DecksSkeleton } from "./skeletons";
import { getStreak } from "@/lib/db/database";
import { flattenDeckTree, type DeckTreeNode } from "@/lib/srs/deckTree";
import { useAppStore } from "@/store/appStore";
import { useDeckStore } from "@/store/createDeckStore";
import { isTypingTarget } from "./logic/handleKeyboard";
import { useActiveProfile } from "./logic/useActiveProfile";
import { useDeckOverview } from "./logic/useDeckOverview";
import { cn } from "@/lib/utils";

/** With fewer decks, everything is in view and the controls only add noise */
const MIN_DECKS_FOR_CONTROLS = 6;

type SortBy = "name" | "work";

const SORT_OPTIONS: Array<{ value: SortBy; label: string }> = [
  { value: "name", label: "Name" },
  { value: "work", label: "Most to study" },
];

const waiting = (node: DeckTreeNode) =>
  node.rolledCounts.newCount + node.rolledCounts.learnCount + node.rolledCounts.dueCount;

/** Keeps subdecks below their parent and sorts each level */
function sortByWork(nodes: DeckTreeNode[]): DeckTreeNode[] {
  return [...nodes]
    .sort((a, b) => waiting(b) - waiting(a))
    .map((node) => ({ ...node, children: sortByWork(node.children) }));
}

function TodayPanel({
  overview,
  streak,
}: {
  overview: NonNullable<ReturnType<typeof useDeckOverview>>;
  streak: number;
}) {
  const { today, reviewedToday, nextDeck } = overview;
  const remaining = today.newCount + today.learnCount + today.dueCount;
  const total = reviewedToday + remaining;
  const parts = [
    { label: "New", value: today.newCount, className: "bg-easy" },
    { label: "Learning", value: today.learnCount, className: "bg-hard" },
    { label: "Due", value: today.dueCount, className: "bg-again" },
  ];

  return (
    <Paper variant="outlined" component="section" aria-label="Today" className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
        <div>
          {nextDeck ? (
            <>
              <p className="text-3xl font-semibold tracking-tight tabular-nums">
                {remaining}
                <span className="ml-2 text-base font-medium tracking-normal">
                  {remaining === 1 ? "card" : "cards"} to study today
                </span>
              </p>
              <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground tabular-nums">
                {parts.map((p) => (
                  <li key={p.label} className="flex items-center gap-1.5">
                    <span
                      className={cn("size-2 rounded-full", p.value > 0 ? p.className : "bg-outline/40")}
                    />
                    {p.value} {p.label.toLowerCase()}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="flex items-center gap-2 text-xl font-semibold">
              <CheckCircleIcon className="text-good" />
              {reviewedToday > 0 ? "All done for today" : "Nothing to study today"}
            </p>
          )}
        </div>
        {nextDeck && (
          <Button
            variant="contained"
            size="large"
            component={Link}
            href={`/study?deckId=${encodeURIComponent(nextDeck.id)}`}
            startIcon={<PlayArrowIcon />}
            className="h-11 w-full sm:w-auto sm:px-6"
          >
            Start review
          </Button>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground tabular-nums">
        {total > 0 && (
          <LinearProgress
            variant="determinate"
            value={Math.round((reviewedToday / total) * 100)}
            aria-label="Studied today"
            className="min-w-full sm:min-w-0 sm:flex-1"
          />
        )}
        <span>
          <strong className="font-semibold text-foreground">{reviewedToday}</strong>{" "}
          {reviewedToday === 1 ? "review" : "reviews"} today
        </span>
        <span className="flex items-center gap-1">
          <FireIcon fontSize="small" className={streak > 0 ? "text-hard" : undefined} />
          <span>
            <strong className="font-semibold text-foreground">{streak}</strong> day streak
          </span>
        </span>
      </div>
    </Paper>
  );
}

export default function DeckList() {
  const profile = useActiveProfile();
  const overview = useDeckOverview(profile);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const openAddCard = useAppStore((s) => s.openAddCard);
  const openDeckSettings = useAppStore((s) => s.openDeckSettings);
  const openShareDeck = useAppStore((s) => s.openShareDeck);
  const openCramDialog = useAppStore((s) => s.openCramDialog);
  const openImportExport = useAppStore((s) => s.openImportExport);
  const collapsedDeckPaths = useAppStore((s) => s.collapsedDeckPaths);
  const toggleDeckCollapsed = useAppStore((s) => s.toggleDeckCollapsed);
  const openCreateDeck = useDeckStore((s) => s.openDialog);

  const streak = useLiveQuery(async () => {
    if (!profile) return undefined;
    return getStreak(profile.id, profile.dayRolloverHour);
  }, [profile]);

  const nodes = useMemo(() => {
    if (!overview) return [];
    const tree = sortBy === "work" ? sortByWork(overview.tree) : overview.tree;
    const q = query.trim().toLowerCase();
    if (!q) return flattenDeckTree(tree, new Set(collapsedDeckPaths));
    // Matches can sit anywhere in the tree, so show them flat with their full name
    return flattenDeckTree(tree, new Set())
      .filter((node) => node.deck && node.path.toLowerCase().includes(q))
      .map((node) => ({ ...node, label: node.path, depth: 0, children: [] }));
  }, [overview, collapsedDeckPaths, query, sortBy]);

  // Arrow keys move between decks; Right and Left show and hide subdecks
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || isTypingTarget(e.target)) return;
      const rows = Array.from(listRef.current?.children ?? []);
      const current = rows.findIndex((row) => row.contains(document.activeElement));

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const next =
          current === -1
            ? 0
            : Math.max(0, Math.min(rows.length - 1, current + (e.key === "ArrowDown" ? 1 : -1)));
        const target = rows[next]?.querySelector<HTMLElement>("a, button");
        if (!target) return;
        e.preventDefault();
        target.focus();
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const toggle = rows[current]?.querySelector<HTMLElement>("[data-subdeck-toggle]");
        if (toggle && toggle.getAttribute("aria-expanded") === String(e.key === "ArrowLeft")) {
          e.preventDefault();
          toggle.click();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!overview || streak === undefined) return <DecksSkeleton />;

  if (overview.items.length === 0) {
    return (
      <PageMessage
        title="No decks yet"
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDeck}>
              New deck
            </Button>
            <Button
              variant="outlined"
              startIcon={<UploadIcon />}
              onClick={() => openImportExport("import")}
            >
              Import file
            </Button>
          </div>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Typography variant="h1">Decks</Typography>

      <BackupReminder />

      <TodayPanel overview={overview} streak={streak} />

      <section aria-label="Decks" className="flex flex-col gap-3">
        {overview.items.length >= MIN_DECKS_FOR_CONTROLS && (
          <div className="flex gap-3">
            <TextField
              type="search"
              placeholder="Find a deck"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="sm:max-w-72"
              slotProps={{
                htmlInput: { "aria-label": "Find a deck" },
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
              value={sortBy}
              onChange={setSortBy}
              options={SORT_OPTIONS}
              className="ml-auto w-44 shrink-0"
            />
          </div>
        )}
        <Paper variant="outlined" className="overflow-hidden">
          <DeckListHeader />
          {nodes.length === 0 && (
            <p className="py-10 text-center text-sm text-muted-foreground">No matching decks</p>
          )}
          <ul ref={listRef}>
            {nodes.map((node) => {
              const deck = node.deck;
              return (
                <Deck
                  key={node.path}
                  id={deck?.id ?? null}
                  title={deck?.title ?? node.path}
                  label={node.label}
                  depth={node.depth}
                  hasChildren={node.children.length > 0}
                  isCollapsed={collapsedDeckPaths.includes(node.path)}
                  onToggleCollapse={() => toggleDeckCollapsed(node.path)}
                  counts={node.rolledCounts}
                  onAddCard={() => deck && openAddCard(deck.id)}
                  onSettings={() => deck && openDeckSettings(deck.id)}
                  onShare={() => deck && openShareDeck(deck.id)}
                  onCram={() => deck && openCramDialog(deck.id)}
                />
              );
            })}
          </ul>
        </Paper>
      </section>
    </div>
  );
}
