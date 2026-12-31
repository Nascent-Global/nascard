"use client";

import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Arrow keys move between the rows inside, without reaching the page shortcuts */
export function RowList({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-row]"));
    const current = rows.indexOf(document.activeElement as HTMLElement);
    if (current === -1) return;
    e.preventDefault();
    e.stopPropagation();
    rows[current + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
  };

  return (
    <div role="group" aria-label={label} onKeyDown={handleKeyDown} className={className}>
      {children}
    </div>
  );
}

/** Look of one row in the sidebar and the Browse filters */
export function rowClass(active: boolean) {
  return cn(
    "flex h-8 w-full min-w-0 items-center justify-start gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors",
    active
      ? "bg-selected font-medium text-foreground"
      : "text-muted-foreground hover:bg-accent hover:text-foreground"
  );
}

export function RowHeading({ children }: { children: ReactNode }) {
  return <h2 className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">{children}</h2>;
}
