"use client";

import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import StarIcon from "@mui/icons-material/Star";
import VolumeUpIcon from "@mui/icons-material/VolumeUpOutlined";
import AudioAttachmentPlayer from "./AudioAttachmentPlayer";
import { CardStateTag, Tag } from "./common";
import MarkdownContent from "./MarkdownContent";
import OcclusionCardView from "./OcclusionCardView";
import { updateCard } from "@/lib/db/database";
import type { Card } from "@/lib/db/types";
import { isTtsSupported, speakText } from "@/lib/media/tts";
import { renderClozeText } from "@/lib/srs/cloze";
import { formatDueRelative, formatIntervalDays } from "@/lib/srs/sm2";
import { useAppStore } from "@/store/appStore";

const MIN_WIDTH = 18;
const MAX_WIDTH = 36;

/** Drag the edge, or focus it and use the arrow keys. Double-click resets it. */
function ResizeHandle() {
  const width = useAppStore((s) => s.detailsWidth);
  const setWidth = useAppStore((s) => s.setDetailsWidth);
  const startRef = useRef<{ x: number; width: number } | null>(null);

  const handlePointerMove = (e: PointerEvent) => {
    if (!startRef.current) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    setWidth(startRef.current.width + (startRef.current.x - e.clientX) / rem);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setWidth(width + (e.key === "ArrowLeft" ? 1 : -1));
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label="Width of card details"
      aria-valuenow={Math.round(width)}
      aria-valuemin={MIN_WIDTH}
      aria-valuemax={MAX_WIDTH}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        startRef.current = { x: e.clientX, width };
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={() => (startRef.current = null)}
      onPointerCancel={() => (startRef.current = null)}
      onDoubleClick={() => setWidth(22)}
      onKeyDown={handleKeyDown}
      className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize touch-none transition-colors outline-none hover:bg-outline/40 focus-visible:bg-primary"
    />
  );
}

function Side({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">{label}</h3>
      {children}
    </section>
  );
}

export default function CardDetails({
  card,
  deckTitle,
  onEdit,
}: {
  card: Card | null;
  deckTitle: string;
  onEdit: (id: string) => void;
}) {
  const width = useAppStore((s) => s.detailsWidth);

  const isCloze = card?.cardType === "cloze";
  const side = (which: "front" | "back") =>
    !card
      ? ""
      : isCloze
        ? renderClozeText(card.question, card.clozeIndex ?? 1, which)
        : which === "front"
          ? card.question
          : card.answer;

  const schedule: Array<[string, string]> = card
    ? [
        ["Due", card.suspended ? "Suspended" : formatDueRelative(card)],
        ["Interval", formatIntervalDays(card.interval)],
        ["Reviews", String(card.reps)],
        ["Lapses", String(card.lapses)],
        ["Ease", `${Math.round(card.easeFactor * 100)}%`],
        ...(card.stability !== undefined
          ? ([["Stability", `${card.stability}d`]] as Array<[string, string]>)
          : []),
        ...(card.difficulty !== undefined
          ? ([["Difficulty", `${card.difficulty}/10`]] as Array<[string, string]>)
          : []),
      ]
    : [];

  return (
    <aside
      aria-label="Card details"
      style={{ width: `${width}rem` }}
      className="relative hidden max-w-[45%] shrink-0 border-l border-border bg-card lg:block"
    >
      <ResizeHandle />
      {card && (
        <div className="flex h-full flex-col">
          <div className="flex shrink-0 items-center gap-2 border-b border-border py-2.5 pr-3 pl-5">
            <CardStateTag state={card.state} suspended={card.suspended} />
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {deckTitle}
            </span>
            {isTtsSupported() && (
              <IconButton
                size="small"
                onClick={() => speakText(card.question)}
                title="Read aloud"
                aria-label="Read aloud"
              >
                <VolumeUpIcon fontSize="small" />
              </IconButton>
            )}
            <IconButton
              size="small"
              onClick={() => void updateCard(card.id, { isStarred: !card.isStarred })}
              title="Star card (*)"
              aria-label="Star card"
              aria-pressed={card.isStarred}
            >
              {card.isStarred ? (
                <StarIcon fontSize="small" className="text-hard" />
              ) : (
                <StarBorderIcon fontSize="small" />
              )}
            </IconButton>
            <Button size="small" variant="outlined" onClick={() => onEdit(card.id)}>
              Edit
            </Button>
          </div>

          <div
            key={card.id}
            className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5 *:shrink-0"
          >
            <Side label="Front">
              <MarkdownContent content={side("front")} className="text-lg font-semibold" />
            </Side>
            {card.audioMediaId && <AudioAttachmentPlayer mediaId={card.audioMediaId} />}
            {card.cardType === "occlusion" && card.occlusion && (
              <OcclusionCardView occlusion={card.occlusion} revealed />
            )}
            <div className="border-t border-border pt-5">
              <Side label="Back">
                <MarkdownContent content={side("back")} className="text-[0.9375rem]" />
              </Side>
            </div>
            {card.tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {card.tags.map((t) => (
                  <Tag key={t}>#{t}</Tag>
                ))}
              </div>
            )}
            <div className="border-t border-border pt-5">
              <Side label="Scheduling">
                <dl className="flex flex-col gap-1.5 text-sm tabular-nums">
                  {schedule.map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
              </Side>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
