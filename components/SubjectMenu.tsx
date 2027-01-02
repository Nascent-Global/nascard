"use client";

import { useEffect, useState } from "react";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import type { Deck } from "@/lib/db/types";
import { sessionHref } from "@/lib/library/paths";
import { useAppStore } from "@/store/appStore";
import { useDeckStore } from "@/store/createDeckStore";
import { useDirectoryStore } from "@/store/directoryStore";
import Link from "./AppLink";

export interface SubjectMenuTarget {
  button: HTMLElement;
  /** Of the deck, or of a folder whose cards are not loaded */
  id: string;
  deck: Deck | null;
}

/** One for the whole list, as a menu in every row makes long lists slow */
export default function SubjectMenu({
  target,
  onClose,
}: {
  target: SubjectMenuTarget | null;
  onClose: () => void;
}) {
  const openAddCard = useAppStore((s) => s.openAddCard);
  const openShareDeck = useAppStore((s) => s.openShareDeck);
  const openCramDialog = useAppStore((s) => s.openCramDialog);
  const createTopic = useDeckStore((s) => s.createTopic);
  const openOptions = useDirectoryStore((s) => s.openOptions);

  // Keeps its items while it closes
  const [latest, setLatest] = useState(target);
  useEffect(() => {
    if (target) setLatest(target);
  }, [target]);
  const shown = target ?? latest;
  if (!shown) return null;

  const { id, deck } = shown;
  const select = (action: () => void) => {
    onClose();
    // Let the menu hand focus back first, or it steals it from the dialog being opened
    setTimeout(action, 0);
  };

  return (
    <Menu
      anchorEl={shown.button}
      open={target !== null}
      onClose={onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      transformOrigin={{ vertical: "top", horizontal: "right" }}
    >
      {deck && [
        <MenuItem key="card" onClick={() => select(() => openAddCard(deck.id))}>
          Add card
        </MenuItem>,
        <MenuItem key="topic" onClick={() => select(() => createTopic(deck))}>
          Add topic
        </MenuItem>,
        <MenuItem
          key="quiz"
          component={Link}
          href={sessionHref("quiz", deck.id)}
          onClick={onClose}
        >
          Quiz
        </MenuItem>,
        <MenuItem key="cram" onClick={() => select(() => openCramDialog(deck.id))}>
          Custom study
        </MenuItem>,
        <MenuItem key="share" onClick={() => select(() => openShareDeck(deck.id))}>
          Share or export
        </MenuItem>,
      ]}
      <MenuItem onClick={() => select(() => openOptions(id))}>Options</MenuItem>
    </Menu>
  );
}
