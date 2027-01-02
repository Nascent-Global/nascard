"use client";

import { useSearchParams } from "next/navigation";
import Button from "@mui/material/Button";
import Link from "./AppLink";
import FolderView from "./FolderView";
import SubjectHeader, { type SubjectSection } from "./SubjectHeader";
import { locateDirectory } from "./SubjectOptionsDialog";
import { PageMessage } from "./common";
import { CardBrowser, FileView, StatsDashboard } from "./lazyViews";
import { SubjectSkeleton } from "./skeletons";
import { useSubject } from "./logic/useSubjects";
import { canHaveFiles } from "@/lib/library/subjects";
import { startConnectingFolder } from "@/store/directoryStore";

function Section({ id, page, path }: { id: string | null; page: SubjectSection; path: string }) {
  const subject = useSubject(id);

  if (subject === undefined) return <SubjectSkeleton />;
  if (subject === null) {
    return (
      <PageMessage
        title="Subject not found"
        action={
          <Button variant="contained" component={Link} href="/">
            Back to library
          </Button>
        }
      />
    );
  }

  const { deck, directory } = subject;
  const section = page === "files" && !canHaveFiles(subject) ? "cards" : page;
  return (
    <>
      <SubjectHeader subject={subject} section={section} />
      {section === "files" ? (
        directory ? (
          <FolderView
            subjectId={subject.id}
            name={subject.name}
            directory={directory}
            folder={path}
          />
        ) : (
          <PageMessage
            title="No folder yet"
            action={
              <Button
                variant="contained"
                onClick={() => deck && void startConnectingFolder(deck.id)}
              >
                Connect folder
              </Button>
            }
          >
            Connect the folder with your course files to open them here.
          </PageMessage>
        )
      ) : !deck ? (
        <PageMessage
          title="The cards could not be loaded"
          action={
            <Button
              variant="contained"
              onClick={() => directory && void locateDirectory(directory.id, directory.rootId)}
            >
              Locate folder
            </Button>
          }
        >
          The cards of this subject are kept in its folder, which cannot be opened.
        </PageMessage>
      ) : section === "cards" ? (
        <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 sm:px-3">
          <CardBrowser key={deck.id} rootDeckId={deck.id} />
        </div>
      ) : (
        <StatsDashboard key={deck.id} rootDeckId={deck.id} />
      )}
    </>
  );
}

/** All pages take their subject and path from the address, so Back works between folders. */
export default function Subject({ page }: { page: SubjectSection | "file" }) {
  const params = useSearchParams();
  const id = params.get("id");
  const path = params.get("path") ?? "";

  return page === "file" && id ? (
    <FileView key={`${id}/${path}`} id={id} path={path} />
  ) : (
    <Section id={id} page={page === "file" ? "files" : page} path={path} />
  );
}
