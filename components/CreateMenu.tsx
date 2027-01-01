"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { Kbd } from "./common";
import { canUseDirectories } from "@/lib/library/client";
import { useAppStore } from "@/store/appStore";
import { useDeckStore } from "@/store/createDeckStore";
import { startAddingDirectory } from "@/store/directoryStore";

interface TriggerProps {
  onClick: (e: MouseEvent<HTMLElement>) => void;
  "aria-haspopup": "menu";
  "aria-expanded": boolean;
}

/** Everything that adds content. The caller draws the button. */
export default function CreateMenu({ trigger }: { trigger: (props: TriggerProps) => ReactNode }) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const openAddCard = useAppStore((s) => s.openAddCard);
  const openOcclusionDialog = useAppStore((s) => s.openOcclusionDialog);
  const openImportExport = useAppStore((s) => s.openImportExport);
  const createSubject = useDeckStore((s) => s.createSubject);

  const actions = [
    { label: "Card", hint: "A", onSelect: () => openAddCard() },
    { label: "Subject", hint: "N", onSelect: createSubject },
    ...(anchorEl && canUseDirectories()
      ? [{ label: "Subject from folder", onSelect: () => void startAddingDirectory() }]
      : []),
    { label: "Image occlusion", onSelect: () => openOcclusionDialog() },
    { label: "Import file", onSelect: () => openImportExport("import") },
  ];

  return (
    <>
      {trigger({
        onClick: (e) => setAnchorEl(e.currentTarget),
        "aria-haspopup": "menu",
        "aria-expanded": anchorEl !== null,
      })}
      <Menu
        anchorEl={anchorEl}
        open={anchorEl !== null}
        onClose={() => setAnchorEl(null)}
        slotProps={{ paper: { className: "min-w-52" } }}
      >
        {actions.map(({ label, hint, onSelect }) => (
          <MenuItem
            key={label}
            onClick={() => {
              setAnchorEl(null);
              // Let the menu hand focus back first, or it steals it from the dialog being opened
              setTimeout(onSelect, 0);
            }}
          >
            <ListItemText>{label}</ListItemText>
            {hint && <Kbd className="hidden text-muted-foreground sm:inline">{hint}</Kbd>}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
