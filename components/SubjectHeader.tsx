"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Alert from "@mui/material/Alert";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import Link from "./AppLink";
import { DECK_FILE_PROBLEMS } from "./SubjectOptionsDialog";
import { db } from "@/lib/db/database";
import { filesHref, sectionHref, sessionHref, subjectHref } from "@/lib/library/paths";
import { canHaveFiles, type Subject } from "@/lib/library/subjects";
import { useAppStore } from "@/store/appStore";
import { useDirectoryStore } from "@/store/directoryStore";

export type SubjectSection = "files" | "cards" | "stats";

/** The same on every section, so nothing moves when switching between them. */
export default function SubjectHeader({
  subject,
  section,
}: {
  subject: Subject;
  section: SubjectSection;
}) {
  const { id, name, deck, directory, counts, waiting, parents } = subject;
  const directoryId = directory?.id;
  const problem = useLiveQuery(
    async () => (directoryId ? (await db.deckFiles.get(directoryId))?.problem : undefined),
    [directoryId]
  );
  const openAddCard = useAppStore((s) => s.openAddCard);
  const openOptions = useDirectoryStore((s) => s.openOptions);
  const isEmpty = counts?.totalCount === 0;

  return (
    <div className="mx-auto flex w-full max-w-6xl shrink-0 flex-col gap-2 px-4 pt-6 sm:px-8 sm:pt-8">
      <Breadcrumbs aria-label="Library" className="text-sm">
        <Link href="/" className="hover:underline">
          Library
        </Link>
        {parents.map((parent, i) =>
          parent.id ? (
            <Link
              key={i}
              href={subjectHref(parent.id, parent.hasFolder)}
              className="hover:underline"
            >
              {parent.name}
            </Link>
          ) : (
            <span key={i}>{parent.name}</span>
          )
        )}
      </Breadcrumbs>
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <Typography variant="h1" noWrap>
            {name}
          </Typography>
          {/* Always takes a line, so nothing moves once the counts are there */}
          <p className="min-h-5 text-sm text-muted-foreground tabular-nums">
            {counts &&
              (isEmpty
                ? "No cards yet"
                : waiting > 0
                  ? `${waiting} to study today`
                  : "Nothing left for today")}
          </p>
        </div>
        {deck && (
          <>
            <Button
              variant={isEmpty ? "contained" : "tonal"}
              onClick={() => openAddCard(deck.id)}
            >
              Add card
            </Button>
            {!isEmpty && (
              <Button variant="tonal" component={Link} href={sessionHref("quiz", deck.id, id)}>
                Quiz
              </Button>
            )}
            {waiting > 0 && (
              <Button variant="contained" component={Link} href={sessionHref("study", deck.id, id)}>
                Study
              </Button>
            )}
          </>
        )}
        <IconButton aria-label={`Options for ${name}`} onClick={() => openOptions(id)}>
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
        {canHaveFiles(subject) && (
          <Tab value="files" label="Files" component={Link} href={filesHref(id)} />
        )}
        <Tab value="cards" label="Cards" component={Link} href={sectionHref("cards", id)} />
        <Tab value="stats" label="Statistics" component={Link} href={sectionHref("stats", id)} />
      </Tabs>
    </div>
  );
}
