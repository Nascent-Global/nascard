"use client";

import { Suspense, useMemo, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Fab from "@mui/material/Fab";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tooltip from "@mui/material/Tooltip";
import useMediaQuery from "@mui/material/useMediaQuery";
import type { Theme } from "@mui/material/styles";
import AccountCircleIcon from "@mui/icons-material/AccountCircleOutlined";
import AddIcon from "@mui/icons-material/Add";
import BarChartIcon from "@mui/icons-material/BarChart";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import LibraryIcon from "@mui/icons-material/LibraryBooksOutlined";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import QuizIcon from "@mui/icons-material/QuizOutlined";
import SearchIcon from "@mui/icons-material/Search";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import SidebarIcon from "@mui/icons-material/ViewSidebarOutlined";
import StyleIcon from "@mui/icons-material/StyleOutlined";
import Link from "./AppLink";
import BrandLogo from "./BrandLogo";
import CreateMenu from "./CreateMenu";
import { Kbd } from "./common";
import { RowHeading, RowList, rowClass } from "./RowList";
import { toggleFullScreen } from "./logic/fullScreen";
import { createBackup, useGlobalShortcuts } from "./logic/handleKeyboard";
import { useActiveProfile } from "./logic/useActiveProfile";
import { useDeckOverview } from "./logic/useDeckOverview";
import { useIsHydrated } from "./logic/useIsHydrated";
import { useDirectories } from "./logic/useSubjects";
import { subjectHref } from "@/lib/library/paths";
import { countWaiting, directoriesWithoutDeck } from "@/lib/library/subjects";
import { flattenDeckTree } from "@/lib/srs/deckTree";
import { useAppStore } from "@/store/appStore";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Library", icon: LibraryIcon },
  { href: "/browse", label: "Browse", icon: StyleIcon },
  { href: "/stats", label: "Statistics", shortLabel: "Stats", icon: BarChartIcon },
  { href: "/quiz", label: "Quiz", icon: QuizIcon },
];

const isFilePage = (pathname: string | null) => pathname?.startsWith("/subject/file") ?? false;

/** Pages with a list or document that scrolls on its own */
const hasOwnScroll = (pathname: string | null) =>
  ["/browse", "/subject/cards", "/subject/file"].some((href) => pathname?.startsWith(href));

/** Subjects are part of the library, unless the sidebar already marks the open one. */
function isActivePath(pathname: string, href: string, hasSubjectList = false): boolean {
  if (href !== "/") return pathname.startsWith(href);
  return pathname === "/" || (!hasSubjectList && pathname.startsWith("/subject"));
}

function MoreMenu({ includePreferences = false }: { includePreferences?: boolean }) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const openCramDialog = useAppStore((s) => s.openCramDialog);
  const openImportExport = useAppStore((s) => s.openImportExport);
  const setPreferencesOpen = useAppStore((s) => s.setPreferencesOpen);
  const setAboutOpen = useAppStore((s) => s.setAboutOpen);

  const actions = [
    { label: "Custom study", onSelect: () => openCramDialog() },
    { label: "Export", onSelect: () => openImportExport("export") },
    { label: "Back up now", onSelect: () => void createBackup() },
    { label: "Full screen", onSelect: toggleFullScreen },
    ...(includePreferences
      ? [{ label: "Preferences", onSelect: () => setPreferencesOpen(true) }]
      : []),
    { label: "Keyboard shortcuts", onSelect: () => setAboutOpen(true) },
  ];

  return (
    <>
      <Tooltip title="More options">
        <IconButton
          aria-label="More options"
          aria-haspopup="menu"
          aria-expanded={anchorEl !== null}
          onClick={(e) => setAnchorEl(e.currentTarget)}
          className="size-9"
        >
          <MoreHorizIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchorEl} open={anchorEl !== null} onClose={() => setAnchorEl(null)}>
        {actions.map((action) => (
          <MenuItem
            key={action.label}
            onClick={() => {
              setAnchorEl(null);
              // Let the menu hand focus back first, or it steals it from the dialog being opened
              setTimeout(action.onSelect, 0);
            }}
          >
            {action.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

function SidebarSubjects() {
  const overview = useDeckOverview(useActiveProfile());
  const collapsedDeckPaths = useAppStore((s) => s.collapsedDeckPaths);
  const toggleDeckCollapsed = useAppStore((s) => s.toggleDeckCollapsed);

  const nodes = useMemo(
    () => (overview ? flattenDeckTree(overview.tree, new Set(collapsedDeckPaths)) : []),
    [overview, collapsedDeckPaths]
  );

  const directories = useDirectories();
  const pathname = usePathname();
  const openId = useSearchParams().get("id");
  const isOpen = (id: string | undefined) =>
    id !== undefined && id === openId && Boolean(pathname?.startsWith("/subject"));

  if (!overview || !directories) return null;
  const folders = directoriesWithoutDeck(overview.tree, directories);
  if (nodes.length + folders.length === 0) return null;

  return (
    <RowList label="Subjects" className="flex flex-col gap-0.5">
      <RowHeading>Subjects</RowHeading>
      {nodes.map((node, index) => {
        const { deck } = node;
        const waiting = countWaiting(node.rolledCounts);
        const directory = directories.find((d) => deck && d.deckId === deck.id);
        const active = isOpen(deck?.id) || isOpen(directory?.id);
        const isCollapsed = collapsedDeckPaths.includes(node.path);
        const content = (
          <>
            <span className="min-w-0 flex-1 truncate">{node.label}</span>
            {waiting > 0 && (
              <span className="text-xs tabular-nums">
                {waiting}
                <span className="sr-only"> to study</span>
              </span>
            )}
          </>
        );
        return (
          <div
            key={node.path}
            className="flex items-center"
            style={node.depth > 0 ? { paddingLeft: `${node.depth * 0.75}rem` } : undefined}
          >
            {node.children.length > 0 ? (
              <IconButton
                tabIndex={-1}
                onClick={() => toggleDeckCollapsed(node.path)}
                aria-expanded={!isCollapsed}
                aria-label={`${isCollapsed ? "Show" : "Hide"} topics of ${node.label}`}
                className="-mr-1 size-6 shrink-0 p-0"
              >
                {isCollapsed ? (
                  <ChevronRightIcon className="text-base" />
                ) : (
                  <ExpandMoreIcon className="text-base" />
                )}
              </IconButton>
            ) : (
              <span className="w-5 shrink-0" />
            )}
            <ButtonBase
              data-row=""
              // One tab stop; the arrow keys move on from here
              tabIndex={index === 0 ? 0 : -1}
              title={node.path}
              aria-current={active ? "page" : undefined}
              className={cn(rowClass(active), "px-2")}
              {...(deck
                ? { component: Link, href: subjectHref(deck.id, Boolean(directory)) }
                : { onClick: () => toggleDeckCollapsed(node.path) })}
            >
              {content}
            </ButtonBase>
          </div>
        );
      })}
      {folders.map(({ id, name }, index) => (
        <div key={id} className="flex items-center">
          <span className="w-5 shrink-0" />
          <ButtonBase
            data-row=""
            tabIndex={nodes.length === 0 && index === 0 ? 0 : -1}
            title={name}
            component={Link}
            href={subjectHref(id, true)}
            aria-current={isOpen(id) ? "page" : undefined}
            className={cn(rowClass(isOpen(id)), "px-2")}
          >
            <span className="min-w-0 flex-1 truncate">{name}</span>
          </ButtonBase>
        </div>
      ))}
    </RowList>
  );
}

function Sidebar() {
  const pathname = usePathname() ?? "/";
  const isWide = useMediaQuery((theme: Theme) => theme.breakpoints.up("lg"), { noSsr: true });
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setPreferencesOpen = useAppStore((s) => s.setPreferencesOpen);
  const openProfileDialog = useProfileDialogStore((s) => s.openDialog);
  const profileName = useActiveProfile()?.name ?? "Default";

  const expanded = isWide && !sidebarCollapsed;
  /** Labels are hidden when collapsed, so they move into a tooltip */
  const tip = (title: string) => (expanded ? "" : title);
  const rowShape = expanded ? "" : "justify-center px-0";

  const toggleButton = isWide && (
    <Tooltip title={`${expanded ? "Collapse" : "Expand"} sidebar ([)`} placement="right">
      <IconButton
        onClick={toggleSidebar}
        aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
        className="size-9"
      >
        <SidebarIcon fontSize="small" className="-scale-x-100" />
      </IconButton>
    </Tooltip>
  );

  return (
    <aside
      className={cn(
        "hidden shrink-0 flex-col border-r border-border bg-muted sm:flex",
        expanded ? "w-58" : "w-16"
      )}
    >
      <div className={cn("flex shrink-0 flex-col gap-3 p-3", !expanded && "items-center")}>
        <div
          className={cn("flex items-center justify-between gap-2", !expanded && "flex-col")}
        >
          <Link href="/" aria-label="Nascard home" className="shrink-0 rounded-lg">
            <BrandLogo
              variant={expanded ? "horizontal" : "icon"}
              className={expanded ? "ml-1 h-8" : "size-9"}
            />
          </Link>
          {toggleButton}
        </div>

        <Tooltip title={tip("Search (Ctrl+K)")} placement="right">
          <ButtonBase
            onClick={() => setCommandPaletteOpen(true)}
            aria-label="Search"
            className={cn(
              "h-9 w-full justify-start gap-2.5 rounded-lg border border-border bg-card px-2.5 text-sm text-muted-foreground hover:border-outline",
              rowShape
            )}
          >
            <SearchIcon fontSize="small" />
            {expanded && (
              <>
                <span className="flex-1 text-left">Search</span>
                <Kbd>Ctrl K</Kbd>
              </>
            )}
          </ButtonBase>
        </Tooltip>

        <CreateMenu
          trigger={(props) =>
            expanded ? (
              <Button {...props} variant="tonal" fullWidth startIcon={<AddIcon />}>
                Create
              </Button>
            ) : (
              <Tooltip title="Create" placement="right">
                <IconButton {...props} aria-label="Create" className="size-10 rounded-lg bg-accent">
                  <AddIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )
          }
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-3 py-1">
        <nav aria-label="Main" className="flex flex-col gap-0.5">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActivePath(pathname, href, expanded);
            return (
              <Tooltip key={href} title={tip(label)} placement="right">
                <ButtonBase
                  component={Link}
                  href={href}
                  aria-label={label}
                  aria-current={active ? "page" : undefined}
                  className={cn(rowClass(active), rowShape, !expanded && "h-10")}
                >
                  <Icon fontSize="small" />
                  {expanded && label}
                </ButtonBase>
              </Tooltip>
            );
          })}
        </nav>
        {/* Browse has its own list of subjects, which filters instead of opening them */}
        {expanded && !pathname.startsWith("/browse") && (
          <Suspense fallback={null}>
            <SidebarSubjects />
          </Suspense>
        )}
      </div>

      <div
        className={cn(
          "flex shrink-0 items-center gap-0.5 border-t border-border p-2",
          !expanded && "flex-col"
        )}
      >
        <Tooltip title={tip(`Profile: ${profileName}`)} placement="right">
          <ButtonBase
            onClick={openProfileDialog}
            aria-label={`Switch profile, current: ${profileName}`}
            className={cn(rowClass(false), rowShape, expanded ? "flex-1" : "h-9")}
          >
            <AccountCircleIcon fontSize="small" />
            {expanded && <span className="truncate">{profileName}</span>}
          </ButtonBase>
        </Tooltip>
        <Tooltip title="Preferences (Ctrl+,)">
          <IconButton
            aria-label="Preferences"
            onClick={() => setPreferencesOpen(true)}
            className="size-9"
          >
            <SettingsIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <MoreMenu />
      </div>
    </aside>
  );
}

function MobileTopBar() {
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const openProfileDialog = useProfileDialogStore((s) => s.openDialog);
  const profileName = useActiveProfile()?.name ?? "Default";

  return (
    <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border px-3 sm:hidden">
      <Link href="/" className="mr-auto shrink-0" aria-label="Nascard home">
        <BrandLogo variant="horizontal" className="h-8" />
      </Link>
      <IconButton aria-label="Search" onClick={() => setCommandPaletteOpen(true)}>
        <SearchIcon />
      </IconButton>
      <IconButton
        aria-label={`Switch profile, current: ${profileName}`}
        onClick={openProfileDialog}
      >
        <AccountCircleIcon />
      </IconButton>
      <MoreMenu includePreferences />
    </header>
  );
}

function MobileNav() {
  const pathname = usePathname() ?? "/";
  return (
    <div className="relative shrink-0 sm:hidden">
      {/* It would cover the document */}
      {!isFilePage(pathname) && (
        <CreateMenu
          trigger={(props) => (
            <Fab
              {...props}
              color="primary"
              aria-label="Create"
              className="absolute right-4 bottom-full mb-4"
            >
              <AddIcon />
            </Fab>
          )}
        />
      )}
      <nav
        aria-label="Main"
        className="flex justify-around border-t border-border bg-muted px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
      >
        {NAV_ITEMS.map(({ href, label, shortLabel, icon: Icon }) => {
          const active = isActivePath(pathname, href);
          return (
            <ButtonBase
              key={href}
              component={Link}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex w-16 flex-col gap-0.5 rounded-lg py-1.5 text-xs font-medium",
                active ? "bg-selected text-foreground" : "text-muted-foreground"
              )}
            >
              <Icon />
              {shortLabel ?? label}
            </ButtonBase>
          );
        })}
      </nav>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // The exported HTML holds the bars of a phone for every device, and CSS hides them on others.
  // Once the device is known, only what it shows is kept.
  const isHydrated = useIsHydrated();
  const isPhone = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"), { noSsr: true });

  useGlobalShortcuts();

  // Study is a focus mode: only the session itself, which has its own way back
  if (pathname?.startsWith("/study")) {
    return <main className="flex h-dvh flex-col overflow-y-auto">{children}</main>;
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-on-brand focus:not-sr-only focus:absolute focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      {isHydrated ? (
        !isPhone && <Sidebar />
      ) : (
        <div className="hidden w-16 shrink-0 border-r border-border bg-muted sm:block lg:w-58 [[data-sidebar=collapsed]_&]:w-16" />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {(!isHydrated || isPhone) && <MobileTopBar />}
        <main
          id="main"
          tabIndex={-1}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto outline-none"
        >
          {children}
          {/* Keeps the last row clear of the floating button */}
          {!hasOwnScroll(pathname) && (
            <div aria-hidden="true" className="h-24 shrink-0 sm:hidden" />
          )}
        </main>
        {(!isHydrated || isPhone) && <MobileNav />}
      </div>
    </div>
  );
}
