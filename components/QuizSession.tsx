"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CancelIcon from "@mui/icons-material/CancelOutlined";
import CheckCircleIcon from "@mui/icons-material/CheckCircleOutlined";
import ReplayIcon from "@mui/icons-material/Replay";
import VolumeUpIcon from "@mui/icons-material/VolumeUpOutlined";
import { Kbd, PageMessage } from "./common";
import { SessionSkeleton } from "./skeletons";
import MarkdownContent from "./MarkdownContent";
import { db } from "@/lib/db/database";
import { buildQuizQuestions, type QuizQuestion } from "@/lib/srs/quiz";
import { getDeckAndDescendantIds } from "@/lib/srs/deckTree";
import { isTtsSupported, speakText, stopSpeaking } from "@/lib/media/tts";
import { useActiveProfile } from "./logic/useActiveProfile";
import { isActivatable, isTypingTarget } from "./logic/handleKeyboard";
import { useFocusRecovery } from "./logic/useFocusRecovery";
import { cn } from "@/lib/utils";

export default function QuizSession() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const quizRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  /** First option, then "Next question", then the main action of the results */
  const mainActionRef = useRef<HTMLButtonElement>(null);
  const deckId = searchParams.get("deckId");
  const limitParam = Math.max(1, Math.min(100, Number(searchParams.get("limit") ?? 15) || 15));
  const profile = useActiveProfile();

  const data = useLiveQuery(async () => {
    if (!profile) return null;
    const allDecks = await db.decks.where("profileId").equals(profile.id).toArray();
    const rootDeck = deckId ? allDecks.find((d) => d.id === deckId) : undefined;
    if (deckId && !rootDeck) return { deck: undefined, cards: [] };

    const scopeIds = new Set(
      rootDeck ? getDeckAndDescendantIds(allDecks, rootDeck.id) : allDecks.map((d) => d.id)
    );
    const allCards = await db.cards.where("profileId").equals(profile.id).toArray();
    return {
      deck: rootDeck,
      cards: allCards.filter((c) => scopeIds.has(c.deckId)),
    };
  }, [deckId, profile]);

  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [missedCards, setMissedCards] = useState<QuizQuestion[]>([]);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (data && questions === null) {
      setQuestions(buildQuizQuestions(data.cards, limitParam));
    }
  }, [data, questions, limitParam]);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const currentQ = questions?.[currentIdx] ?? null;

  const handleSelect = useCallback(
    (optionIdx: number) => {
      if (!currentQ || selectedIdx !== null) return;
      setSelectedIdx(optionIdx);
      if (optionIdx === currentQ.correctIndex) {
        setCorrectCount((c) => c + 1);
      } else {
        setMissedCards((prev) => [...prev, currentQ]);
      }
    },
    [currentQ, selectedIdx]
  );

  const handleNext = useCallback(() => {
    if (!questions || selectedIdx === null) return;
    stopSpeaking();
    if (currentIdx + 1 >= questions.length) {
      setFinished(true);
    } else {
      setCurrentIdx((i) => i + 1);
      setSelectedIdx(null);
    }
  }, [questions, selectedIdx, currentIdx]);

  const handleRestart = (onlyMissed = false) => {
    stopSpeaking();
    const nextList = onlyMissed && missedCards.length > 0
      ? missedCards
      : buildQuizQuestions(data?.cards ?? [], limitParam);
    setQuestions(nextList);
    setCurrentIdx(0);
    setSelectedIdx(null);
    setCorrectCount(0);
    setMissedCards([]);
    setFinished(false);
  };

  useFocusRecovery(
    quizRef,
    mainActionRef,
    `${currentQ ? currentIdx : "loading"}-${selectedIdx !== null}-${finished}`
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === "Escape" && !e.repeat && !document.fullscreenElement) {
        e.preventDefault();
        router.push("/");
        return;
      }
      if (finished || !currentQ) return;

      if (e.repeat && (e.key === "Enter" || e.code === "Space")) {
        // Holding the key must not run through the questions
        e.preventDefault();
        return;
      }

      if (selectedIdx === null && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        const options = Array.from(optionsRef.current?.querySelectorAll("button") ?? []);
        const current = options.findIndex((option) => option === document.activeElement);
        const next = current + (e.key === "ArrowDown" ? 1 : -1);
        e.preventDefault();
        options[Math.max(0, Math.min(options.length - 1, next))]?.focus();
        return;
      }

      if (selectedIdx === null && ["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < currentQ.options.length) {
          e.preventDefault();
          handleSelect(idx);
        }
      } else if (selectedIdx !== null && (e.key === "Enter" || e.code === "Space") && !isActivatable(e.target)) {
        e.preventDefault();
        handleNext();
      } else if (e.key.toLowerCase() === "v" && isTtsSupported()) {
        e.preventDefault();
        speakText(currentQ.prompt);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [finished, currentQ, selectedIdx, handleSelect, handleNext, router]);

  const progressPct = useMemo(() => {
    if (!questions || questions.length === 0) return 0;
    return Math.round(((currentIdx + (selectedIdx !== null ? 1 : 0)) / questions.length) * 100);
  }, [questions, currentIdx, selectedIdx]);

  if (!data || questions === null) {
    return <SessionSkeleton />;
  }

  if (questions.length === 0) {
    return (
      <PageMessage
        title="Not enough cards for a quiz"
        action={
          <Button variant="contained" component={Link} href="/">
            Back to decks
          </Button>
        }
      >
        Quiz mode uses Basic and Type-in cards with both Front and Back populated. Add a couple of
        cards first.
      </PageMessage>
    );
  }

  return (
    <div
      ref={quizRef}
      className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-3 pb-4 sm:px-6"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <IconButton component={Link} href="/" aria-label="Back to decks" edge="start">
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h2" component="h1" noWrap>
            Quiz: {data.deck?.title ?? "All decks"}
          </Typography>
        </div>
        {!finished && (
          <span className="shrink-0 text-sm font-medium text-muted-foreground tabular-nums">
            {currentIdx + 1} / {questions.length}
          </span>
        )}
      </div>

      <LinearProgress
        variant="determinate"
        value={finished ? 100 : progressPct}
        aria-label="Quiz progress"
      />

      {finished ? (
        <Paper
          variant="outlined"
          className="flex flex-1 flex-col items-center justify-center gap-5 p-8 text-center"
        >
          <div className="text-5xl font-medium tabular-nums">
            {Math.round((correctCount / questions.length) * 100)}%
          </div>
          <Typography variant="body2" color="textSecondary">
            You answered <strong>{correctCount}</strong> of <strong>{questions.length}</strong>{" "}
            correctly.
          </Typography>
          <div className="flex flex-wrap justify-center gap-2">
            {missedCards.length > 0 && (
              <Button
                ref={mainActionRef}
                variant="contained"
                startIcon={<ReplayIcon />}
                onClick={() => handleRestart(true)}
              >
                Retry missed ({missedCards.length})
              </Button>
            )}
            <Button
              ref={missedCards.length > 0 ? undefined : mainActionRef}
              variant="tonal"
              onClick={() => handleRestart(false)}
            >
              New quiz
            </Button>
            <Button component={Link} href="/">
              Back to decks
            </Button>
          </div>
        </Paper>
      ) : (
        currentQ && (
          <div className="flex flex-1 flex-col gap-4">
            <Paper variant="outlined" className="relative rounded-2xl px-12 py-10 text-center">
              {isTtsSupported() && (
                <IconButton
                  onClick={() => speakText(currentQ.prompt)}
                  title="Read aloud (V)"
                  aria-label="Read aloud"
                  className="absolute top-2 right-2"
                >
                  <VolumeUpIcon />
                </IconButton>
              )}
              <div className="text-lg sm:text-xl">
                <MarkdownContent content={currentQ.prompt} />
              </div>
            </Paper>

            <div ref={optionsRef} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {currentQ.options.map((opt, idx) => {
                const isSelected = selectedIdx === idx;
                const isCorrect = opt.isCorrect;
                const showResult = selectedIdx !== null;
                return (
                  <ButtonBase
                    key={idx}
                    ref={idx === 0 && !showResult ? mainActionRef : undefined}
                    disabled={showResult}
                    onClick={() => handleSelect(idx)}
                    className={cn(
                      "flex items-start justify-start gap-3 rounded-xl border p-4 text-left text-sm transition-colors",
                      !showResult && "border-outline bg-card hover:bg-muted",
                      showResult && isCorrect && "border-good bg-good/10 text-good",
                      showResult && isSelected && !isCorrect && "border-again bg-again/10 text-again",
                      showResult && !isSelected && !isCorrect && "border-border bg-card opacity-60"
                    )}
                  >
                    <Kbd className="mt-0.5 shrink-0">{idx + 1}</Kbd>
                    <div className="min-w-0 flex-1">
                      <MarkdownContent content={opt.text} />
                    </div>
                    {showResult && isCorrect && (
                      <CheckCircleIcon fontSize="small" titleAccess="Correct answer" />
                    )}
                    {showResult && isSelected && !isCorrect && (
                      <CancelIcon fontSize="small" titleAccess="Your answer, incorrect" />
                    )}
                  </ButtonBase>
                );
              })}
            </div>

            {selectedIdx !== null && (
              <Button
                ref={mainActionRef}
                variant="contained"
                size="large"
                fullWidth
                className="mt-auto h-14 text-base"
                onClick={handleNext}
              >
                {currentIdx + 1 >= questions.length ? "View results" : "Next question"}
              </Button>
            )}
          </div>
        )
      )}
    </div>
  );
}
