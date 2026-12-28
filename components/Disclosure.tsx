"use client";

import { useId, useState, type ReactNode } from "react";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";

interface DisclosureProps {
  label: string;
  /** Only read when the component mounts */
  defaultOpen?: boolean;
  children: ReactNode;
}

/** Keeps occasional settings and details one click away from the main content. */
export default function Disclosure({ label, defaultOpen = false, children }: DisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();

  return (
    <div className="shrink-0">
      <Button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={open ? contentId : undefined}
        endIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
        className="-ml-3"
      >
        {label}
      </Button>
      <Collapse in={open} unmountOnExit>
        <div id={contentId} className="flex flex-col gap-5 pt-3">
          {children}
        </div>
      </Collapse>
    </div>
  );
}
