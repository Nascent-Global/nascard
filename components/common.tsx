"use client";

import { useState, type ChangeEvent, type ReactNode } from "react";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import UploadFileIcon from "@mui/icons-material/UploadFileOutlined";
import type { CardState } from "@/lib/db/types";
import { cn } from "@/lib/utils";

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "rounded border border-current/30 px-1.5 py-0.5 font-mono text-[0.6875rem] font-normal",
        className
      )}
    >
      {children}
    </kbd>
  );
}

/** Small static label. Use a MUI Chip when it is interactive. */
export function Tag({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md bg-accent px-1.5 py-0.5 text-xs font-medium text-foreground",
        className
      )}
    >
      {children}
    </span>
  );
}

const STATE_CLASS: Record<CardState, string> = {
  new: "bg-easy/10 text-easy",
  learning: "bg-hard/10 text-hard",
  relearning: "bg-hard/10 text-hard",
  review: "bg-good/10 text-good",
};

export function CardStateTag({ state, suspended }: { state: CardState; suspended?: boolean }) {
  return (
    <Tag className={cn("capitalize", suspended ? "text-muted-foreground" : STATE_CLASS[state])}>
      {suspended ? "suspended" : state}
    </Tag>
  );
}

/** Centered full-page message with an optional title, icon and action */
export function PageMessage({
  title,
  icon,
  action,
  children,
}: {
  title?: string;
  icon?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-4 py-12 text-center">
      {icon}
      {title && <Typography variant="h2" component="h1">{title}</Typography>}
      {children && (
        <Typography variant="body2" color="textSecondary">
          {children}
        </Typography>
      )}
      {action}
    </div>
  );
}

export function FilePickerButton({
  label,
  accept,
  disabled,
  onChange,
}: {
  label: string;
  accept: string;
  disabled?: boolean;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
}) {
  const [fileName, setFileName] = useState<string | null>(null);

  return (
    <div className="flex flex-wrap items-center gap-3">
      {/* The hidden input takes keyboard focus, so the label itself is not a tab stop */}
      <Button
        component="label"
        role={undefined}
        tabIndex={-1}
        variant="outlined"
        disabled={disabled}
        startIcon={<UploadFileIcon />}
        className="focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary"
      >
        {label}
        <input
          type="file"
          accept={accept}
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            setFileName(e.target.files?.[0]?.name ?? null);
            onChange(e);
          }}
        />
      </Button>
      {fileName && (
        <Typography variant="body2" color="textSecondary" className="min-w-0 truncate">
          {fileName}
        </Typography>
      )}
    </div>
  );
}
