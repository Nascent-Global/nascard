"use client";

import type { Ref } from "react";
import Link from "next/link";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import CloseIcon from "@mui/icons-material/Close";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import UndoIcon from "@mui/icons-material/Undo";
import { getDeckLeafName } from "@/lib/srs/deckTree";
import { useActiveProfile } from "./logic/useActiveProfile";
import { useSessionExit } from "./logic/useSessionExit";
import { useDeckOverview } from "./logic/useDeckOverview";

/** Stacked flashcards: broken ink lines, with the yellow printed slightly out of register */
function StackedCardsIllustration() {
  return (
    <svg
      viewBox="0 0 204 146"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-auto w-40 sm:w-44"
    >
      {/* The cards underneath */}
      <path d="M38 72 100 108 166 62 166 90 100 136 38 100Z" className="fill-card" stroke="none" />
      <path d="M37 82 91 113.5M98 117.5 101 118 141 90.5M148 85.5 167 72" />
      <path d="M37 91 74 112.5M81 116.5 100 127.5 167 81" />
      <path d="M37 100 100 136.5 128 117M135 112 167 90" />

      {/* The top card */}
      <path d="M43 75 107 30 170 64 104 110Z" className="fill-brand" stroke="none" />
      <path d="M36 72Q69 47 103 25M109 26Q139 42 167 61Q135 85 101 108M94 105Q66 90 41 76" />

      {/* Its label, with the checkmark */}
      <path d="M65 71 104 44 141 65 102 92Z" className="fill-card" stroke="none" />
      <path d="M64 70Q84 55 103 43Q122 53 140 64M136 68Q119 80 102 91.5Q85 82 69 73" />
      <path d="M90 67 99 76 118 57" strokeWidth="2.5" />
    </svg>
  );
}

function NextDeckButton() {
  const nextDeck = useDeckOverview(useActiveProfile())?.nextDeck;
  if (!nextDeck) return null;
  return (
    <Button component={Link} href={`/study?deckId=${encodeURIComponent(nextDeck.id)}`}>
      Next: {getDeckLeafName(nextDeck.title)}
    </Button>
  );
}

interface SessionCompleteProps {
  deckTitle: string;
  isCram: boolean;
  reviewed: number;
  passed: number;
  totalMs: number;
  /** Left out when there is nothing to undo */
  onUndo?: () => void;
  mainActionRef: Ref<HTMLAnchorElement>;
}

export default function SessionComplete({
  deckTitle,
  isCram,
  reviewed,
  passed,
  totalMs,
  onUndo,
  mainActionRef,
}: SessionCompleteProps) {
  const exit = useSessionExit();
  const studied = reviewed > 0;
  const stats = [
    { label: "Cards reviewed", value: String(reviewed) },
    { label: "Recall accuracy", value: String(Math.round((passed / reviewed) * 100)), unit: "%" },
    {
      label: "Study time",
      value: String(Math.max(1, Math.round(totalMs / 1000 / 60))),
      unit: " min",
    },
  ];

  let heading = "That's a wrap for today.";
  let message = "You've finished every review scheduled for this deck today.";
  if (isCram) {
    heading = studied ? "That's a wrap." : "No cards to study.";
    message = studied
      ? "Your regular review schedule was left untouched."
      : "No cards match this custom study session.";
  } else if (!studied) {
    heading = "Nothing left for today.";
    message = "This deck has no new, learning or due cards right now.";
  }

  return (
    <div className="session-complete flex min-h-full shrink-0 flex-col bg-background text-foreground">
      {/* Same position as in the review screen, so the way back does not move */}
      <header className="mx-auto flex w-full max-w-[53rem] shrink-0 flex-col gap-4 px-4 pt-3 sm:px-6 sm:pt-5">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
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
          <Typography variant="h3" component="h1" noWrap>
            {deckTitle}
          </Typography>
          {onUndo && (
            <IconButton
              onClick={onUndo}
              title="Undo last review (Ctrl+Z)"
              aria-label="Undo last review"
              edge="end"
              className="justify-self-end"
            >
              <UndoIcon />
            </IconButton>
          )}
        </div>
        {studied && (
          <LinearProgress
            variant="determinate"
            value={100}
            aria-label="Session progress"
            className="h-[3px]"
          />
        )}
      </header>

      <div className="mx-auto flex w-full max-w-[34rem] flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <StackedCardsIllustration />

        {studied && (
          <p className="mt-8 text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">
            Session complete
          </p>
        )}
        <h2
          className={`${studied ? "mt-3" : "mt-8"} font-editorial text-4xl leading-tight font-medium tracking-tight text-balance sm:text-5xl`}
        >
          {heading}
        </h2>
        <p className="mt-4 text-base text-pretty text-muted-foreground">{message}</p>

        {studied && (
          <dl className="mt-10 grid w-full grid-cols-3 gap-3 border-y border-border py-6">
            {stats.map(({ label, value, unit }) => (
              <div key={label} className="flex min-w-0 flex-col-reverse justify-end gap-1.5">
                <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
                <dd className="text-3xl leading-none font-medium tracking-tight tabular-nums sm:text-4xl">
                  {value}
                  {unit && <span className="text-lg leading-none sm:text-xl sm:leading-none">{unit}</span>}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <Button
          ref={mainActionRef}
          variant="contained"
          size="large"
          component={Link}
          href={exit.href}
          startIcon={<ArrowBackIcon />}
          className="mt-10 h-12 rounded-lg px-6"
        >
          {exit.label}
        </Button>
        {/* Keeps a line free, so nothing moves when the button appears. A directory is about one
            subject, so it does not suggest another. */}
        {!isCram && !exit.directoryId && (
          <div className="mt-2 h-9">
            <NextDeckButton />
          </div>
        )}
      </div>
    </div>
  );
}
