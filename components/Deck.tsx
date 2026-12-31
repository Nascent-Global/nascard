"use client";

import { useState } from "react";
import Link from "next/link";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import type { DeckCounts } from "@/lib/db/types";
import { cn } from "@/lib/utils";

interface DeckRowProps {
  id: string | null;
  title: string;
  label: string;
  depth: number;
  hasChildren: boolean;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  counts: DeckCounts;
  onAddCard: () => void;
  onSettings: () => void;
  onShare: () => void;
  onCram: () => void;
}

const COUNT_COLUMNS = [
  { key: "newCount", label: "New", className: "text-easy" },
  { key: "learnCount", label: "Learning", className: "text-hard" },
  { key: "dueCount", label: "Due", className: "text-again" },
] as const;

/** Shared by the header and the rows, so the columns line up */
const COUNT_CELL = "w-9 shrink-0 text-right sm:w-16";
const TOTAL_CELL = "hidden w-16 shrink-0 text-right md:block";

export function DeckListHeader() {
  return (
    <div
      // Each row reads out its own labels
      aria-hidden="true"
      className="flex h-9 items-center gap-2 border-b border-border bg-muted pr-2 pl-4 text-xs font-medium text-muted-foreground"
    >
      <span className="flex-1">Deck</span>
      {COUNT_COLUMNS.map((c) => (
        <span key={c.key} className={COUNT_CELL}>
          {c.key === "learnCount" ? (
            <>
              <span className="sm:hidden">Learn</span>
              <span className="hidden sm:inline">{c.label}</span>
            </>
          ) : (
            c.label
          )}
        </span>
      ))}
      <span className={TOTAL_CELL}>Cards</span>
      <span className="w-9 shrink-0" />
    </div>
  );
}

export default function Deck({
  id,
  title,
  label,
  depth,
  hasChildren,
  isCollapsed,
  onToggleCollapse,
  counts,
  onAddCard,
  onSettings,
  onShare,
  onCram,
}: DeckRowProps) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const closeMenu = () => setAnchorEl(null);
  const select = (action: () => void) => {
    closeMenu();
    // Let the menu hand focus back first, or it steals it from the dialog being opened
    setTimeout(action, 0);
  };

  const encodedId = id ? encodeURIComponent(id) : "";

  return (
    <li
      className={cn(
        "relative flex min-h-13 items-center gap-2 border-b border-border py-1.5 pr-2 pl-4 text-sm last:border-b-0",
        id && "transition-colors hover:bg-muted"
      )}
      style={depth > 0 ? { paddingLeft: `${1 + depth * 1.25}rem` } : undefined}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1">
        {id ? (
          // The ::after covers the whole row, so clicking anywhere on it opens the deck
          <Link
            href={`/study?deckId=${encodedId}`}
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
            data-subdeck-toggle=""
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? `Show subdecks of ${label}` : `Hide subdecks of ${label}`}
          >
            {isCollapsed ? <ChevronRightIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
          </IconButton>
        )}
      </div>

      {counts.totalCount === 0 && id ? (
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
          <span className={cn(TOTAL_CELL, "text-muted-foreground tabular-nums")}>
            {counts.totalCount}
            <span className="sr-only"> cards in total</span>
          </span>
        </>
      )}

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
              <MenuItem onClick={() => select(onAddCard)}>Add card</MenuItem>
              <MenuItem component={Link} href={`/browse?deckId=${encodedId}`} onClick={closeMenu}>
                View cards
              </MenuItem>
              <MenuItem component={Link} href={`/quiz?deckId=${encodedId}`} onClick={closeMenu}>
                Quiz
              </MenuItem>
              <MenuItem onClick={() => select(onCram)}>Custom study</MenuItem>
              <MenuItem onClick={() => select(onShare)}>Share or export</MenuItem>
              <MenuItem onClick={() => select(onSettings)}>Deck options</MenuItem>
            </Menu>
          </>
        )}
      </div>
    </li>
  );
}
