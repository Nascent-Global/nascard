"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import PushPinIcon from "@mui/icons-material/PushPin";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";
import { PageMessage } from "./common";
import { openExternally } from "./FolderView";
import MarkdownContent from "./MarkdownContent";
import { LoadingFile, PdfViewer } from "./lazyViews";
import { useSubject } from "./logic/useSubjects";
import { isTypingTarget } from "./logic/handleKeyboard";
import { updateDirectory } from "@/lib/db/database";
import { LibraryError, openFileParts, readFile, type FileParts } from "@/lib/library/client";
import {
  decodeText,
  getFileKind,
  imageType,
  toCodeBlock,
  type FileKind,
} from "@/lib/library/fileKind";
import { baseName, filesHref, joinPath, parentPath } from "@/lib/library/paths";
import { useAppStore } from "@/store/appStore";

const MB = 1024 * 1024;
const TEXT_LIMIT = MB;
const WHOLE_PDF_LIMIT = 200 * MB;
const SIZE_LIMITS: Record<Exclude<FileKind, "pdf">, number> = {
  image: 50 * MB,
  markdown: TEXT_LIMIT,
  text: TEXT_LIMIT,
  unknown: TEXT_LIMIT,
  external: 0,
};

type Content =
  | { type: "pdf"; file: FileParts }
  | { type: "image"; url: string }
  | { type: "markdown"; text: string };

const NO_PREVIEW = "This type of file cannot be shown here.";

async function openPdf(rootId: string, path: string): Promise<FileParts> {
  try {
    return await openFileParts(rootId, path);
  } catch (err) {
    if (err instanceof LibraryError && err.code !== "other") throw err;
    // Files from some Android apps, such as cloud storage, can only be read as a whole
    const data = await readFile(rootId, path, WHOLE_PDF_LIMIT);
    return { size: data.length, read: async (start, end) => data.slice(start, end) };
  }
}

async function loadContent(rootId: string, path: string): Promise<Content> {
  const kind = getFileKind(path);
  if (kind === "external") throw new Error(NO_PREVIEW);
  if (kind === "pdf") return { type: "pdf", file: await openPdf(rootId, path) };
  const data = await readFile(rootId, path, SIZE_LIMITS[kind]);
  if (kind === "image") {
    const url = URL.createObjectURL(new Blob([data], { type: imageType(path) }));
    return { type: "image", url };
  }
  const text = decodeText(data);
  if (text === null) throw new Error(NO_PREVIEW);
  return {
    type: "markdown",
    text: kind === "markdown" ? text : toCodeBlock(baseName(path), text),
  };
}

export default function FileView({ id, path }: { id: string; path: string }) {
  const router = useRouter();
  const subject = useSubject(id);
  const directory = subject?.directory;
  const openAddCard = useAppStore((s) => s.openAddCard);
  const [content, setContent] = useState<Content | null>(null);
  const [error, setError] = useState<string | null>(null);

  const rootId = directory?.rootId;
  const fullPath = joinPath(directory?.path ?? "", path);
  const folderHref = filesHref(id, parentPath(path));

  useEffect(() => {
    if (!rootId) return;
    let cancelled = false;
    let url: string | null = null;
    setContent(null);
    setError(null);
    loadContent(rootId, fullPath)
      .then((next) => {
        if (next.type === "image") url = next.url;
        if (!cancelled) setContent(next);
        else if (url) URL.revokeObjectURL(url);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : NO_PREVIEW);
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [rootId, fullPath]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || isTypingTarget(e.target) || document.fullscreenElement) return;
      e.preventDefault();
      router.push(folderHref);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router, folderHref]);

  if (subject === null || directory === null) {
    return (
      <PageMessage
        title="File not found"
        action={
          <Button variant="contained" component={Link} href="/">
            Back to library
          </Button>
        }
      />
    );
  }

  const isPinned = directory?.syllabusPath === path;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-1 border-b border-border px-2 sm:px-4">
        <IconButton component={Link} href={folderHref} aria-label="Back to folder">
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="h3" component="h1" noWrap className="mr-auto min-w-0">
          {baseName(path)}
        </Typography>
        {directory && (
          <>
            {directory.deckId && (
              <Button variant="tonal" size="small" onClick={() => openAddCard(directory.deckId)}>
                Add card
              </Button>
            )}
            <IconButton
              aria-label="Pin as syllabus"
              title={isPinned ? "Unpin syllabus" : "Pin as syllabus"}
              aria-pressed={isPinned}
              onClick={() =>
                void updateDirectory(directory.id, { syllabusPath: isPinned ? undefined : path })
              }
            >
              {isPinned ? <PushPinIcon /> : <PushPinOutlinedIcon />}
            </IconButton>
            <IconButton
              aria-label="Open in default app"
              title="Open in default app"
              onClick={() => void openExternally(directory, path)}
            >
              <OpenInNewIcon />
            </IconButton>
          </>
        )}
      </div>

      {error ? (
        <PageMessage
          title={error}
          action={
            directory && (
              <Button variant="contained" onClick={() => void openExternally(directory, path)}>
                Open in default app
              </Button>
            )
          }
        />
      ) : !content ? (
        <LoadingFile />
      ) : content.type === "pdf" ? (
        <PdfViewer file={content.file} onError={setError} />
      ) : content.type === "image" ? (
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={content.url}
            alt={baseName(path)}
            onError={() => setError(NO_PREVIEW)}
            className="max-h-full max-w-full object-contain"
          />
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8">
            <MarkdownContent content={content.text} />
          </div>
        </div>
      )}
    </div>
  );
}
