"use client";

import CircularProgress from "@mui/material/CircularProgress";
import { loadOnDemand } from "./logic/loadOnDemand";
import { CardsSkeleton, DirectorySkeleton, StatsSkeleton } from "./skeletons";

// Loaded when needed, as browsing files needs none of the charts, tables or viewers

export const CardBrowser = loadOnDemand(() => import("./CardBrowser"), CardsSkeleton);
export const StatsDashboard = loadOnDemand(() => import("./StatsDashboard"), StatsSkeleton);
export const FileView = loadOnDemand(() => import("./FileView"), DirectorySkeleton);
export const PdfViewer = loadOnDemand(() => import("./PdfViewer"), LoadingFile);

export function LoadingFile() {
  return (
    <div className="loading-placeholder flex flex-1 items-center justify-center">
      <CircularProgress aria-label="Loading file" />
    </div>
  );
}

/** Loads everything needed to show a PDF, so that opening one does not have to wait for it. */
export async function preloadPdfViewer(): Promise<void> {
  await Promise.all([
    FileView.preload(),
    PdfViewer.preload(),
    import("./PdfViewer").then(({ loadPdfJs }) => loadPdfJs()),
  ]);
}
