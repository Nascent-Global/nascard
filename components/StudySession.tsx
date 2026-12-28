"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Search,
  Star,
  Undo2,
  Volume2,
  Zap,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import MarkdownContent from "./MarkdownContent";
import OcclusionCardView from "./OcclusionCardView";
import AudioAttachmentPlayer from "./AudioAttachmentPlayer";
import { db, recordReview, undoReview, updateCard } from "@/lib/db/database";
import type { Card, Rating } from "@/lib/db/types";
import {
  computeDeckCounts,
  getStudyDayStart,
  pickNextCard,
  previewIntervals,
} from "@/lib/srs/sm2";
import { renderClozeText } from "@/lib/srs/cloze";
import { diffTypedAnswer } from "@/lib/srs/diff";
import { getDeckAndDescendantIds } from "@/lib/srs/deckTree";
import { isTtsSupported, speakText, stopSpeaking } from "@/lib/media/tts";
import { useAppStore } from "@/store/appStore";
import { useActiveProfile } from "./logic/useActiveProfile";
import { isTypingTarget } from "./logic/handleKeyboard";
import { cn } from "@/lib/utils";

interface UndoEntry {
  previousCard: Card;
  reviewLogId: string;
}

export default function StudySession() {
  const searchParams = useSearchParams();
  const deckId = searchParams.get("deckId");
  const mode = searchParams.get("mode");
  const cramFilter = searchParams.get("filter") ?? "all";
  const cramTag = searchParams.get("tag") ?? "all";
  const cramLimit = Math.max(1, Math.min(500, Number(searchParams.get("limit") ?? 25) || 25));
  const isCramMode = mode === "cram";

  const profile = useActiveProfile();

  const openAddCard = useAppStore((s) => s.openAddCard);
  const openEditCard = useAppStore((s) => s.openEditCard);
  const showAnswerTimer = useAppStore((s) => s.showAnswerTimer);
  const showKeyboardHints = useAppStore((s) => s.showKeyboardHints);
  const isCardDialogOpen = useAppStore((s) => s.isCardDialogOpen);
  const isPreferencesOpen = useAppStore((s) => s.isPreferencesOpen);
  const isImportExportOpen = useAppStore((s) => s.isImportExportOpen);
  const isAboutOpen = useAppStore((s) => s.isAboutOpen);
  const toast = useAppStore((s) => s.toast);

  const [revealed, setRevealed] = useState(false);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const [sessionPassed, setSessionPassed] = useState(0);
  const [sessionTotalMs, setSessionTotalMs] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isRating, setIsRating] = useState(false);
  const [pinnedCardId, setPinnedCardId] = useState<string | null>(null);
  const [pendingAdvance, setPendingAdvance] = useState<{
    cardId: string;
    oldUpdatedAt: number;
  } | null>(null);
  // Cram queue stores ordered card IDs so cram never mutates SM-2 scheduling
  const [cramQueue, setCramQueue] = useState<string[] | null>(null);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [swipeHint, setSwipeHint] = useState<"again" | "good" | "easy" | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const cardStartedAtRef = useRef<number>(Date.now());

  const scheduleOptions = useMemo(
    () => ({
      scheduler: profile?.scheduler ?? "fsrs",
      desiredRetention: profile?.desiredRetention ?? 0.9,
      enableFuzz: profile?.enableFuzz ?? true,
      leechThreshold: profile?.leechThreshold ?? 8,
      leechAction: profile?.leechAction ?? "tag",
    }),
    [
      profile?.scheduler,
      profile?.desiredRetention,
      profile?.enableFuzz,
      profile?.leechThreshold,
      profile?.leechAction,
    ]
  );

  const anyDialogOpen =
    isCardDialogOpen || isPreferencesOpen || isImportExportOpen || isAboutOpen;

  const data = useLiveQuery(async () => {
    if (!profile) return null;
    if (!deckId && !isCramMode) return null;

    const allDecks = await db.decks.where("profileId").equals(profile.id).toArray();
    const rootDeck = deckId ? allDecks.find((d) => d.id === deckId) : undefined;

    if (deckId && !rootDeck) {
      return { deck: undefined, cards: [], reviewsToday: [] };
    }

    const scopeDeckIds = rootDeck
      ? getDeckAndDescendantIds(allDecks, rootDeck.id)
      : allDecks.map((d) => d.id);

    const [allProfileCards, allProfileReviews] = await Promise.all([
      db.cards.where("profileId").equals(profile.id).toArray(),
      db.reviews.where("profileId").equals(profile.id).toArray(),
    ]);

    const scopeSet = new Set(scopeDeckIds);
    const cards = allProfileCards.filter((c) => scopeSet.has(c.deckId));
    const dayStart = getStudyDayStart(Date.now(), profile.dayRolloverHour);
    const reviewsToday = allProfileReviews.filter(
      (r) => scopeSet.has(r.deckId) && r.reviewedAt >= dayStart
    );

    return { deck: rootDeck, cards, reviewsToday };
  }, [deckId, isCramMode, profile]);

  // Initialize cram queue once data loads
  useEffect(() => {
    if (!isCramMode || !data || cramQueue !== null) return;
    let pool = data.cards.filter((c) => !c.suspended);
    if (cramFilter === "lapsed") pool = pool.filter((c) => c.lapses > 0);
    if (cramFilter === "starred") pool = pool.filter((c) => c.isStarred);
    if (cramFilter === "new") pool = pool.filter((c) => c.state === "new");
    if (cramTag !== "all") pool = pool.filter((c) => c.tags.includes(cramTag));
    // Deterministic-ish shuffle for variety in cram
    const ids = pool
      .slice()
      .sort(() => Math.random() - 0.5)
      .slice(0, cramLimit)
      .map((c) => c.id);
    setCramQueue(ids);
  }, [isCramMode, data, cramQueue, cramFilter, cramTag, cramLimit]);

  // Clear pendingAdvance once Dexie liveQuery reflects the updated card row
  useEffect(() => {
    if (!pendingAdvance || !data?.cards) return;
    const updated = data.cards.find((c) => c.id === pendingAdvance.cardId);
    if (!updated || updated.updatedAt !== pendingAdvance.oldUpdatedAt) {
      setPendingAdvance(null);
    }
  }, [pendingAdvance, data?.cards]);

  const counts = useMemo(() => {
    if (!data || !profile || isCramMode) return null;
    return computeDeckCounts(data.cards, data.reviewsToday, profile, data.deck);
  }, [data, profile, isCramMode]);

  const nextCard = useMemo(() => {
    if (!data || !profile) return null;
    if (isCramMode) {
      const nextId = cramQueue?.[0];
      if (!nextId) return null;
      return data.cards.find((c) => c.id === nextId && !c.suspended) ?? null;
    }
    const candidates = pendingAdvance
      ? data.cards.filter(
          (c) =>
            !(c.id === pendingAdvance.cardId && c.updatedAt === pendingAdvance.oldUpdatedAt)
        )
      : data.cards;
    return pickNextCard(candidates, data.reviewsToday, profile, data.deck);
  }, [data, profile, pendingAdvance, isCramMode, cramQueue]);

  // Keep current card stable while displayed; never re-pin the card just rated before liveQuery updates
  const activeCard = useMemo(() => {
    if (!data?.cards) return null;
    if (isCramMode) return nextCard;
    if (pinnedCardId) {
      const found = data.cards.find((c) => c.id === pinnedCardId && !c.suspended);
      if (
        found &&
        !(
          pendingAdvance &&
          found.id === pendingAdvance.cardId &&
          found.updatedAt === pendingAdvance.oldUpdatedAt
        )
      ) {
        return found;
      }
    }
    return nextCard;
  }, [data?.cards, pinnedCardId, nextCard, pendingAdvance, isCramMode]);

  // Sync pinned card ID when advancing
  useEffect(() => {
    if (pendingAdvance || isCramMode) return;
    if (activeCard && activeCard.id !== pinnedCardId) {
      setPinnedCardId(activeCard.id);
      setRevealed(false);
      setTypedAnswer("");
      setElapsedSec(0);
      cardStartedAtRef.current = Date.now();
    } else if (!activeCard && pinnedCardId !== null) {
      setPinnedCardId(null);
      setRevealed(false);
      setTypedAnswer("");
    }
  }, [activeCard, pinnedCardId, pendingAdvance, isCramMode]);

  // Live elapsed timer
  useEffect(() => {
    if (!activeCard || revealed || !showAnswerTimer) return;
    const id = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - cardStartedAtRef.current) / 1000));
    }, 500);
    return () => clearInterval(id);
  }, [activeCard, revealed, showAnswerTimer]);

  const previews = useMemo(
    () =>
      activeCard && !isCramMode
        ? previewIntervals(activeCard, Date.now(), {
            scheduler: scheduleOptions.scheduler,
            desiredRetention: scheduleOptions.desiredRetention,
          })
        : null,
    [activeCard, isCramMode, scheduleOptions.scheduler, scheduleOptions.desiredRetention]
  );

  const handleRate = useCallback(
    async (rating: Rating) => {
      if (!activeCard || isRating) return;
      const elapsedMs = Date.now() - cardStartedAtRef.current;

      if (isCramMode) {
        setCramQueue((prev) => {
          if (!prev || prev.length === 0) return prev;
          const [current, ...rest] = prev;
          return rating === 1 ? [...rest, current] : rest;
        });
        setSessionReviewed((n) => n + 1);
        if (rating >= 2) setSessionPassed((n) => n + 1);
        setSessionTotalMs((ms) => ms + elapsedMs);
        setRevealed(false);
        setTypedAnswer("");
        cardStartedAtRef.current = Date.now();
        setElapsedSec(0);
        return;
      }

      setIsRating(true);
      const ratedCard = activeCard;
      try {
        setPendingAdvance({ cardId: ratedCard.id, oldUpdatedAt: ratedCard.updatedAt });
        setPinnedCardId(null);
        setRevealed(false);
        setTypedAnswer("");
        const { previousCard, reviewLog, leechDetected, leechSuspended } = await recordReview({
          card: ratedCard,
          rating,
          elapsedMs,
          options: scheduleOptions,
        });
        if (leechDetected) {
          toast(
            leechSuspended
              ? "Leech detected — card tagged #leech & auto-suspended"
              : "Leech detected — card tagged #leech (consider rewriting)",
            "error"
          );
        }
        setUndoStack((prev) => [
          ...prev.slice(-24),
          { previousCard, reviewLogId: reviewLog.id },
        ]);
        setSessionReviewed((n) => n + 1);
        if (rating >= 2) setSessionPassed((n) => n + 1);
        setSessionTotalMs((ms) => ms + elapsedMs);
        cardStartedAtRef.current = Date.now();
        setElapsedSec(0);
      } catch (err) {
        setPendingAdvance(null);
        setPinnedCardId(ratedCard.id);
        toast(err instanceof Error ? err.message : "Failed to save review", "error");
      } finally {
        setIsRating(false);
      }
    },
    [activeCard, isRating, isCramMode, scheduleOptions, toast]
  );

  const handleUndo = useCallback(async () => {
    if (isCramMode || undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setPendingAdvance(null);
    await undoReview(last.previousCard, last.reviewLogId);
    setUndoStack((prev) => prev.slice(0, -1));
    setSessionReviewed((n) => Math.max(0, n - 1));
    setPinnedCardId(last.previousCard.id);
    setRevealed(false);
    cardStartedAtRef.current = Date.now();
    toast("Undid last review", "info");
  }, [undoStack, isCramMode, toast]);

  const handleToggleStar = useCallback(async () => {
    if (!activeCard) return;
    await updateCard(activeCard.id, { isStarred: !activeCard.isStarred });
    toast(activeCard.isStarred ? "Removed star" : "Starred card", "info");
  }, [activeCard, toast]);

  const handleSuspend = useCallback(async () => {
    if (!activeCard) return;
    await updateCard(activeCard.id, { suspended: true });
    if (isCramMode) {
      setCramQueue((prev) => (prev ? prev.filter((id) => id !== activeCard.id) : prev));
    } else {
      setPinnedCardId(null);
    }
    setRevealed(false);
    toast("Card suspended (un-suspend in Browse)", "info");
  }, [activeCard, isCramMode, toast]);

  // Study keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (anyDialogOpen || isTypingTarget(e.target)) return;
      const isCtrl = e.ctrlKey || e.metaKey;

      if (isCtrl && e.key.toLowerCase() === "z") {
        if (!isCramMode && undoStack.length > 0) {
          e.preventDefault();
          void handleUndo();
        }
        return;
      }

      if (isCtrl || e.altKey || !activeCard) return;

      if (!revealed && (e.code === "Space" || e.key === "Enter")) {
        e.preventDefault();
        setRevealed(true);
        return;
      }

      if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        void handleRate(Number(e.key) as Rating);
        return;
      }

      if (e.key.toLowerCase() === "e") {
        e.preventDefault();
        openEditCard(activeCard.id);
        return;
      }

      if (e.key === "*") {
        e.preventDefault();
        void handleToggleStar();
        return;
      }

      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleSuspend();
        return;
      }

      if (e.key.toLowerCase() === "v" && isTtsSupported()) {
        e.preventDefault();
        const textToRead = revealed
          ? activeCard.answer || activeCard.question
          : activeCard.question;
        speakText(textToRead);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      stopSpeaking();
    };
  }, [
    anyDialogOpen,
    activeCard,
    revealed,
    isCramMode,
    undoStack.length,
    handleRate,
    handleUndo,
    handleToggleStar,
    handleSuspend,
    openEditCard,
  ]);

  if (!deckId && !isCramMode) {
    return (
      <div className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-4 py-12 text-center">
        <p className="text-muted-foreground">No deck selected.</p>
        <Button asChild>
          <Link href="/">Back to Decks</Link>
        </Button>
      </div>
    );
  }

  if (data === null || data === undefined) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Loading study session…
      </div>
    );
  }

  if (deckId && !data.deck) {
    return (
      <div className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-4 py-12 text-center">
        <h2 className="text-lg font-semibold">Deck not found</h2>
        <p className="text-sm text-muted-foreground">
          This deck may have been deleted or belongs to a different profile.
        </p>
        <Button asChild>
          <Link href="/">Back to Decks</Link>
        </Button>
      </div>
    );
  }

  const headerTitle = isCramMode
    ? data.deck
      ? `Cram: ${data.deck.title}`
      : "Custom Study / Cram"
    : data.deck?.title ?? "Study";

  const isCloze = activeCard?.cardType === "cloze";
  const clozeIdx = activeCard?.clozeIndex ?? 1;
  const frontContent = activeCard
    ? isCloze
      ? renderClozeText(activeCard.question, clozeIdx, "front")
      : activeCard.question
    : "";
  const backMainContent = activeCard
    ? isCloze
      ? renderClozeText(activeCard.question, clozeIdx, "back")
      : activeCard.answer
    : "";

  const ratingButtons: Array<{
    rating: Rating;
    label: string;
    cramHint: string;
    className: string;
  }> = [
    {
      rating: 1,
      label: "Again",
      cramHint: "Repeat",
      className:
        "border-red-500/40 bg-red-500/10 text-red-600 hover:bg-red-500/20 dark:text-red-400",
    },
    {
      rating: 2,
      label: "Hard",
      cramHint: "Done",
      className:
        "border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-400",
    },
    {
      rating: 3,
      label: "Good",
      cramHint: "Done",
      className:
        "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400",
    },
    {
      rating: 4,
      label: "Easy",
      cramHint: "Done",
      className:
        "border-blue-500/40 bg-blue-500/10 text-blue-700 hover:bg-blue-500/20 dark:text-blue-400",
    },
  ];

  return (
    <div className="mx-auto flex h-[calc(100vh-6rem)] min-h-0 w-full max-w-3xl flex-col px-4 py-4">
      {/* Header bar */}
      <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="ghost" size="sm" asChild className="px-2">
            <Link href="/" title="Back to Decks">
              <ArrowLeft className="size-4" />
            </Link>
          </Button>
          {isCramMode && <Zap className="size-4 shrink-0 text-amber-500" />}
          <h1 className="truncate text-base font-semibold sm:text-lg">{headerTitle}</h1>
        </div>

        <div className="flex items-center gap-3">
          {isCramMode ? (
            <div className="rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
              {cramQueue?.length ?? 0} left
            </div>
          ) : (
            counts && (
              <div className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold tabular-nums">
                <span
                  className={cn(
                    "text-count-new",
                    activeCard?.state === "new" && "underline underline-offset-4"
                  )}
                >
                  {counts.newCount}
                </span>
                <span className="text-muted-foreground/40">·</span>
                <span
                  className={cn(
                    "text-count-learn",
                    (activeCard?.state === "learning" || activeCard?.state === "relearning") &&
                      "underline underline-offset-4"
                  )}
                >
                  {counts.learnCount}
                </span>
                <span className="text-muted-foreground/40">·</span>
                <span
                  className={cn(
                    "text-count-due",
                    activeCard?.state === "review" && "underline underline-offset-4"
                  )}
                >
                  {counts.dueCount}
                </span>
              </div>
            )
          )}

          {showAnswerTimer && activeCard && (
            <span className="hidden items-center gap-1 text-xs text-muted-foreground tabular-nums sm:inline-flex">
              <Clock className="size-3.5" />
              {elapsedSec}s
            </span>
          )}
        </div>
      </div>

      {/* Main Card Area or Completion State */}
      {!activeCard ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 rounded-2xl border border-border bg-card p-8 text-center shadow-xs">
          <div className="flex size-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-8" />
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-bold">
              {isCramMode
                ? "Cram session complete!"
                : data.cards.length === 0
                  ? "This deck has no cards yet"
                  : "You're all caught up!"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {isCramMode
                ? "Your regular SM-2 schedule was left untouched."
                : data.cards.length === 0
                  ? "Add flashcards to begin studying."
                  : "No new, learning, or due cards remain for today."}
            </p>
          </div>

          {sessionReviewed > 0 && (
            <div className="grid grid-cols-3 gap-4 rounded-lg border border-border bg-muted/40 px-6 py-4 text-center">
              <div>
                <div className="text-xl font-bold tabular-nums">{sessionReviewed}</div>
                <div className="text-xs text-muted-foreground">Reviewed</div>
              </div>
              <div>
                <div className="text-xl font-bold tabular-nums">
                  {Math.round((sessionPassed / sessionReviewed) * 100)}%
                </div>
                <div className="text-xs text-muted-foreground">Recall</div>
              </div>
              <div>
                <div className="text-xl font-bold tabular-nums">
                  {Math.max(1, Math.round(sessionTotalMs / 1000 / 60))}m
                </div>
                <div className="text-xs text-muted-foreground">Time</div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-2">
            {data.deck && (
              <Button onClick={() => openAddCard(data.deck!.id)}>
                <Plus className="size-4" /> Add Cards
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link
                href={
                  data.deck
                    ? `/browse?deckId=${encodeURIComponent(data.deck.id)}`
                    : "/browse"
                }
              >
                <Search className="size-4" /> Browse Cards
              </Link>
            </Button>
            <Button variant="secondary" asChild>
              <Link href="/">Back to Decks</Link>
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div
            className={cn(
              "relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-colors",
              swipeHint === "again" && "border-red-500/60",
              swipeHint === "good" && "border-emerald-500/60",
              swipeHint === "easy" && "border-blue-500/60",
              !swipeHint && "border-border"
            )}
            onTouchStart={(e) => {
              const t = e.touches[0];
              if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchMove={(e) => {
              if (!revealed || !touchStartRef.current) return;
              const t = e.touches[0];
              if (!t) return;
              const dx = t.clientX - touchStartRef.current.x;
              const dy = t.clientY - touchStartRef.current.y;
              if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
                setSwipeHint(dx < 0 ? "again" : "good");
              } else if (dy < -55 && Math.abs(dy) > Math.abs(dx)) {
                setSwipeHint("easy");
              } else {
                setSwipeHint(null);
              }
            }}
            onTouchEnd={(e) => {
              const start = touchStartRef.current;
              touchStartRef.current = null;
              setSwipeHint(null);
              if (!start || !revealed) return;
              const t = e.changedTouches[0];
              if (!t) return;
              const dx = t.clientX - start.x;
              const dy = t.clientY - start.y;
              if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy)) {
                void handleRate(dx < 0 ? 1 : 3);
              } else if (dy < -80 && Math.abs(dy) > Math.abs(dx)) {
                void handleRate(4);
              }
            }}
          >
            {swipeHint && (
              <div
                className={cn(
                  "pointer-events-none absolute top-11 left-1/2 z-10 -translate-x-1/2 rounded-full px-3 py-0.5 text-xs font-semibold uppercase tracking-wide shadow-sm",
                  swipeHint === "again" && "bg-red-500 text-white",
                  swipeHint === "good" && "bg-emerald-500 text-white",
                  swipeHint === "easy" && "bg-blue-500 text-white"
                )}
              >
                {swipeHint}
              </div>
            )}

            {/* Card meta toolbar */}
            <div className="flex shrink-0 items-center justify-between border-b border-border/70 px-4 py-2 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-muted px-1.5 py-0.5 font-medium capitalize text-foreground/80">
                  {isCramMode ? "cram" : activeCard.state}
                </span>
                {!isCramMode && scheduleOptions.scheduler === "fsrs" && (
                  <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-medium text-cyan-700 dark:text-cyan-300">
                    FSRS
                  </span>
                )}
                {isCloze && (
                  <span className="rounded bg-purple-500/15 px-1.5 py-0.5 font-medium text-purple-700 dark:text-purple-300">
                    cloze c{clozeIdx}
                  </span>
                )}
                {activeCard.cardType === "type" && (
                  <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-medium text-indigo-700 dark:text-indigo-300">
                    type-in
                  </span>
                )}
                {activeCard.cardType === "occlusion" && (
                  <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-medium text-rose-700 dark:text-rose-300">
                    occlusion
                  </span>
                )}
                {activeCard.tags.slice(0, 4).map((t) => (
                  <span key={t} className="rounded bg-secondary px-1.5 py-0.5">
                    #{t}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-1">
                {isTtsSupported() && (
                  <button
                    type="button"
                    onClick={() =>
                      speakText(
                        revealed
                          ? activeCard.answer || activeCard.question
                          : activeCard.question
                      )
                    }
                    title="Read aloud (V)"
                    className="rounded p-1.5 hover:bg-accent hover:text-foreground cursor-pointer"
                  >
                    <Volume2 className="size-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleToggleStar()}
                  title="Star card (*)"
                  className={cn(
                    "rounded p-1.5 hover:bg-accent cursor-pointer",
                    activeCard.isStarred && "text-amber-500"
                  )}
                >
                  <Star className={cn("size-3.5", activeCard.isStarred && "fill-current")} />
                </button>
                <button
                  type="button"
                  onClick={() => openEditCard(activeCard.id)}
                  title="Edit card (E)"
                  className="rounded p-1.5 hover:bg-accent hover:text-foreground cursor-pointer"
                >
                  <Pencil className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSuspend()}
                  title="Suspend card (S)"
                  className="rounded p-1.5 hover:bg-accent hover:text-foreground cursor-pointer"
                >
                  <Ban className="size-3.5" />
                </button>
                {!isCramMode && (
                  <button
                    type="button"
                    disabled={undoStack.length === 0}
                    onClick={() => void handleUndo()}
                    title="Undo last review (Ctrl+Z)"
                    className="rounded p-1.5 hover:bg-accent hover:text-foreground disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Undo2 className="size-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Front & Back */}
            <div
              className="flex min-h-0 flex-1 flex-col justify-start gap-5 overflow-y-auto px-6 py-6 sm:px-10"
              onClick={(e) => {
                if (!revealed && activeCard.cardType !== "type" && !isTypingTarget(e.target)) {
                  setRevealed(true);
                }
              }}
            >
              <div className="text-center text-lg sm:text-xl">
                <MarkdownContent content={revealed && isCloze ? backMainContent : frontContent} />
              </div>

              {activeCard.audioMediaId && (
                <AudioAttachmentPlayer mediaId={activeCard.audioMediaId} />
              )}

              {activeCard.cardType === "occlusion" && activeCard.occlusion && (
                <div className="flex justify-center">
                  <OcclusionCardView occlusion={activeCard.occlusion} revealed={revealed} />
                </div>
              )}

              {/* Type-in-the-answer input before reveal */}
              {activeCard.cardType === "type" && !revealed && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setRevealed(true);
                  }}
                  className="mx-auto flex w-full max-w-md flex-col gap-2"
                >
                  <Input
                    value={typedAnswer}
                    onChange={(e) => setTypedAnswer(e.target.value)}
                    placeholder="Type your answer and press Enter…"
                    autoFocus
                    className="text-center font-mono text-base"
                  />
                </form>
              )}

              {/* Character diff for type-in cards after reveal */}
              {activeCard.cardType === "type" && revealed && (() => {
                const diff = diffTypedAnswer(typedAnswer, activeCard.answer);
                return (
                  <div className="mx-auto flex w-full max-w-lg flex-col gap-2 rounded-lg border border-border bg-muted/40 p-4 text-center">
                    <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {diff.exactMatch ? (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          Exact match!
                        </span>
                      ) : diff.normalizedMatch ? (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          Match (case/spacing differs)
                        </span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">
                          Answer Comparison
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-center font-mono text-base break-all">
                      {diff.segments.map((seg, i) => (
                        <span
                          key={i}
                          className={cn(
                            seg.status === "equal" && "text-emerald-700 dark:text-emerald-400",
                            seg.status === "extra" &&
                              "bg-red-500/20 text-red-600 line-through dark:text-red-400 rounded px-0.5",
                            seg.status === "missing" &&
                              "bg-amber-500/20 text-amber-700 dark:text-amber-300 rounded px-0.5 underline"
                          )}
                        >
                          {seg.text}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {revealed && !isCloze && (
                <>
                  <hr className="border-border" />
                  <div className="text-center text-base sm:text-lg">
                    <MarkdownContent content={activeCard.answer} />
                  </div>
                </>
              )}

              {revealed && isCloze && activeCard.answer.trim() && (
                <>
                  <hr className="border-border" />
                  <div className="text-center text-sm text-muted-foreground">
                    <MarkdownContent content={activeCard.answer} />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Bottom Rating Bar */}
          <div className="mt-3 shrink-0">
            {!revealed ? (
              <Button
                size="lg"
                className="h-12 w-full text-base font-semibold"
                onClick={() => setRevealed(true)}
              >
                Show Answer
                {showKeyboardHints && (
                  <kbd className="ml-2 rounded border border-primary-foreground/30 px-1.5 py-0.5 font-mono text-xs font-normal opacity-80">
                    Space
                  </kbd>
                )}
              </Button>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {ratingButtons.map(({ rating, label, cramHint, className }) => (
                  <button
                    key={rating}
                    type="button"
                    disabled={isRating}
                    onClick={() => void handleRate(rating)}
                    className={cn(
                      "flex flex-col items-center justify-center rounded-lg border px-3 py-2.5 font-semibold transition-colors cursor-pointer disabled:opacity-50",
                      className
                    )}
                  >
                    <span className="text-xs font-medium opacity-80 tabular-nums">
                      {isCramMode ? cramHint : previews?.[rating]}
                    </span>
                    <span className="text-sm">{label}</span>
                    {showKeyboardHints && (
                      <kbd className="mt-0.5 rounded border border-current/25 px-1 font-mono text-[10px] opacity-60">
                        {rating}
                      </kbd>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
