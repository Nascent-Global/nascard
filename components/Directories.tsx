"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Button from "@mui/material/Button";
import DirectoryHeader, { type DirectorySection } from "./DirectoryHeader";
import DirectoryList from "./DirectoryList";
import { locateDirectory } from "./DirectoryOptionsDialog";
import DirectoryView from "./DirectoryView";
import { PageMessage } from "./common";
import { CardBrowser, FileView, StatsDashboard } from "./lazyViews";
import { DirectorySkeleton } from "./skeletons";
import { useDirectory } from "./logic/useDirectory";
import { canUseDirectories } from "@/lib/library/client";

function Section({ id, section, path }: { id: string; section: DirectorySection; path: string }) {
  const directory = useDirectory(id);

  if (directory === undefined) return <DirectorySkeleton />;
  if (directory === null) {
    return (
      <PageMessage
        title="Directory not found"
        action={
          <Button variant="contained" component={Link} href="/directories">
            Back to directories
          </Button>
        }
      />
    );
  }

  const { deckId } = directory;
  return (
    <>
      <DirectoryHeader directory={directory} section={section} />
      {section === "files" ? (
        <DirectoryView directory={directory} folder={path} />
      ) : !deckId ? (
        <PageMessage
          title="The cards could not be loaded"
          action={
            <Button
              variant="contained"
              onClick={() => void locateDirectory(directory.id, directory.rootId)}
            >
              Locate folder
            </Button>
          }
        >
          The cards of a directory are kept in its folder, which cannot be opened.
        </PageMessage>
      ) : section === "cards" ? (
        <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 sm:px-3">
          <CardBrowser rootDeckId={deckId} />
        </div>
      ) : (
        <StatsDashboard rootDeckId={deckId} directoryId={id} />
      )}
    </>
  );
}

/** All pages take their directory and path from the address, so Back works between folders. */
export default function Directories({ page }: { page: DirectorySection | "file" }) {
  const params = useSearchParams();
  const id = params.get("id");
  const path = params.get("path") ?? "";

  if (!canUseDirectories()) {
    return (
      <PageMessage title="Directories need the Nascard app">
        A website cannot open the folders on your device. Install Nascard on a computer or an
        Android phone to use them.
      </PageMessage>
    );
  }
  if (!id) return <DirectoryList />;
  return page === "file" ? (
    <FileView key={`${id}/${path}`} id={id} path={path} />
  ) : (
    <Section id={id} section={page} path={path} />
  );
}
