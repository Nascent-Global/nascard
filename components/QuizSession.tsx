"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, CheckCircle2, RotateCcw, Volume2, XCircle } from "lucide-react";
import { Button } from "./ui/button";
import MarkdownContent from "./MarkdownContent";
import { db } from "@/lib/db/database";
import { buildQuizQuestions, type QuizQuestion } from "@/lib/srs/quiz";
import { getDeckAndDescendantIds } from "@/lib/srs/deckTree";
import { isTtsSupported, speakText, stopSpeaking } from "@/lib/media/tts";
import { useActiveProfile } from "./logic/useActiveProfile";
import { isTypingTarget } from "./logic/handleKeyboard";
import { cn } from "@/lib/utils";

export default function QuizSession() {
  const searchParams = useSearchParams();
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || finished || !currentQ) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (selectedIdx === null && ["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < currentQ.options.length) {
          e.preventDefault();
          handleSelect(idx);
        }
      } else if (selectedIdx !== null && (e.key === "Enter" || e.code === "Space")) {
        e.preventDefault();
        handleNext();
      } else if (e.key.toLowerCase() === "v" && isTtsSupported()) {
        e.preventDefault();
        speakText(currentQ.prompt);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [finished, currentQ, selectedIdx, handleSelect, handleNext]);

  const progressPct = useMemo(() => {
    if (!questions || questions.length === 0) return 0;
    return Math.round(((currentIdx + (selectedIdx !== null ? 1 : 0)) / questions.length) * 100);
  }, [questions, currentIdx, selectedIdx]);

  if (!data || questions === null) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Preparing quiz…
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-4 py-12 text-center">
        <h1 className="text-lg font-semibold">Not enough cards for a quiz</h1>
        <p className="text-sm text-muted-foreground">
          Quiz mode uses Basic and Type-in cards with both Front and Back populated. Add a couple of cards first.
        </p>
        <Button asChild>
          <Link href="/">Back to Decks</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="ghost" size="sm" asChild className="px-2">
            <Link href="/">
              <ArrowLeft className="size-4" />
            </Link>
          </Button>
          <h1 className="truncate text-base font-semibold sm:text-lg">
            Quiz: {data.deck?.title ?? "All Decks"}
          </h1>
        </div>
        {!finished && (
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {currentIdx + 1} / {questions.length}
          </span>
        )}
      </div>

      {/* Progress bar */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full bg-primary transition-all"
          style={{ width: `${finished ? 100 : progressPct}%` }}
        />
      </div>

      {finished ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 rounded-2xl border border-border bg-card p-8 text-center shadow-xs">
          <div className="text-4xl font-extrabold tabular-nums">
            {Math.round((correctCount / questions.length) * 100)}%
          </div>
          <div className="text-sm text-muted-foreground">
            You answered <strong>{correctCount}</strong> of <strong>{questions.length}</strong> correctly.
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {missedCards.length > 0 && (
              <Button onClick={() => handleRestart(true)}>
                <RotateCcw className="size-4" /> Retry Missed ({missedCards.length})
              </Button>
            )}
            <Button variant="outline" onClick={() => handleRestart(false)}>
              New Quiz
            </Button>
            <Button variant="secondary" asChild>
              <Link href="/">Back to Decks</Link>
            </Button>
          </div>
        </div>
      ) : (
        currentQ && (
          <div className="flex flex-1 flex-col gap-4">
            <div className="relative rounded-2xl border border-border bg-card px-6 py-8 text-center shadow-sm">
              {isTtsSupported() && (
                <button
                  type="button"
                  onClick={() => speakText(currentQ.prompt)}
                  title="Read aloud (V)"
                  className="absolute right-3 top-3 rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                >
                  <Volume2 className="size-4" />
                </button>
              )}
              <div className="text-lg sm:text-xl">
                <MarkdownContent content={currentQ.prompt} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {currentQ.options.map((opt, idx) => {
                const isSelected = selectedIdx === idx;
                const isCorrect = opt.isCorrect;
                const showResult = selectedIdx !== null;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={showResult}
                    onClick={() => handleSelect(idx)}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border p-4 text-left text-sm transition-colors cursor-pointer disabled:cursor-default",
                      !showResult && "border-border bg-card hover:bg-accent",
                      showResult && isCorrect && "border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
                      showResult && isSelected && !isCorrect && "border-red-500 bg-red-500/15 text-red-700 dark:text-red-300",
                      showResult && !isSelected && !isCorrect && "border-border bg-card opacity-50"
                    )}
                  >
                    <kbd className="mt-0.5 shrink-0 rounded border border-current/25 px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                      {idx + 1}
                    </kbd>
                    <div className="min-w-0 flex-1">
                      <MarkdownContent content={opt.text} />
                    </div>
                    {showResult && isCorrect && (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {showResult && isSelected && !isCorrect && (
                      <XCircle className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedIdx !== null && (
              <Button size="lg" className="mt-auto w-full" onClick={handleNext}>
                {currentIdx + 1 >= questions.length ? "View Results" : "Next Question"}
              </Button>
            )}
          </div>
        )
      )}
    </div>
  );
}
