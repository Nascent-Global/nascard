"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Layers, Plus, Search, User } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import { useActiveProfile } from "./logic/useActiveProfile";
import { cn } from "@/lib/utils";

export default function Options() {
  const pathname = usePathname();
  const openAddCard = useAppStore((s) => s.openAddCard);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const openProfileDialog = useProfileDialogStore((s) => s.openDialog);
  const activeProfile = useActiveProfile();

  const navClass = (active: boolean) =>
    cn(
      "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer",
      active
        ? "bg-primary text-primary-foreground shadow-xs"
        : "text-muted-foreground hover:bg-accent hover:text-foreground"
    );

  return (
    <header className="border-b border-border bg-card/80 backdrop-blur-xs">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
        <Link
          href="/"
          className="hidden sm:flex items-center gap-2 font-bold tracking-tight text-foreground"
        >
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-xs font-extrabold text-primary-foreground">
            N
          </span>
          <span>Nascard</span>
        </Link>

        <nav className="flex items-center gap-1 rounded-lg border border-border bg-muted/60 p-1">
          <Link href="/" className={navClass(pathname === "/" || pathname.startsWith("/study"))}>
            <Layers className="size-3.5" />
            <span>Decks</span>
          </Link>
          <button
            type="button"
            onClick={() => openAddCard()}
            className={navClass(false)}
          >
            <Plus className="size-3.5" />
            <span>Add</span>
          </button>
          <Link href="/browse" className={navClass(pathname.startsWith("/browse"))}>
            <Search className="size-3.5" />
            <span>Browse</span>
          </Link>
          <Link href="/stats" className={navClass(pathname.startsWith("/stats"))}>
            <BarChart3 className="size-3.5" />
            <span>Stats</span>
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            title="Command Palette (Ctrl+K)"
            className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer transition-colors"
          >
            <Search className="size-3" />
            <kbd className="font-mono text-[10px]">Ctrl+K</kbd>
          </button>
          <button
            type="button"
            onClick={openProfileDialog}
            title="Switch profile (Ctrl+Shift+P)"
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-accent cursor-pointer transition-colors"
          >
            <User className="size-3.5 text-muted-foreground" />
            <span className="max-w-[100px] truncate">{activeProfile?.name ?? "Default"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
