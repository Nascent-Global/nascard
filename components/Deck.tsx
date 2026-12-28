"use client";

import { useState } from "react";
import Link from "next/link";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import type { DeckCounts } from "@/lib/db/types";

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

function StudySummary({ counts }: { counts: DeckCounts }) {
  if (counts.totalCount === 0) return <>No cards yet</>;

  const parts = [
    { value: counts.newCount, label: "new", className: "text-easy" },
    { value: counts.learnCount, label: "learning", className: "text-hard" },
    { value: counts.dueCount, label: "due", className: "text-good" },
  ].filter((p) => p.value > 0);

  if (parts.length === 0) return <>Done for today</>;

  return parts.map((p) => (
    <span key={p.label} className={`mr-3 font-medium tabular-nums ${p.className}`}>
      {p.value} {p.label}
    </span>
  ));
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
  const hasWork = counts.newCount + counts.learnCount + counts.dueCount > 0;

  return (
    <li
      className="flex min-h-20 items-center gap-3 border-b border-border py-4 pr-3 pl-5 last:border-b-0"
      style={depth > 0 ? { paddingLeft: `${1.25 + depth * 1.5}rem` } : undefined}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          {id ? (
            <Link
              href={`/study?deckId=${encodedId}`}
              title={title}
              className="truncate rounded-md text-base font-medium outline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              {label}
            </Link>
          ) : (
            <span className="truncate text-base font-medium">{label}</span>
          )}
          {hasChildren && (
            <IconButton
              size="small"
              onClick={onToggleCollapse}
              data-subdeck-toggle=""
              aria-expanded={!isCollapsed}
              aria-label={isCollapsed ? `Show subdecks of ${label}` : `Hide subdecks of ${label}`}
            >
              {isCollapsed ? (
                <ChevronRightIcon fontSize="small" />
              ) : (
                <ExpandMoreIcon fontSize="small" />
              )}
            </IconButton>
          )}
        </div>
        <div className="mt-0.5 text-sm text-muted-foreground">
          <StudySummary counts={counts} />
        </div>
      </div>

      {id && (
        <div className="flex shrink-0 items-center gap-1">
          {hasWork && (
            <Button
              variant="tonal"
              component={Link}
              href={`/study?deckId=${encodedId}`}
              aria-label={`Study ${title}`}
            >
              Study
            </Button>
          )}
          {counts.totalCount === 0 && (
            <Button variant="tonal" onClick={onAddCard} aria-label={`Add cards to ${title}`}>
              Add cards
            </Button>
          )}
          <IconButton
            onClick={(e) => setAnchorEl(e.currentTarget)}
            aria-haspopup="menu"
            aria-expanded={anchorEl !== null}
            aria-label={`More actions for ${title}`}
          >
            <MoreVertIcon />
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
        </div>
      )}
    </li>
  );
}
