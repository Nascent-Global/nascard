"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import ButtonBase from "@mui/material/ButtonBase";
import Fab from "@mui/material/Fab";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tooltip from "@mui/material/Tooltip";
import AccountCircleIcon from "@mui/icons-material/AccountCircleOutlined";
import AddIcon from "@mui/icons-material/Add";
import BarChartIcon from "@mui/icons-material/BarChart";
import LayersIcon from "@mui/icons-material/LayersOutlined";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import QuizIcon from "@mui/icons-material/QuizOutlined";
import SearchIcon from "@mui/icons-material/Search";
import StyleIcon from "@mui/icons-material/StyleOutlined";
import BrandLogo from "./BrandLogo";
import { toggleFullScreen } from "./logic/fullScreen";
import { createBackup, useGlobalShortcuts } from "./logic/handleKeyboard";
import { useActiveProfile } from "./logic/useActiveProfile";
import { useAppStore } from "@/store/appStore";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Decks", icon: LayersIcon },
  { href: "/browse", label: "Browse", icon: StyleIcon },
  { href: "/stats", label: "Stats", icon: BarChartIcon },
  { href: "/quiz", label: "Quiz", icon: QuizIcon },
];

function isActivePath(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function NavItems() {
  const pathname = usePathname() ?? "/";

  return NAV_ITEMS.map(({ href, label, icon: Icon }) => {
    const active = isActivePath(pathname, href);
    return (
      <ButtonBase
        key={href}
        component={Link}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group flex w-16 flex-col gap-1 rounded-xl py-1.5 text-xs font-medium",
          active ? "text-foreground" : "text-muted-foreground"
        )}
      >
        <span
          className={cn(
            "flex h-8 w-14 items-center justify-center rounded-full transition-colors",
            active ? "bg-brand text-on-brand" : "group-hover:bg-accent"
          )}
        >
          <Icon />
        </span>
        {label}
      </ButtonBase>
    );
  });
}

function OverflowMenu() {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const openCramDialog = useAppStore((s) => s.openCramDialog);
  const openImportExport = useAppStore((s) => s.openImportExport);
  const setPreferencesOpen = useAppStore((s) => s.setPreferencesOpen);
  const setAboutOpen = useAppStore((s) => s.setAboutOpen);

  const actions = [
    { label: "Custom study", onSelect: () => openCramDialog() },
    { label: "Import & export", onSelect: () => openImportExport("import") },
    { label: "Back up now", onSelect: () => void createBackup() },
    { label: "Full screen", onSelect: toggleFullScreen },
    { label: "Preferences", onSelect: () => setPreferencesOpen(true) },
    { label: "Shortcuts & about", onSelect: () => setAboutOpen(true) },
  ];

  const select = (action: () => void) => {
    setAnchorEl(null);
    // Let the menu hand focus back first, or it steals it from the dialog being opened
    setTimeout(action, 0);
  };

  return (
    <>
      <Tooltip title="More options">
        <IconButton
          aria-label="More options"
          aria-haspopup="menu"
          aria-expanded={anchorEl !== null}
          onClick={(e) => setAnchorEl(e.currentTarget)}
        >
          <MoreVertIcon />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchorEl}
        open={anchorEl !== null}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        {actions.map((action) => (
          <MenuItem key={action.label} onClick={() => select(action.onSelect)}>
            {action.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

function TopBar() {
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const openProfileDialog = useProfileDialogStore((s) => s.openDialog);
  const activeProfile = useActiveProfile();

  return (
    <header className="flex h-16 shrink-0 items-center gap-2 px-3 sm:gap-4 sm:px-4">
      <Link href="/" className="shrink-0" aria-label="Nascard home">
        <BrandLogo variant="icon" className="size-10 md:hidden" />
        <BrandLogo variant="horizontal" className="hidden h-9 w-auto md:block" />
      </Link>

      <ButtonBase
        onClick={() => setCommandPaletteOpen(true)}
        className="mx-auto h-11 min-w-0 max-w-md flex-1 justify-start gap-3 rounded-full bg-accent px-4 text-sm text-muted-foreground"
      >
        <SearchIcon fontSize="small" />
        <span className="truncate">Search</span>
      </ButtonBase>

      <div className="flex items-center gap-1">
        <Tooltip title={`Profile: ${activeProfile?.name ?? "Default"}`}>
          <IconButton
            aria-label={`Switch profile, current: ${activeProfile?.name ?? "Default"}`}
            onClick={openProfileDialog}
          >
            <AccountCircleIcon />
          </IconButton>
        </Tooltip>
        <OverflowMenu />
      </div>
    </header>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const openAddCard = useAppStore((s) => s.openAddCard);

  useGlobalShortcuts();

  // Study is a focus mode: only the session itself, which has its own way back
  if (pathname?.startsWith("/study")) {
    return <main className="flex h-dvh flex-col overflow-y-auto">{children}</main>;
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-on-brand focus:not-sr-only focus:absolute focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <nav
        aria-label="Main"
        className="hidden w-20 shrink-0 flex-col items-center gap-3 overflow-y-auto bg-muted py-4 sm:flex"
      >
        <Tooltip title="Add card (A)" placement="right">
          <Fab
            color="primary"
            aria-label="Add card"
            onClick={() => openAddCard()}
            className="mb-3 shrink-0"
          >
            <AddIcon />
          </Fab>
        </Tooltip>
        <NavItems />
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main
          id="main"
          tabIndex={-1}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto outline-none"
        >
          {children}
          {/* Keeps the last row clear of the floating button */}
          <div aria-hidden="true" className="h-24 shrink-0 sm:hidden" />
        </main>

        <div className="relative shrink-0 sm:hidden">
          <Fab
            color="primary"
            aria-label="Add card"
            onClick={() => openAddCard()}
            className="absolute right-4 bottom-full mb-4"
          >
            <AddIcon />
          </Fab>
          <nav
            aria-label="Main"
            className="flex justify-around bg-muted px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
          >
            <NavItems />
          </nav>
        </div>
      </div>
    </div>
  );
}
