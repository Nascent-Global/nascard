"use client";

import { useEffect, useState } from "react";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import type { SvgIconComponent } from "@mui/icons-material";
import ArticleIcon from "@mui/icons-material/ArticleOutlined";
import FileIcon from "@mui/icons-material/InsertDriveFileOutlined";
import FolderIcon from "@mui/icons-material/FolderOutlined";
import ImageIcon from "@mui/icons-material/ImageOutlined";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import PdfIcon from "@mui/icons-material/PictureAsPdfOutlined";
import PushPinIcon from "@mui/icons-material/PushPinOutlined";
import Link from "./AppLink";
import { PageMessage } from "./common";
import { locateDirectory } from "./SubjectOptionsDialog";
import { RowList } from "./RowList";
import { preloadPdfViewer } from "./lazyViews";
import { useFolder } from "./logic/useFolder";
import { updateDirectory } from "@/lib/db/database";
import { formatBytes } from "@/lib/db/mediaGc";
import type { StudyDirectory } from "@/lib/db/types";
import { openInDefaultApp, type FolderEntry } from "@/lib/library/client";
import { getFileKind, type FileKind } from "@/lib/library/fileKind";
import { baseName, filesHref, fileHref, joinPath } from "@/lib/library/paths";
import { useAppStore } from "@/store/appStore";
import { cn } from "@/lib/utils";

const KIND_ICONS: Record<FileKind, SvgIconComponent> = {
  pdf: PdfIcon,
  image: ImageIcon,
  markdown: ArticleIcon,
  text: ArticleIcon,
  unknown: FileIcon,
  external: FileIcon,
};

const ROW_LINK =
  "min-w-0 flex-1 truncate text-left text-[0.9375rem] outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary";

/** Opens a file with the system, and says so when that fails. */
export async function openExternally(directory: StudyDirectory, path: string): Promise<void> {
  try {
    await openInDefaultApp(directory.rootId, joinPath(directory.path, path));
  } catch (err) {
    useAppStore
      .getState()
      .toast(err instanceof Error ? err.message : "Could not open this file", "error");
  }
}

function FileMenu({
  directory,
  path,
  name,
}: {
  directory: StudyDirectory;
  path: string;
  name: string;
}) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const isPinned = directory.syllabusPath === path;
  const select = (action: () => Promise<void>) => {
    setAnchorEl(null);
    void action();
  };

  return (
    <>
      <IconButton
        aria-label={`More actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={anchorEl !== null}
        onClick={(e) => setAnchorEl(e.currentTarget)}
        className="z-10 size-9"
      >
        <MoreHorizIcon fontSize="small" />
      </IconButton>
      <Menu anchorEl={anchorEl} open={anchorEl !== null} onClose={() => setAnchorEl(null)}>
        <MenuItem
          onClick={() =>
            select(() =>
              updateDirectory(directory.id, { syllabusPath: isPinned ? undefined : path })
            )
          }
        >
          {isPinned ? "Unpin syllabus" : "Pin as syllabus"}
        </MenuItem>
        <MenuItem onClick={() => select(() => openExternally(directory, path))}>
          Open in default app
        </MenuItem>
      </Menu>
    </>
  );
}

function EntryRow({
  subjectId,
  directory,
  folder,
  entry,
}: {
  subjectId: string;
  directory: StudyDirectory;
  folder: string;
  entry: FolderEntry;
}) {
  const path = joinPath(folder, entry.name);
  const kind = getFileKind(entry.name);
  const Icon = entry.isDir ? FolderIcon : KIND_ICONS[kind];

  return (
    <div className="relative flex min-h-12 items-center gap-3 border-b border-border py-1 pr-2 pl-4 transition-colors last:border-b-0 hover:bg-muted">
      <Icon className="text-muted-foreground" />
      {!entry.isDir && kind === "external" ? (
        <button
          type="button"
          data-row=""
          onClick={() => void openExternally(directory, path)}
          className={cn(ROW_LINK, "cursor-pointer")}
        >
          {entry.name}
          <span className="sr-only"> (opens in default app)</span>
        </button>
      ) : (
        <Link
          href={entry.isDir ? filesHref(subjectId, path) : fileHref(subjectId, path)}
          data-row=""
          className={ROW_LINK}
        >
          {entry.name}
        </Link>
      )}
      {directory.syllabusPath === path && (
        <PushPinIcon className="text-lg text-muted-foreground" titleAccess="Pinned as syllabus" />
      )}
      {!entry.isDir && kind === "external" && (
        <OpenInNewIcon className="text-base text-muted-foreground" />
      )}
      {!entry.isDir && (
        <>
          <span className="hidden shrink-0 text-xs text-muted-foreground tabular-nums sm:block">
            {formatBytes(entry.size)}
          </span>
          <FileMenu directory={directory} path={path} name={entry.name} />
        </>
      )}
    </div>
  );
}

function Syllabus({ subjectId, directory }: { subjectId: string; directory: StudyDirectory }) {
  const path = directory.syllabusPath;
  if (!path) return null;
  const isExternal = getFileKind(path) === "external";
  return (
    <Paper
      variant="outlined"
      component="section"
      aria-label="Syllabus"
      className="relative flex items-center gap-3 py-3 pr-2 pl-4 transition-colors hover:bg-muted"
    >
      <PushPinIcon className="text-muted-foreground" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-xs text-muted-foreground">Syllabus</span>
        {isExternal ? (
          <button
            type="button"
            onClick={() => void openExternally(directory, path)}
            className={cn(ROW_LINK, "cursor-pointer font-medium")}
          >
            {baseName(path)}
          </button>
        ) : (
          <Link href={fileHref(subjectId, path)} className={cn(ROW_LINK, "font-medium")}>
            {baseName(path)}
          </Link>
        )}
      </div>
      <FileMenu directory={directory} path={path} name={baseName(path)} />
    </Paper>
  );
}

interface FolderViewProps {
  subjectId: string;
  name: string;
  directory: StudyDirectory;
  folder: string;
}

export default function FolderView({ subjectId, name, directory, folder }: FolderViewProps) {
  const { entries, error } = useFolder(directory.rootId, joinPath(directory.path, folder));

  const hasPdf = entries?.some((entry) => getFileKind(entry.name) === "pdf") ?? false;
  useEffect(() => {
    if (!hasPdf) return;
    // After the folder itself is on screen. If it fails, opening a file tries again.
    const timer = setTimeout(() => void preloadPdfViewer().catch(() => {}), 200);
    return () => clearTimeout(timer);
  }, [hasPdf]);
  const parts = folder ? folder.split("/") : [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-5 sm:px-8">
      {parts.length > 0 && (
        <Breadcrumbs aria-label="Folder" className="text-sm">
          <Link href={filesHref(subjectId)} className="hover:underline">
            {name}
          </Link>
          {parts.slice(0, -1).map((part, i) => (
            <Link
              key={i}
              href={filesHref(subjectId, parts.slice(0, i + 1).join("/"))}
              className="hover:underline"
            >
              {part}
            </Link>
          ))}
          <span aria-current="page" className="font-medium text-foreground">
            {parts.at(-1)}
          </span>
        </Breadcrumbs>
      )}

      {parts.length === 0 && !error && <Syllabus subjectId={subjectId} directory={directory} />}

      {error ? (
        <PageMessage
          title={error.code === "not_found" ? "Folder not found" : "Cannot open this folder"}
          action={
            parts.length > 0 ? (
              <Button variant="contained" component={Link} href={filesHref(subjectId)}>
                Back to {name}
              </Button>
            ) : (
              <Button
                variant="contained"
                onClick={() => void locateDirectory(directory.id, directory.rootId)}
              >
                Locate folder
              </Button>
            )
          }
        >
          {error.code === "not_found" ? "It may have been moved or renamed." : error.message}
        </PageMessage>
      ) : !entries ? null : entries.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">This folder is empty</p>
      ) : (
        <Paper variant="outlined" className="overflow-hidden">
          <RowList label="Files and folders">
            {entries.map((entry) => (
              <EntryRow
                key={entry.name}
                subjectId={subjectId}
                directory={directory}
                folder={folder}
                entry={entry}
              />
            ))}
          </RowList>
        </Paper>
      )}
    </div>
  );
}
