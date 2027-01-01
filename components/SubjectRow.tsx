"use client";

import { useState } from "react";
import Link from "next/link";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tooltip from "@mui/material/Tooltip";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import FolderIcon from "@mui/icons-material/FolderOutlined";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import WarningIcon from "@mui/icons-material/WarningAmber";
import type { DeckCounts } from "@/lib/db/types";
import { sessionHref } from "@/lib/library/paths";
import { countWaiting } from "@/lib/library/subjects";
import { cn } from "@/lib/utils";

interface SubjectRowProps {
  /** Null for a level that only exists in the names of its topics */
  id: string | null;
  href: string | null;
  /** Null when the row is a folder whose cards are not loaded */
  deckId: string | null;
  folder?: "connected" | "problem";
  title: string;
  label: string;
  depth: number;
  hasChildren: boolean;
  isCollapsed: boolean;
  onToggleCollapse?: () => void;
  counts: DeckCounts | null;
  onAddCard?: () => void;
  onAddTopic?: () => void;
  onSettings: () => void;
  onShare?: () => void;
  onCram?: () => void;
}

const COUNT_COLUMNS = [
  { key: "newCount", label: "New", className: "text-easy" },
  { key: "learnCount", label: "Learning", className: "text-hard" },
  { key: "dueCount", label: "Due", className: "text-again" },
] as const;

/** Shared by the header and the rows, so the columns line up */
const COUNT_CELL = "hidden w-16 shrink-0 text-right sm:block";
/** One number on phones, so there is room for the name */
const WAITING_CELL = "w-16 shrink-0 text-right sm:hidden";
const STUDY_CELL = "relative z-10 w-9 shrink-0";
const TOTAL_CELL = "hidden w-16 shrink-0 text-right md:block";

export function SubjectListHeader() {
  return (
    <div
      // Each row reads out its own labels
      aria-hidden="true"
      className="flex h-9 items-center gap-2 border-b border-border bg-muted pr-2 pl-4 text-xs font-medium text-muted-foreground"
    >
      <span className="flex-1">Subject</span>
      {COUNT_COLUMNS.map((c) => (
        <span key={c.key} className={COUNT_CELL}>
          {c.label}
        </span>
      ))}
      <span className={WAITING_CELL}>To study</span>
      <span className={TOTAL_CELL}>Cards</span>
      <span className="w-20 shrink-0" />
    </div>
  );
}

export default function SubjectRow({
  id,
  href,
  deckId,
  folder,
  title,
  label,
  depth,
  hasChildren,
  isCollapsed,
  onToggleCollapse,
  counts,
  onAddCard,
  onAddTopic,
  onSettings,
  onShare,
  onCram,
}: SubjectRowProps) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const closeMenu = () => setAnchorEl(null);
  const select = (action?: () => void) => {
    closeMenu();
    // Let the menu hand focus back first, or it steals it from the dialog being opened
    if (action) setTimeout(action, 0);
  };

  const encodedId = deckId ? encodeURIComponent(deckId) : "";
  const waiting = counts ? countWaiting(counts) : 0;

  return (
    <li
      className={cn(
        "relative flex min-h-13 items-center gap-2 border-b border-border py-1.5 pr-2 pl-4 text-sm last:border-b-0",
        id && "transition-colors hover:bg-muted"
      )}
      style={depth > 0 ? { paddingLeft: `${1 + depth * 1.25}rem` } : undefined}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1">
        {folder === "connected" && (
          <FolderIcon fontSize="small" className="mr-1.5 text-muted-foreground" />
        )}
        {folder === "problem" && (
          <WarningIcon
            fontSize="small"
            titleAccess="Problem with the folder"
            className="mr-1.5 text-hard"
          />
        )}
        {href ? (
          // The ::after covers the whole row, so clicking anywhere on it opens the subject
          <Link
            href={href}
            title={title}
            className="truncate text-[0.9375rem] font-medium outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary"
          >
            {label}
          </Link>
        ) : (
          <span className="truncate text-[0.9375rem] font-medium">{label}</span>
        )}
        {hasChildren && (
          <IconButton
            size="small"
            className="z-10"
            onClick={onToggleCollapse}
            data-topics-toggle=""
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? `Show topics of ${label}` : `Hide topics of ${label}`}
          >
            {isCollapsed ? <ChevronRightIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
          </IconButton>
        )}
      </div>

      {!counts ? null : counts.totalCount === 0 && deckId ? (
        <Button size="small" className="z-10" onClick={onAddCard} aria-label={`Add cards to ${title}`}>
          Add cards
        </Button>
      ) : (
        <>
          {COUNT_COLUMNS.map((c) => (
            <span
              key={c.key}
              className={cn(
                COUNT_CELL,
                "tabular-nums",
                counts[c.key] > 0 ? `font-semibold ${c.className}` : "text-muted-foreground"
              )}
            >
              {counts[c.key]}
              <span className="sr-only"> {c.label}</span>
            </span>
          ))}
          <span
            className={cn(
              WAITING_CELL,
              "tabular-nums",
              waiting > 0 ? "font-semibold" : "text-muted-foreground"
            )}
          >
            {waiting}
            <span className="sr-only"> to study</span>
          </span>
          <span className={cn(TOTAL_CELL, "text-muted-foreground tabular-nums")}>
            {counts.totalCount}
            <span className="sr-only"> cards in total</span>
          </span>
        </>
      )}

      <div className={STUDY_CELL}>
        {deckId && waiting > 0 && (
          <Tooltip title="Study">
            <IconButton
              component={Link}
              href={sessionHref("study", deckId)}
              aria-label={`Study ${title}`}
              className="size-9"
            >
              <PlayArrowIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </div>
      <div className="relative z-10 w-9 shrink-0">
        {id && (
          <>
            <IconButton
              onClick={(e) => setAnchorEl(e.currentTarget)}
              aria-haspopup="menu"
              aria-expanded={anchorEl !== null}
              aria-label={`More actions for ${title}`}
              className="size-9"
            >
              <MoreHorizIcon fontSize="small" />
            </IconButton>
            <Menu
              anchorEl={anchorEl}
              open={anchorEl !== null}
              onClose={closeMenu}
              anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
              transformOrigin={{ vertical: "top", horizontal: "right" }}
            >
              {deckId && [
                <MenuItem key="card" onClick={() => select(onAddCard)}>
                  Add card
                </MenuItem>,
                <MenuItem key="topic" onClick={() => select(onAddTopic)}>
                  Add topic
                </MenuItem>,
                <MenuItem
                  key="quiz"
                  component={Link}
                  href={`/quiz?deckId=${encodedId}`}
                  onClick={closeMenu}
                >
                  Quiz
                </MenuItem>,
                <MenuItem key="cram" onClick={() => select(onCram)}>
                  Custom study
                </MenuItem>,
                <MenuItem key="share" onClick={() => select(onShare)}>
                  Share or export
                </MenuItem>,
              ]}
              <MenuItem onClick={() => select(onSettings)}>Options</MenuItem>
            </Menu>
          </>
        )}
      </div>
    </li>
  );
}
