"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
import CloseIcon from "@mui/icons-material/Close";
import EditIcon from "@mui/icons-material/EditOutlined";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import StarIcon from "@mui/icons-material/Star";
import UndoIcon from "@mui/icons-material/Undo";
import VolumeUpIcon from "@mui/icons-material/VolumeUpOutlined";
import Link from "./AppLink";
import { Kbd, PageMessage, Tag } from "./common";
import { SessionSkeleton } from "./skeletons";
import SessionComplete from "./SessionComplete";
import MarkdownContent from "./MarkdownContent";
import OcclusionCardView from "./OcclusionCardView";
import AudioAttachmentPlayer from "./AudioAttachmentPlayer";
import { recordReview, undoReview, updateCard } from "@/lib/db/database";
import type { Card, Rating } from "@/lib/db/types";
import { computeDeckCounts, getStudyDayStart, pickNextCard, previewIntervals } from "@/lib/srs/sm2";
import { renderClozeText } from "@/lib/srs/cloze";
import { readsBetterLeftAligned } from "@/lib/srs/cardLayout";
import { diffTypedAnswer } from "@/lib/srs/diff";
import { getDeckAndDescendantIds } from "@/lib/srs/deckTree";
import { isTtsSupported, speakText, stopSpeaking } from "@/lib/media/tts";
import { useAppStore } from "@/store/appStore";
import { useActiveProfile } from "./logic/useActiveProfile";
import { isActivatable, isTypingTarget } from "./logic/handleKeyboard";
import { useProfileRows } from "./logic/useProfileRows";
import { useSessionExit } from "./logic/useSessionExit";
import { useFocusRecovery } from "./logic/useFocusRecovery";
import { cn } from "@/lib/utils";

interface UndoEntry {
  previousCard: Card;
  reviewLogId: string;
}

/** Each deck or custom study link is a new session, with its own progress and undo history */
export default function StudySession() {
  const searchParams = useSearchParams();
  return <Session key={searchParams.toString()} />;
}

function Session() {
  const router = useRouter();
  const exit = useSessionExit();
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
    ],
  );

  const anyDialogOpen = isCardDialogOpen || isPreferencesOpen || isImportExportOpen || isAboutOpen;

  // Changes after every rating, but only the rated card is read again
  const rows = useProfileRows(profile?.id);
  const data = useMemo(() => {
    if (!profile || !rows) return undefined;
    if (!deckId && !isCramMode) return null;

    const rootDeck = deckId ? rows.decks.find((d) => d.id === deckId) : undefined;
    if (deckId && !rootDeck) return { deck: undefined, cards: [], reviewsToday: [] };

    const scope = new Set(
      rootDeck ? getDeckAndDescendantIds(rows.decks, rootDeck.id) : rows.decks.map((d) => d.id),
    );
    const dayStart = getStudyDayStart(Date.now(), profile.dayRolloverHour);
    return {
      deck: rootDeck,
      cards: rows.cards.filter((c) => scope.has(c.deckId)),
      reviewsToday: rows.recentReviews.filter(
        (r) => r.reviewedAt >= dayStart && scope.has(r.deckId),
      ),
    };
  }, [deckId, isCramMode, profile, rows]);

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
          (c) => !(c.id === pendingAdvance.cardId && c.updatedAt === pendingAdvance.oldUpdatedAt),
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

  // Starts over with each new card. Not when it is pinned, which happens once the last rating is
  // saved: the answer can be open by then.
  const shownCardIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeCard || isCramMode || activeCard.id === shownCardIdRef.current) return;
    shownCardIdRef.current = activeCard.id;
    setRevealed(false);
    setTypedAnswer("");
    setElapsedSec(0);
    cardStartedAtRef.current = Date.now();
  }, [activeCard, isCramMode]);

  // Sync pinned card ID when advancing
  useEffect(() => {
    if (pendingAdvance || isCramMode) return;
    if (activeCard && activeCard.id !== pinnedCardId) {
      setPinnedCardId(activeCard.id);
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
    [activeCard, isCramMode, scheduleOptions.scheduler, scheduleOptions.desiredRetention],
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
        cardStartedAtRef.current = Date.now();
        setElapsedSec(0);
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
            "error",
          );
        }
        setUndoStack((prev) => [...prev.slice(-24), { previousCard, reviewLogId: reviewLog.id }]);
        setSessionReviewed((n) => n + 1);
        if (rating >= 2) setSessionPassed((n) => n + 1);
        setSessionTotalMs((ms) => ms + elapsedMs);
      } catch (err) {
        setPendingAdvance(null);
        setPinnedCardId(ratedCard.id);
        toast(err instanceof Error ? err.message : "Failed to save review", "error");
      } finally {
        setIsRating(false);
      }
    },
    [activeCard, isRating, isCramMode, scheduleOptions, toast],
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
    setTypedAnswer("");
    setElapsedSec(0);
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

  // Right after a rating there can be no card for a moment, until the saved review comes back
  const isComplete =
    Boolean(data) &&
    !activeCard &&
    !pendingAdvance &&
    !isRating &&
    (!isCramMode || cramQueue !== null);

  useFocusRecovery(
    sessionRef,
    mainActionRef,
    `${isComplete ? "complete" : "studying"}-${activeCard?.id ?? "none"}-${revealed}-${sessionReviewed}`,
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
        router.push(exit.href);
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
    exit.href,
  ]);

  const backButton = (
    <Button ref={mainActionRef} variant="contained" component={Link} href={exit.href}>
      {exit.label}
    </Button>
  );

  if (!deckId && !isCramMode) {
    return <PageMessage title="No subject selected" action={backButton} />;
  }

  if (data === null || data === undefined) {
    return <SessionSkeleton />;
  }

  if (deckId && !data.deck) {
    return (
      <PageMessage title="Subject not found" action={backButton}>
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
    : (data.deck?.title ?? "Study");

  if (isComplete && data.deck && data.cards.length === 0) {
    return (
      <PageMessage
        title="No cards yet"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button component={Link} href={exit.href}>
              {exit.label}
            </Button>
            <Button
              ref={mainActionRef}
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => openAddCard(data.deck!.id)}
            >
              Add cards
            </Button>
          </div>
        }
      />
    );
  }

  if (isComplete) {
    return (
      <SessionComplete
        deckTitle={headerTitle}
        isCram={isCramMode}
        reviewed={sessionReviewed}
        passed={sessionPassed}
        totalMs={sessionTotalMs}
        onUndo={!isCramMode && undoStack.length > 0 ? () => void handleUndo() : undefined}
        mainActionRef={mainActionRef}
      />
    );
  }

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

  // Both sides together: a centered question above a left-aligned answer looks broken
  const alignment =
    readsBetterLeftAligned(activeCard?.question ?? "") ||
    readsBetterLeftAligned(activeCard?.answer ?? "")
      ? "text-left"
      : "text-center";

  const remaining = isCramMode
    ? (cramQueue?.length ?? 0)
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
      className: "bg-again/10 text-again hover:bg-again/16 border-again/25",
    },
    {
      rating: 2,
      label: "Hard",
      cramHint: "Done",
      className: "bg-hard/10 text-hard hover:bg-hard/16 border-hard/25",
    },
    {
      rating: 3,
      label: "Good",
      cramHint: "Done",
      className: "bg-good/10 text-good hover:bg-good/16 border-good/25",
    },
    {
      rating: 4,
      label: "Easy",
      cramHint: "Done",
      className: "bg-easy/10 text-easy hover:bg-easy/16 border-easy/25",
    },
  ];

  return (
    <div
      ref={sessionRef}
      className="mx-auto flex h-full min-h-0 w-full max-w-[53rem] flex-col gap-4 px-4 py-3 sm:px-6 sm:py-5"
    >
      <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3">
        <IconButton
          component={Link}
          href={exit.href}
          aria-label={exit.label}
          title={`${exit.label} (Esc)`}
          edge="start"
          className="justify-self-start"
        >
          <CloseIcon />
        </IconButton>
        <div className="min-w-0 text-center">
          <Typography variant="h3" component="h1" noWrap>
            {headerTitle}
          </Typography>
          {isCramMode && data.deck && <p className="text-xs text-muted-foreground">Custom study</p>}
        </div>
        <div className="flex items-center justify-self-end">
          {showAnswerTimer && activeCard && (
            <span className="mr-2 hidden text-sm text-muted-foreground tabular-nums sm:inline">
              {elapsedSec}s
            </span>
          )}
          {activeCard && (
            <>
              <IconButton
                onClick={(e) => setMenuAnchor(e.currentTarget)}
                aria-haspopup="menu"
                aria-expanded={menuAnchor !== null}
                aria-label="Card actions"
                edge="end"
              >
                <MoreHorizIcon />
              </IconButton>
              <Menu
                anchorEl={menuAnchor}
                open={menuAnchor !== null}
                onClose={() => setMenuAnchor(null)}
              >
                <MenuItem onClick={() => selectAction(() => void handleSuspend())}>
                  Suspend card
                </MenuItem>
              </Menu>
            </>
          )}
        </div>
      </header>

      {activeCard && (
        <div className="flex shrink-0 items-center gap-3">
          <LinearProgress
            variant="determinate"
            value={progressPct}
            aria-label="Session progress"
            className="flex-1"
          />
          <span className="text-sm text-muted-foreground tabular-nums">{remaining} left</span>
        </div>
      )}

      {activeCard && (
        <>
          <Paper
            variant="outlined"
            className={cn(
              "relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl transition-colors",
              swipeHint === "again" && "border-again",
              swipeHint === "good" && "border-good",
              swipeHint === "easy" && "border-easy",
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
                  swipeHint === "easy" && "bg-easy",
                )}
              >
                {swipeHint}
              </div>
            )}

            <div className="flex shrink-0 items-center justify-between gap-3 pt-3 pr-3 pl-5">
              <div className="flex min-w-0 flex-wrap gap-1 overflow-hidden">
                {activeCard.tags.slice(0, 3).map((t) => (
                  <Tag key={t} className="text-muted-foreground">
                    #{t}
                  </Tag>
                ))}
              </div>
              <div className="flex shrink-0">
                {isTtsSupported() && (
                  <IconButton
                    size="small"
                    onClick={() =>
                      speakText(
                        revealed ? activeCard.answer || activeCard.question : activeCard.question,
                      )
                    }
                    title="Read aloud (V)"
                    aria-label="Read aloud"
                  >
                    <VolumeUpIcon fontSize="small" />
                  </IconButton>
                )}
                <IconButton
                  size="small"
                  onClick={() => void handleToggleStar()}
                  title="Star card (*)"
                  aria-label="Star card"
                  aria-pressed={activeCard.isStarred}
                >
                  {activeCard.isStarred ? (
                    <StarIcon fontSize="small" className="text-hard" />
                  ) : (
                    <StarBorderIcon fontSize="small" />
                  )}
                </IconButton>
              </div>
            </div>

            {/* Front & Back */}
            <div
              ref={cardScrollRef}
              className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-5 py-6 sm:px-12 sm:pb-10 [&>:first-child]:mt-auto [&>:last-child]:mb-auto"
              onClick={(e) => {
                if (!revealed && activeCard.cardType !== "type" && !isTypingTarget(e.target)) {
                  setRevealed(true);
                }
              }}
            >
              <div
                className={cn(
                  alignment,
                  alignment === "text-center"
                    ? "text-xl font-semibold tracking-tight sm:text-[1.75rem] sm:leading-snug"
                    : cn(
                        "text-lg",
                        !readsBetterLeftAligned(activeCard.question) && "font-semibold"
                      )
                )}
              >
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
                    autoFocus
                    autoComplete="off"
                    slotProps={{ htmlInput: { className: "font-mono" } }}
                  />
                </form>
              )}

              {/* Character diff for type-in cards after reveal */}
              {activeCard.cardType === "type" &&
                revealed &&
                (() => {
                  const diff = diffTypedAnswer(typedAnswer, activeCard.answer);
                  return (
                    <div className="mx-auto flex w-full max-w-lg flex-col gap-2 rounded-xl bg-muted p-4 text-center">
                      <div className="text-sm font-medium">
                        {diff.exactMatch ? (
                          <span className="text-good">Exact match!</span>
                        ) : diff.normalizedMatch ? (
                          <span className="text-good">Match (case/spacing differs)</span>
                        ) : (
                          <span className="text-hard">Answer comparison</span>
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
                                "rounded bg-hard/15 px-0.5 text-hard underline",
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
                  <div
                    className={cn(
                      alignment,
                      "text-lg",
                      alignment === "text-center" && "sm:text-xl",
                    )}
                  >
                    <MarkdownContent content={activeCard.answer} />
                  </div>
                </>
              )}

              {revealed && isCloze && activeCard.answer.trim() && (
                <>
                  <Divider />
                  <div className={cn(alignment, "text-base text-muted-foreground")}>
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
                {showKeyboardHints && <Kbd className="ml-3 hidden sm:inline">Space</Kbd>}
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
                      "flex h-16 flex-col rounded-lg border font-medium transition-colors disabled:opacity-50",
                      className,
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

          <div className="-mt-2 flex shrink-0 justify-center gap-1">
            {!isCramMode && (
              <Button
                size="small"
                color="secondary"
                startIcon={<UndoIcon />}
                disabled={undoStack.length === 0}
                onClick={() => void handleUndo()}
                title="Undo last review (Ctrl+Z)"
              >
                Undo
              </Button>
            )}
            <Button
              size="small"
              color="secondary"
              startIcon={<EditIcon />}
              onClick={() => openEditCard(activeCard.id)}
              title="Edit card (E)"
            >
              Edit
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
