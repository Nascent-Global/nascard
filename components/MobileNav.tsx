"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, HelpCircle, Layers, Plus, Search } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/", label: "Decks", icon: Layers },
  { href: "/browse", label: "Browse", icon: Search },
  { href: "/stats", label: "Stats", icon: BarChart3 },
  { href: "/quiz", label: "Quiz", icon: HelpCircle },
];

export default function MobileNav() {
  const pathname = usePathname();
  const openAddCard = useAppStore((s) => s.openAddCard);

  // Hide inside active study sessions so rating buttons have full space
  if (pathname?.startsWith("/study")) {
    return null;
  }

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-border/80 bg-background/95 px-2 py-1.5 backdrop-blur-sm sm:hidden"
    >
      {navItems.slice(0, 2).map((item) => {
        const Icon = item.icon;
        const active =
          item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex min-w-14 flex-col items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="size-4" strokeWidth={active ? 2.2 : 1.75} />
            <span>{item.label}</span>
          </Link>
        );
      })}

      <button
        type="button"
        onClick={() => openAddCard()}
        aria-label="Add card"
        className="flex min-w-14 flex-col items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium text-foreground cursor-pointer"
      >
        <span className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Plus className="size-4" />
        </span>
        <span>Add</span>
      </button>

      {navItems.slice(2).map((item) => {
        const Icon = item.icon;
        const active = pathname?.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex min-w-14 flex-col items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="size-4" strokeWidth={active ? 2.2 : 1.75} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
