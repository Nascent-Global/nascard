"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import FolderIcon from "@mui/icons-material/FolderOutlined";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import { PageMessage } from "./common";
import { RowList } from "./RowList";
import { DirectorySkeleton } from "./skeletons";
import { useActiveProfile } from "./logic/useActiveProfile";
import { useLinkedDecks } from "./logic/useDirectory";
import { db } from "@/lib/db/database";
import { directoryHref } from "@/lib/library/paths";
import { startAddingDirectory, useDirectoryStore } from "@/store/directoryStore";

export default function DirectoryList() {
  const profile = useActiveProfile();
  const linkedDecks = useLinkedDecks();
  const openOptions = useDirectoryStore((s) => s.openOptions);
  const directories = useLiveQuery(async () => {
    if (!profile) return undefined;
    const rows = await db.directories.where("profileId").equals(profile.id).toArray();
    return rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }, [profile]);

  if (!directories || !linkedDecks) return <DirectorySkeleton />;

  if (directories.length === 0) {
    return (
      <PageMessage
        title="No directories yet"
        action={
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => void startAddingDirectory()}
          >
            Add directory
          </Button>
        }
      >
        Add your course folders. Each one gets its own files, cards and statistics.
      </PageMessage>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <Typography variant="h1">Directories</Typography>
      <Paper variant="outlined" className="overflow-hidden">
        <RowList label="Directories">
          {directories.map((directory) => {
            const linked = directory.deckId ? linkedDecks.get(directory.deckId) : undefined;
            return (
              <div
                key={directory.id}
                className="relative flex min-h-14 items-center gap-3 border-b border-border py-1.5 pr-2 pl-4 transition-colors last:border-b-0 hover:bg-muted"
              >
                <FolderIcon className="text-muted-foreground" />
                {/* The ::after covers the whole row */}
                <Link
                  href={directoryHref(directory.id)}
                  data-row=""
                  className="block min-w-0 flex-1 truncate text-[0.9375rem] font-medium outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary"
                >
                  {directory.name}
                </Link>
                {linked && linked.waiting > 0 && (
                  <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                    {linked.waiting} to study
                  </span>
                )}
                <IconButton
                  aria-label={`Options for ${directory.name}`}
                  onClick={() => openOptions(directory.id)}
                  className="z-10 size-9"
                >
                  <SettingsIcon fontSize="small" />
                </IconButton>
              </div>
            );
          })}
        </RowList>
      </Paper>
    </div>
  );
}
