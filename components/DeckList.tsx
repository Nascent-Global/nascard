"use client";

import { useEffect, useMemo, useRef, type Ref } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import FireIcon from "@mui/icons-material/LocalFireDepartment";
import UploadIcon from "@mui/icons-material/FileUploadOutlined";
import Deck from "./Deck";
import { PageMessage } from "./common";
import { DecksSkeleton } from "./skeletons";
import { db } from "@/lib/db/database";
import { computeDeckCounts, computeStatistics, getStudyDayStart } from "@/lib/srs/sm2";
import { buildDeckTree, flattenDeckTree } from "@/lib/srs/deckTree";
import { useAppStore } from "@/store/appStore";
import { useDeckStore } from "@/store/createDeckStore";
import { isTypingTarget } from "./logic/handleKeyboard";
import { useActiveProfile } from "./logic/useActiveProfile";

export default function DeckList() {
  const profile = useActiveProfile();
  const listRef = useRef<HTMLUListElement>(null);
  const openAddCard = useAppStore((s) => s.openAddCard);
  const openDeckSettings = useAppStore((s) => s.openDeckSettings);
  const openShareDeck = useAppStore((s) => s.openShareDeck);
  const openCramDialog = useAppStore((s) => s.openCramDialog);
  const openImportExport = useAppStore((s) => s.openImportExport);
  const collapsedDeckPaths = useAppStore((s) => s.collapsedDeckPaths);
  const toggleDeckCollapsed = useAppStore((s) => s.toggleDeckCollapsed);
  const openCreateDeck = useDeckStore((s) => s.openDialog);

  const data = useLiveQuery(async () => {
    if (!profile) return null;
    const [decks, cards, reviews] = await Promise.all([
      db.decks.where("profileId").equals(profile.id).sortBy("title"),
      db.cards.where("profileId").equals(profile.id).toArray(),
      db.reviews.where("profileId").equals(profile.id).toArray(),
    ]);
    const dayStart = getStudyDayStart(Date.now(), profile.dayRolloverHour);
    const reviewsToday = reviews.filter((r) => r.reviewedAt >= dayStart);

    const stats = computeStatistics(reviews, cards, profile.dayRolloverHour);
    const items = decks.map((deck) => {
      const deckCards = cards.filter((c) => c.deckId === deck.id);
      const deckReviewsToday = reviewsToday.filter((r) => r.deckId === deck.id);
      const counts = computeDeckCounts(deckCards, deckReviewsToday, profile, deck);
      return { deck, counts };
    });
    return { items, stats };
  }, [profile]);

  const flatNodes = useMemo(() => {
    if (!data) return [];
    const tree = buildDeckTree(data.items);
    return flattenDeckTree(tree, new Set(collapsedDeckPaths));
  }, [data, collapsedDeckPaths]);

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

  if (!profile || data === undefined || data === null) {
    return <DecksSkeleton />;
  }

  if (data.items.length === 0) {
    return (
      <PageMessage
        title="No decks yet"
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDeck}>
              New deck
            </Button>
            <Button variant="tonal" startIcon={<UploadIcon />} onClick={() => openImportExport("import")}>
              Import file
            </Button>
          </div>
        }
      >
        Create your first deck (use <code className="font-mono">Parent::Child</code> for subdecks),
        or import CSV, JSON or <code className="font-mono">.apkg</code>.
      </PageMessage>
    );
  }

  const { reviewedToday, currentStreak } = data.stats;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Typography variant="h1">Decks</Typography>
          <div className="flex items-center gap-1 text-sm text-muted-foreground tabular-nums">
            {reviewedToday} studied today
            {currentStreak > 0 && (
              <>
                <FireIcon fontSize="small" className="ml-3 text-hard" />
                {currentStreak} day streak
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => openImportExport("import")}>Import</Button>
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDeck}>
            New deck
          </Button>
        </div>
      </header>

      <Paper
        ref={listRef as Ref<never>}
        variant="outlined"
        component="ul"
        className="overflow-hidden rounded-2xl"
      >
        {flatNodes.map((node) => {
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
      </Paper>
    </div>
  );
}
