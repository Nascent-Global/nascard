"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
} from "react";
import { useLiveQuery } from "dexie-react-hooks";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import CheckCircleIcon from "@mui/icons-material/CheckCircleOutlined";
import FolderIcon from "@mui/icons-material/CreateNewFolderOutlined";
import FireIcon from "@mui/icons-material/LocalFireDepartment";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import SearchIcon from "@mui/icons-material/Search";
import UploadIcon from "@mui/icons-material/FileUploadOutlined";
import Link from "./AppLink";
import BackupReminder, { useNeedsBackup } from "./BackupReminder";
import SubjectMenu, { type SubjectMenuTarget } from "./SubjectMenu";
import SubjectRow, { SubjectListHeader, type SubjectRowProps } from "./SubjectRow";
import Later from "./Later";
import SelectField from "./SelectField";
import { PageMessage } from "./common";
import { LibrarySkeleton } from "./skeletons";
import { db, getStreak } from "@/lib/db/database";
import { canUseDirectories } from "@/lib/library/client";
import { subjectHref } from "@/lib/library/paths";
import { countWaiting, directoriesWithoutDeck } from "@/lib/library/subjects";
import { flattenDeckTree, type DeckTreeNode } from "@/lib/srs/deckTree";
import { useAppStore } from "@/store/appStore";
import { useDeckStore } from "@/store/createDeckStore";
import { startAddingDirectory } from "@/store/directoryStore";
import { isTypingTarget } from "./logic/handleKeyboard";
import { useActiveProfile } from "./logic/useActiveProfile";
import { useDeckOverview } from "./logic/useDeckOverview";
import { useDirectories } from "./logic/useSubjects";
import { cn } from "@/lib/utils";

/** With fewer subjects, everything is in view and the controls only add noise */
const MIN_ROWS_FOR_CONTROLS = 6;

type SortBy = "name" | "work";

const SORT_OPTIONS: Array<{ value: SortBy; label: string }> = [
  { value: "name", label: "Name" },
  { value: "work", label: "Most to study" },
];

const waiting = (node: DeckTreeNode) => countWaiting(node.rolledCounts);

/** Keeps topics below their subject and sorts each level */
function sortByWork(nodes: DeckTreeNode[]): DeckTreeNode[] {
  return [...nodes]
    .sort((a, b) => waiting(b) - waiting(a))
    .map((node) => ({ ...node, children: sortByWork(node.children) }));
}

function TodayPanel({
  overview,
  streak,
}: {
  overview: NonNullable<ReturnType<typeof useDeckOverview>>;
  /** Undefined while loading, as it takes a look at every day */
  streak: number | undefined;
}) {
  const { today, reviewedToday, nextDeck } = overview;
  const remaining = today.newCount + today.learnCount + today.dueCount;
  const total = reviewedToday + remaining;
  const parts = [
    { label: "New", value: today.newCount, className: "bg-easy" },
    { label: "Learning", value: today.learnCount, className: "bg-hard" },
    { label: "Due", value: today.dueCount, className: "bg-again" },
  ];

  return (
    <Paper variant="outlined" component="section" aria-label="Today" className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
        <div>
          {nextDeck ? (
            <>
              <p className="text-3xl font-semibold tracking-tight tabular-nums">
                {remaining}
                <span className="ml-2 text-base font-medium tracking-normal">
                  {remaining === 1 ? "card" : "cards"} to study today
                </span>
              </p>
              <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground tabular-nums">
                {parts.map((p) => (
                  <li key={p.label} className="flex items-center gap-1.5">
                    <span
                      className={cn("size-2 rounded-full", p.value > 0 ? p.className : "bg-outline/40")}
                    />
                    {p.value} {p.label.toLowerCase()}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="flex items-center gap-2 text-xl font-semibold">
              <CheckCircleIcon className="text-good" />
              {reviewedToday > 0 ? "All done for today" : "Nothing to study today"}
            </p>
          )}
        </div>
        {nextDeck && (
          <Button
            variant="contained"
            size="large"
            component={Link}
            href={`/study?deckId=${encodeURIComponent(nextDeck.id)}`}
            startIcon={<PlayArrowIcon />}
            className="h-11 w-full sm:w-auto sm:px-6"
          >
            Start review
          </Button>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground tabular-nums">
        {total > 0 && (
          <LinearProgress
            variant="determinate"
            value={Math.round((reviewedToday / total) * 100)}
            aria-label="Studied today"
            className="min-w-full sm:min-w-0 sm:flex-1"
          />
        )}
        <span>
          <strong className="font-semibold text-foreground">{reviewedToday}</strong>{" "}
          {reviewedToday === 1 ? "review" : "reviews"} today
        </span>
        <span className={cn("flex items-center gap-1", streak === undefined && "invisible")}>
          <FireIcon fontSize="small" className={streak ? "text-hard" : undefined} />
          <span>
            <strong className="font-semibold text-foreground">{streak ?? 0}</strong> day streak
          </span>
        </span>
      </div>
    </Paper>
  );
}

/** More than fit on a phone, and few enough to appear at once */
const FIRST_ROWS = 8;

type RowData = Pick<
  SubjectRowProps,
  | "id"
  | "href"
  | "deckId"
  | "folder"
  | "title"
  | "label"
  | "depth"
  | "hasChildren"
  | "isCollapsed"
  | "counts"
>;

function SubjectList({
  rows,
  listRef,
  onOpenMenu,
}: {
  rows: RowData[];
  listRef: Ref<HTMLUListElement>;
  onOpenMenu: SubjectRowProps["onOpenMenu"];
}) {
  const openAddCard = useAppStore((s) => s.openAddCard);
  const toggleDeckCollapsed = useAppStore((s) => s.toggleDeckCollapsed);
  // The rest follows right after, without holding back the page or a tap
  const shown = useDeferredValue(rows, rows.slice(0, FIRST_ROWS));

  return (
    <ul ref={listRef}>
      {shown.map((row) => (
        <SubjectRow
          key={row.id ?? row.title}
          {...row}
          onToggleCollapse={toggleDeckCollapsed}
          onAddCard={openAddCard}
          onOpenMenu={onOpenMenu}
        />
      ))}
    </ul>
  );
}

export default function Library() {
  const needsBackup = useNeedsBackup();
  const profile = useActiveProfile();
  const overview = useDeckOverview(profile);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const openImportExport = useAppStore((s) => s.openImportExport);
  const collapsedDeckPaths = useAppStore((s) => s.collapsedDeckPaths);
  const createSubject = useDeckStore((s) => s.createSubject);
  const directories = useDirectories();
  const problems = useLiveQuery(async () => {
    const files = await db.deckFiles.toArray();
    return new Set(files.filter((f) => f.problem).map((f) => f.id));
  }, []);

  const streak = useLiveQuery(async () => {
    if (!profile) return undefined;
    return getStreak(profile.id, profile.dayRolloverHour);
  }, [profile]);

  const nodes = useMemo(() => {
    if (!overview) return [];
    const tree = sortBy === "work" ? sortByWork(overview.tree) : overview.tree;
    const q = query.trim().toLowerCase();
    if (!q) return flattenDeckTree(tree, new Set(collapsedDeckPaths));
    // Matches can sit anywhere in the tree, so show them flat with their full name
    return flattenDeckTree(tree, new Set())
      .filter((node) => node.deck && node.path.toLowerCase().includes(q))
      .map((node) => ({ ...node, label: node.path, depth: 0, children: [] }));
  }, [overview, collapsedDeckPaths, query, sortBy]);

  /** Folders whose cards could not be loaded yet */
  const folders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!overview || !directories) return [];
    return directoriesWithoutDeck(overview.tree, directories).filter((d) =>
      d.name.toLowerCase().includes(q)
    );
  }, [overview, directories, query]);

  const rows = useMemo<RowData[]>(() => {
    const collapsed = new Set(collapsedDeckPaths);
    const folderOf = new Map(directories?.map((d) => [d.deckId, d]));
    const folderState = (id: string) => (problems?.has(id) ? "problem" : "connected");
    return [
      ...nodes.map(({ deck, path, label, depth, children, rolledCounts }) => {
        const directory = deck && folderOf.get(deck.id);
        return {
          id: deck?.id ?? null,
          href: deck && subjectHref(deck.id, Boolean(directory)),
          deckId: deck?.id ?? null,
          folder: directory ? (folderState(directory.id) as RowData["folder"]) : undefined,
          title: path,
          label,
          depth,
          hasChildren: children.length > 0,
          isCollapsed: collapsed.has(path),
          counts: rolledCounts,
        };
      }),
      ...folders.map(({ id, name }) => ({
        id,
        href: subjectHref(id, true),
        deckId: null,
        folder: folderState(id) as RowData["folder"],
        title: name,
        label: name,
        depth: 0,
        hasChildren: false,
        isCollapsed: false,
        counts: null,
      })),
    ];
  }, [nodes, folders, directories, problems, collapsedDeckPaths]);

  const [menuTarget, setMenuTarget] = useState<SubjectMenuTarget | null>(null);
  const closeMenu = useCallback(() => setMenuTarget(null), []);
  const decks = overview?.items;
  const openMenu = useCallback(
    (button: HTMLElement, id: string) => {
      const deck = decks?.find((item) => item.deck.id === id)?.deck ?? null;
      setMenuTarget({ button, id, deck });
    },
    [decks]
  );

  // Arrow keys move between subjects; Right and Left show and hide topics
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || isTypingTarget(e.target)) return;
      const rows = Array.from(listRef.current?.children ?? []);
      const current = rows.findIndex((row) => row.contains(document.activeElement));

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const next =
          current === -1
            ? 0
            : Math.max(0, Math.min(rows.length - 1, current + (e.key === "ArrowDown" ? 1 : -1)));
        const target = rows[next]?.querySelector<HTMLElement>("a, button");
        if (!target) return;
        e.preventDefault();
        target.focus();
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const toggle = rows[current]?.querySelector<HTMLElement>("[data-topics-toggle]");
        if (toggle && toggle.getAttribute("aria-expanded") === String(e.key === "ArrowLeft")) {
          e.preventDefault();
          toggle.click();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!overview || !directories || needsBackup === undefined) return <LibrarySkeleton />;

  const canAddFolders = canUseDirectories();
  const rowCount = overview.items.length + directoriesWithoutDeck(overview.tree, directories).length;

  if (rowCount === 0) {
    return (
      <PageMessage
        title="Your library is empty"
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            {canAddFolders && (
              <Button
                variant="contained"
                startIcon={<FolderIcon />}
                onClick={() => void startAddingDirectory()}
              >
                Add folder
              </Button>
            )}
            <Button
              variant={canAddFolders ? "outlined" : "contained"}
              startIcon={<AddIcon />}
              onClick={createSubject}
            >
              New subject
            </Button>
            <Button
              variant="outlined"
              startIcon={<UploadIcon />}
              onClick={() => openImportExport("import")}
            >
              Import file
            </Button>
          </div>
        }
      >
        {canAddFolders && "Add your course folders. Each one becomes a subject with its files and cards."}
      </PageMessage>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Typography variant="h1">Library</Typography>

      {needsBackup && <BackupReminder />}

      <TodayPanel overview={overview} streak={streak} />

      <section aria-label="Subjects" className="flex flex-col gap-3">
        {rowCount >= MIN_ROWS_FOR_CONTROLS && (
          <Later placeholder={<div className="h-10" />}>
            <div className="flex gap-3">
              <TextField
                type="search"
                placeholder="Find a subject"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="sm:max-w-72"
                slotProps={{
                  htmlInput: { "aria-label": "Find a subject" },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
              />
              <SelectField
                label="Sort by"
                value={sortBy}
                onChange={setSortBy}
                options={SORT_OPTIONS}
                className="ml-auto w-44 shrink-0"
              />
            </div>
          </Later>
        )}
        <Paper variant="outlined" className="overflow-hidden">
          <SubjectListHeader />
          {rows.length === 0 && (
            <p className="py-10 text-center text-sm text-muted-foreground">No matching subjects</p>
          )}
          <SubjectList rows={rows} listRef={listRef} onOpenMenu={openMenu} />
        </Paper>
      </section>
      <SubjectMenu target={menuTarget} onClose={closeMenu} />
    </div>
  );
}
