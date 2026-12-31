"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import { DECK_FILE_PROBLEMS } from "./DirectoryOptionsDialog";
import { useLinkedDecks } from "./logic/useDirectory";
import { db } from "@/lib/db/database";
import type { StudyDirectory } from "@/lib/db/types";
import { directoryHref, sectionHref, sessionHref } from "@/lib/library/paths";
import { useAppStore } from "@/store/appStore";
import { useDirectoryStore } from "@/store/directoryStore";

export type DirectorySection = "files" | "cards" | "stats";

/** The same on every section, so nothing moves when switching between them. */
export default function DirectoryHeader({
  directory,
  section,
}: {
  directory: StudyDirectory;
  section: DirectorySection;
}) {
  const { id } = directory;
  const linked = useLinkedDecks()?.get(directory.deckId ?? "");
  const problem = useLiveQuery(async () => (await db.deckFiles.get(id))?.problem, [id]);
  const openAddCard = useAppStore((s) => s.openAddCard);
  const openOptions = useDirectoryStore((s) => s.openOptions);

  return (
    <div className="mx-auto flex w-full max-w-6xl shrink-0 flex-col gap-2 px-4 pt-6 sm:px-8 sm:pt-8">
      <Link href="/directories" className="self-start text-sm text-muted-foreground hover:underline">
        Directories
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <Typography variant="h1" noWrap>
            {directory.name}
          </Typography>
          {/* Always takes a line, so nothing moves once the counts are there */}
          <p className="min-h-5 text-sm text-muted-foreground tabular-nums">
            {linked &&
              (linked.counts.totalCount === 0
                ? "No cards yet"
                : linked.waiting > 0
                  ? `${linked.waiting} to study today`
                  : "Nothing left for today")}
          </p>
        </div>
        {linked && (
          <>
            <Button
              variant={linked.counts.totalCount === 0 ? "contained" : "tonal"}
              onClick={() => openAddCard(linked.deck.id)}
            >
              Add card
            </Button>
            {linked.counts.totalCount > 0 && (
              <Button variant="tonal" component={Link} href={sessionHref("quiz", linked.deck.id, id)}>
                Quiz
              </Button>
            )}
            {linked.waiting > 0 && (
              <Button
                variant="contained"
                component={Link}
                href={sessionHref("study", linked.deck.id, id)}
              >
                Study
              </Button>
            )}
          </>
        )}
        <IconButton aria-label="Directory options" onClick={() => openOptions(id)}>
          <SettingsIcon />
        </IconButton>
      </div>

      {/* A missing folder is shown by the file list itself */}
      {problem && problem !== "not_found" && (
        <Alert
          severity="warning"
          action={
            <Button size="small" color="inherit" onClick={() => openOptions(id)}>
              Options
            </Button>
          }
        >
          {DECK_FILE_PROBLEMS[problem]}
        </Alert>
      )}

      <Tabs
        value={section}
        role="navigation"
        aria-label="Sections"
        className="border-b border-border"
      >
        <Tab value="files" label="Files" component={Link} href={directoryHref(id)} />
        <Tab value="cards" label="Cards" component={Link} href={sectionHref("cards", id)} />
        <Tab value="stats" label="Statistics" component={Link} href={sectionHref("stats", id)} />
      </Tabs>
    </div>
  );
}
