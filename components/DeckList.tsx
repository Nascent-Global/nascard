"use client";

import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { BookOpen, Plus, Sparkles, Upload } from "lucide-react";
import Deck from "./Deck";
import { Button } from "./ui/button";
import { db, deleteDeck, resetDeckProgress, seedSampleDeck } from "@/lib/db/database";
import { computeDeckCounts, getStudyDayStart } from "@/lib/srs/sm2";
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

    return decks.map((deck) => {
      const deckCards = cards.filter((c) => c.deckId === deck.id);
      const deckReviewsToday = reviewsToday.filter((r) => r.deckId === deck.id);
      const counts = computeDeckCounts(deckCards, deckReviewsToday, profile, deck);
      return { deck, counts };
    });
  }, [profile]);

  const flatNodes = useMemo(() => {
    if (!data) return [];
    const tree = buildDeckTree(data);
    return flattenDeckTree(tree, new Set(collapsedDeckPaths));
  }, [data, collapsedDeckPaths]);

  const handleLoadSample = async () => {
    if (!profile) return;
    const d = await seedSampleDeck(profile.id);
    toast(`Created sample deck "${d.title}" with 5 cards`, "success");
  };

  if (!profile || data === undefined || data === null) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-border bg-card p-10 text-sm text-muted-foreground">
        Loading decks…
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-border bg-card/60 px-6 py-14 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <BookOpen className="size-6" />
        </div>
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">No decks yet</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            Create your first deck (use <code>Parent::Child</code> for subdecks), import CSV/JSON/<code>.apkg</code>, or load a sample deck.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button onClick={openCreateDeck}>
            <Plus className="size-4" /> Create Deck
          </Button>
          <Button variant="outline" onClick={() => void handleLoadSample()}>
            <Sparkles className="size-4" /> Load Sample Deck
          </Button>
          <Button variant="outline" onClick={() => openImportExport("apkg")}>
            <Upload className="size-4" /> Import File
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-visible rounded-xl border border-border bg-card shadow-xs">
      <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <span className="flex-1">Deck</span>
        <div className="flex items-center gap-2 sm:gap-4 pr-9">
          <span className="w-9 text-center">New</span>
          <span className="w-11 text-center">Learn</span>
          <span className="w-9 text-center">Due</span>
          <span className="hidden w-11 text-center sm:inline">Total</span>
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
