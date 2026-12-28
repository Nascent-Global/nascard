"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CheckCircleIcon from "@mui/icons-material/CheckCircleOutlined";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import UndoIcon from "@mui/icons-material/Undo";
import { Kbd, PageMessage } from "./common";
import { SessionSkeleton } from "./skeletons";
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
import { isActivatable, isTypingTarget } from "./logic/handleKeyboard";
import { useFocusRecovery } from "./logic/useFocusRecovery";
import { cn } from "@/lib/utils";

interface UndoEntry {
  previousCard: Card;
  reviewLogId: string;
}

export default function StudySession() {
  const router = useRouter();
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
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [swipeHint, setSwipeHint] = useState<"again" | "good" | "easy" | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const cardStartedAtRef = useRef<number>(Date.now());
  const sessionRef = useRef<HTMLDivElement>(null);
  const cardScrollRef = useRef<HTMLDivElement>(null);
  /** The main action of the current step: show the answer, rate it Good, or leave */
  const mainActionRef = useRef<HTMLButtonElement & HTMLAnchorElement>(null);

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

  useFocusRecovery(
    sessionRef,
    mainActionRef,
    `${data ? "ready" : "loading"}-${activeCard?.id ?? "done"}-${revealed}-${sessionReviewed}`
  );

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

      if (isCtrl || e.altKey) return;

      // Full screen has its own use for Escape
      if (e.key === "Escape" && !e.repeat && !document.fullscreenElement) {
        e.preventDefault();
        router.push("/");
        return;
      }

      if (!activeCard) return;

      if (e.code === "Space" || e.key === "Enter") {
        if (e.repeat) {
          // Holding the key must not run through the cards
          e.preventDefault();
        } else if (!revealed && !isActivatable(e.target)) {
          e.preventDefault();
          setRevealed(true);
        }
        return;
      }

      const scrollBy = { ArrowDown: 0.2, ArrowUp: -0.2, PageDown: 0.9, PageUp: -0.9 }[e.key];
      if (scrollBy !== undefined && !(e.target instanceof HTMLMediaElement)) {
        const card = cardScrollRef.current;
        e.preventDefault();
        card?.scrollBy({ top: card.clientHeight * scrollBy });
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
    router,
  ]);

  const backToDecks = (
    <Button ref={mainActionRef} variant="contained" component={Link} href="/">
      Back to decks
    </Button>
  );

  if (!deckId && !isCramMode) {
    return <PageMessage title="No deck selected" action={backToDecks} />;
  }

  if (data === null || data === undefined) {
    return <SessionSkeleton />;
  }

  if (deckId && !data.deck) {
    return (
      <PageMessage title="Deck not found" action={backToDecks}>
        This deck may have been deleted or belongs to a different profile.
      </PageMessage>
    );
  }

  const selectAction = (action: () => void) => {
    setMenuAnchor(null);
    // Let the menu hand focus back first, or it steals it from the dialog being opened
    setTimeout(action, 0);
  };

  const headerTitle = isCramMode
    ? data.deck
      ? data.deck.title
      : "Custom study"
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

  const remaining = isCramMode
    ? cramQueue?.length ?? 0
    : counts
      ? counts.newCount + counts.learnCount + counts.dueCount
      : 0;
  const progressPct =
    sessionReviewed + remaining > 0
      ? Math.round((sessionReviewed / (sessionReviewed + remaining)) * 100)
      : 0;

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
      className: "bg-again/10 text-again hover:bg-again/16",
    },
    {
      rating: 2,
      label: "Hard",
      cramHint: "Done",
      className: "bg-hard/10 text-hard hover:bg-hard/16",
    },
    {
      rating: 3,
      label: "Good",
      cramHint: "Done",
      className: "bg-good/10 text-good hover:bg-good/16",
    },
    {
      rating: 4,
      label: "Easy",
      cramHint: "Done",
      className: "bg-easy/10 text-easy hover:bg-easy/16",
    },
  ];

  return (
    <div
      ref={sessionRef}
      className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col gap-4 px-4 py-3 sm:px-6 sm:py-5"
    >
      {/* Header bar */}
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <IconButton component={Link} href="/" aria-label="Back to decks" title="Back to decks (Esc)" edge="start">
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h2" component="h1" noWrap>
            {headerTitle}
          </Typography>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <span className="mr-2 text-sm text-muted-foreground tabular-nums">
            {showAnswerTimer && activeCard && (
              <span className="mr-4 hidden sm:inline">{elapsedSec}s</span>
            )}
            {remaining} left
          </span>
          {!isCramMode && undoStack.length > 0 && (
            <IconButton
              onClick={() => void handleUndo()}
              title="Undo last review (Ctrl+Z)"
              aria-label="Undo last review"
            >
              <UndoIcon />
            </IconButton>
          )}
          {activeCard && (
            <>
              <IconButton
                onClick={(e) => setMenuAnchor(e.currentTarget)}
                aria-haspopup="menu"
                aria-expanded={menuAnchor !== null}
                aria-label="Card actions"
              >
                <MoreVertIcon />
              </IconButton>
              <Menu
                anchorEl={menuAnchor}
                open={menuAnchor !== null}
                onClose={() => setMenuAnchor(null)}
              >
                <MenuItem onClick={() => selectAction(() => openEditCard(activeCard.id))}>
                  Edit card
                </MenuItem>
                <MenuItem onClick={() => selectAction(() => void handleToggleStar())}>
                  {activeCard.isStarred ? "Remove star" : "Star card"}
                </MenuItem>
                {isTtsSupported() && (
                  <MenuItem
                    onClick={() =>
                      selectAction(() =>
                        speakText(
                          revealed
                            ? activeCard.answer || activeCard.question
                            : activeCard.question
                        )
                      )
                    }
                  >
                    Read aloud
                  </MenuItem>
                )}
                <MenuItem onClick={() => selectAction(() => void handleSuspend())}>
                  Suspend card
                </MenuItem>
              </Menu>
            </>
          )}
        </div>
      </div>

      {activeCard && (
        <LinearProgress
          variant="determinate"
          value={progressPct}
          aria-label="Session progress"
          className="shrink-0"
        />
      )}

      {/* Main Card Area or Completion State */}
      {!activeCard ? (
        <Paper
          variant="outlined"
          className="flex flex-1 flex-col items-center justify-center gap-5 overflow-y-auto p-6 text-center"
        >
          <div className="flex size-16 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand">
            <CheckCircleIcon fontSize="large" />
          </div>
          <div className="flex flex-col gap-1">
            <Typography variant="h2">
              {isCramMode
                ? "Cram session complete!"
                : data.cards.length === 0
                  ? "This deck has no cards yet"
                  : "You're all caught up!"}
            </Typography>
            <Typography variant="body2" color="textSecondary">
              {isCramMode
                ? "Your regular review schedule was left untouched."
                : data.cards.length === 0
                  ? "Add flashcards to begin studying."
                  : "No new, learning, or due cards remain for today."}
            </Typography>
          </div>

          {sessionReviewed > 0 && (
            <dl className="grid grid-cols-3 gap-8 rounded-xl bg-muted px-8 py-4">
              {[
                ["Reviewed", String(sessionReviewed)],
                ["Recall", `${Math.round((sessionPassed / sessionReviewed) * 100)}%`],
                ["Time", `${Math.max(1, Math.round(sessionTotalMs / 1000 / 60))}m`],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-col-reverse">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-xl font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="flex flex-wrap justify-center gap-2">
            {data.deck && data.cards.length === 0 ? (
              <>
                <Button component={Link} href="/">
                  Back to decks
                </Button>
                <Button
                  ref={mainActionRef}
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => openAddCard(data.deck!.id)}
                >
                  Add cards
                </Button>
              </>
            ) : (
              backToDecks
            )}
          </div>
        </Paper>
      ) : (
        <>
          <Paper
            variant="outlined"
            className={cn(
              "relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl transition-colors",
              swipeHint === "again" && "border-again",
              swipeHint === "good" && "border-good",
              swipeHint === "easy" && "border-easy"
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
                  "pointer-events-none absolute top-4 left-1/2 z-10 -translate-x-1/2 rounded-full px-4 py-1 text-sm font-medium text-background capitalize",
                  swipeHint === "again" && "bg-again",
                  swipeHint === "good" && "bg-good",
                  swipeHint === "easy" && "bg-easy"
                )}
              >
                {swipeHint}
              </div>
            )}

            {/* Front & Back */}
            <div
              ref={cardScrollRef}
              className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-6 py-10 sm:px-12 [&>:first-child]:mt-auto [&>:last-child]:mb-auto"
              onClick={(e) => {
                if (!revealed && activeCard.cardType !== "type" && !isTypingTarget(e.target)) {
                  setRevealed(true);
                }
              }}
            >
              <div className="text-center text-xl sm:text-2xl">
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
                  <TextField
                    label="Your answer"
                    value={typedAnswer}
                    onChange={(e) => setTypedAnswer(e.target.value)}
                    onKeyDown={(e) => {
                      // Leaves the field, so the card shortcuts work again
                      if (e.key === "Escape") (e.target as HTMLElement).blur();
                    }}
                    helperText="Press Enter to check"
                    autoFocus
                    autoComplete="off"
                    slotProps={{ htmlInput: { className: "font-mono" } }}
                  />
                </form>
              )}

              {/* Character diff for type-in cards after reveal */}
              {activeCard.cardType === "type" && revealed && (() => {
                const diff = diffTypedAnswer(typedAnswer, activeCard.answer);
                return (
                  <div className="mx-auto flex w-full max-w-lg flex-col gap-2 rounded-xl bg-muted p-4 text-center">
                    <div className="text-sm font-medium">
                      {diff.exactMatch ? (
                        <span className="text-good">
                          Exact match!
                        </span>
                      ) : diff.normalizedMatch ? (
                        <span className="text-good">
                          Match (case/spacing differs)
                        </span>
                      ) : (
                        <span className="text-hard">
                          Answer comparison
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-center font-mono text-base break-all">
                      {diff.segments.map((seg, i) => (
                        <span
                          key={i}
                          className={cn(
                            seg.status === "equal" && "text-good",
                            seg.status === "extra" &&
                              "rounded bg-again/15 px-0.5 text-again line-through",
                            seg.status === "missing" &&
                              "rounded bg-hard/15 px-0.5 text-hard underline"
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
                  <Divider />
                  <div className="text-center text-lg sm:text-xl">
                    <MarkdownContent content={activeCard.answer} />
                  </div>
                </>
              )}

              {revealed && isCloze && activeCard.answer.trim() && (
                <>
                  <Divider />
                  <div className="text-center text-sm text-muted-foreground">
                    <MarkdownContent content={activeCard.answer} />
                  </div>
                </>
              )}
            </div>
          </Paper>

          {/* Bottom Rating Bar */}
          <div className="shrink-0">
            {!revealed ? (
              <Button
                ref={activeCard.cardType === "type" ? undefined : mainActionRef}
                variant="contained"
                size="large"
                fullWidth
                className="h-14 text-base"
                onClick={() => setRevealed(true)}
              >
                Show answer
                {showKeyboardHints && <Kbd className="ml-3">Space</Kbd>}
              </Button>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {ratingButtons.map(({ rating, label, cramHint, className }) => (
                  <ButtonBase
                    key={rating}
                    ref={rating === 3 ? mainActionRef : undefined}
                    disabled={isRating}
                    onClick={() => void handleRate(rating)}
                    className={cn(
                      "flex h-16 flex-col rounded-2xl font-medium transition-colors disabled:opacity-50",
                      className
                    )}
                  >
                    <span className="flex items-center gap-2">
                      {label}
                      {showKeyboardHints && <Kbd className="hidden sm:inline">{rating}</Kbd>}
                    </span>
                    <span className="text-xs tabular-nums">
                      {isCramMode ? cramHint : previews?.[rating]}
                    </span>
                  </ButtonBase>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
