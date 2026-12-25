"use client";

import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Flame, Plus, Sparkles, Upload, Zap } from "lucide-react";
import Deck from "./Deck";
import { Button } from "./ui/button";
import { db, deleteDeck, resetDeckProgress, seedSampleDeck } from "@/lib/db/database";
import { computeDeckCounts, computeStatistics, getStudyDayStart } from "@/lib/srs/sm2";
import { buildDeckTree, flattenDeckTree } from "@/lib/srs/deckTree";
import { downloadTextFile, serializeCardsToCsv } from "@/lib/io/csv";
import {
  downloadBlobFile,
  exportDeckToApkg,
  formatApkgFilename,
} from "@/lib/io/apkgExport";
import { useAppStore } from "@/store/appStore";
import { useDeckStore } from "@/store/createDeckStore";
import { useActiveProfile } from "./logic/useActiveProfile";

export default function DeckList() {
  const profile = useActiveProfile();
  const openAddCard = useAppStore((s) => s.openAddCard);
  const openOcclusionDialog = useAppStore((s) => s.openOcclusionDialog);
  const openDeckSettings = useAppStore((s) => s.openDeckSettings);
  const openShareDeck = useAppStore((s) => s.openShareDeck);
  const openCramDialog = useAppStore((s) => s.openCramDialog);
  const openImportExport = useAppStore((s) => s.openImportExport);
  const collapsedDeckPaths = useAppStore((s) => s.collapsedDeckPaths);
  const toggleDeckCollapsed = useAppStore((s) => s.toggleDeckCollapsed);
  const openCreateDeck = useDeckStore((s) => s.openDialog);
  const toast = useAppStore((s) => s.toast);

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

  const handleLoadSample = async () => {
    if (!profile) return;
    const d = await seedSampleDeck(profile.id);
    toast(`Created sample deck "${d.title}" with 5 cards`, "success");
  };

  if (!profile || data === undefined || data === null) {
    return (
      <div className="py-12 text-sm text-muted-foreground">
        Loading decks…
      </div>
    );
  }

  if (data.items.length === 0) {
    return (
      <div className="flex flex-col items-start gap-5 py-12">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Decks
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            No decks yet. Create your first deck (use <code>Parent::Child</code> for subdecks), import CSV/JSON/<code>.apkg</code>, or start with a sample deck.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={openCreateDeck}>
            <Plus className="size-3.5" /> New deck
          </Button>
          <Button size="sm" variant="outline" onClick={() => void handleLoadSample()}>
            <Sparkles className="size-3.5" /> Load sample
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openImportExport("apkg")}>
            <Upload className="size-3.5" /> Import file
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Decks
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
            <span>
              <strong className="font-medium text-foreground">{data.stats.reviewedToday}</strong>{" "}
              {data.stats.reviewedToday === 1 ? "card" : "cards"} studied today
            </span>
            <span aria-hidden="true" className="text-border">·</span>
            <span className="inline-flex items-center gap-1">
              <Flame
                className={
                  data.stats.currentStreak > 0
                    ? "size-3.5 text-count-learn"
                    : "size-3.5 text-muted-foreground/40"
                }
              />
              <strong className="font-medium text-foreground">{data.stats.currentStreak}</strong>{" "}
              day streak
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" onClick={openCreateDeck}>
            <Plus className="size-3.5" /> New deck
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openCramDialog()}>
            <Zap className="size-3.5 text-count-learn" /> Cram
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openImportExport("apkg")}>
            <Upload className="size-3.5" /> Import
          </Button>
        </div>
      </header>

      <div className="flex items-center justify-between border-b border-border px-2 pb-2 text-[11px] font-medium text-muted-foreground sm:px-3">
        <span className="flex-1">Name</span>
        <div className="flex items-center gap-2 sm:gap-4 pr-[26px] sm:pr-[80px]">
          <span className="w-9 text-right">New</span>
          <span className="w-11 text-right">Learn</span>
          <span className="w-9 text-right">Due</span>
          <span className="hidden w-11 text-right sm:inline">Total</span>
        </div>
      </div>

      <div>
        {flatNodes.map((node) => {
          const deck = node.deck;
          return (
            <Deck
              key={node.path}
              id={deck?.id ?? null}
              title={deck?.title ?? node.path}
              label={node.label}
              description={deck?.description ?? ""}
              depth={node.depth}
              hasChildren={node.children.length > 0}
              isCollapsed={collapsedDeckPaths.includes(node.path)}
              onToggleCollapse={() => toggleDeckCollapsed(node.path)}
              counts={node.rolledCounts}
              onAddCard={() => deck && openAddCard(deck.id)}
              onOcclusion={() => deck && openOcclusionDialog(deck.id)}
              onSettings={() => deck && openDeckSettings(deck.id)}
              onShare={() => deck && openShareDeck(deck.id)}
              onCram={() => deck && openCramDialog(deck.id)}
              onExportApkg={async () => {
                if (!deck) return;
                const deckCards = await db.cards.where("deckId").equals(deck.id).toArray();
                if (deckCards.length === 0) {
                  toast("Deck has no cards to export", "error");
                  return;
                }
                try {
                  toast("Building .apkg package…", "info");
                  const blob = await exportDeckToApkg([deck], deckCards);
                  downloadBlobFile(formatApkgFilename(deck.title), blob);
                  toast(`Exported "${deck.title}" (.apkg)`, "success");
                } catch (err) {
                  toast(err instanceof Error ? err.message : "Failed to export .apkg", "error");
                }
              }}
              onExportCsv={async () => {
                if (!deck) return;
                const deckCards = await db.cards.where("deckId").equals(deck.id).toArray();
                if (deckCards.length === 0) {
                  toast("Deck has no cards to export", "error");
                  return;
                }
                const slug = deck.title
                  .toLowerCase()
                  .replace(/::/g, "-")
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-|-$/g, "");
                downloadTextFile(
                  `${slug || "deck"}-cards.csv`,
                  serializeCardsToCsv(deckCards),
                  "text/csv"
                );
                toast(`Exported ${deckCards.length} cards`, "success");
              }}
              onReset={async () => {
                if (!deck) return;
                if (!window.confirm(`Reset all review progress in "${deck.title}"?`)) return;
                await resetDeckProgress(deck.id);
                toast(`Reset progress for "${deck.title}"`, "info");
              }}
              onDelete={async () => {
                if (!deck) return;
                if (
                  !window.confirm(
                    `Delete deck "${deck.title}" and all ${node.ownCounts.totalCount} direct card(s)?`
                  )
                ) {
                  return;
                }
                await deleteDeck(deck.id);
                toast(`Deleted "${deck.title}"`, "info");
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
