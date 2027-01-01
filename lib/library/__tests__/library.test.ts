import { describe, expect, it } from "vitest";
import { sortEntries } from "../client";
import { directoriesWithoutDeck, findSubject } from "../subjects";
import { buildDeckTree } from "@/lib/srs/deckTree";
import type { Deck, StudyDirectory } from "@/lib/db/types";
import { decodeText, getFileKind, toCodeBlock } from "../fileKind";
import { baseName, fileHref, joinPath, parentPath, subjectHref } from "../paths";

describe("getFileKind", () => {
  it("decides by extension, whatever its case", () => {
    const names = ["Syllabus.PDF", "a.jpg", "README.md", "Main.java", "x.docx", "Makefile", ".env"];
    expect(names.map(getFileKind)).toEqual([
      "pdf",
      "image",
      "markdown",
      "text",
      "external",
      "unknown",
      "unknown",
    ]);
  });
});

describe("text files", () => {
  it("tells text from binary data", () => {
    expect(decodeText(new TextEncoder().encode("नमस्ते"))).toBe("नमस्ते");
    expect(decodeText(new Uint8Array([72, 0, 105]))).toBeNull();
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x41]))).toBeNull();
  });

  it("cannot be closed early by backticks in the file", () => {
    const block = toCodeBlock("a.py", "x = '''\n````\n'''");
    expect(block.startsWith("`````python\n")).toBe(true);
    expect(block.endsWith("\n`````")).toBe(true);
  });
});

describe("paths", () => {
  it("joins and splits relative paths", () => {
    expect(joinPath("", "Lab 1", "a.pdf")).toBe("Lab 1/a.pdf");
    expect(parentPath("Lab 1/a.pdf")).toBe("Lab 1");
    expect(parentPath("a.pdf")).toBe("");
    expect(baseName("Lab 1/a.pdf")).toBe("a.pdf");
  });

  it("keeps special characters through a link", () => {
    const path = "Q&A #1/100% done?.pdf";
    const url = new URL(fileHref("d1", path), "http://x");
    expect(url.searchParams.get("path")).toBe(path);
    expect(subjectHref("d1", true)).toBe("/subject?id=d1");
    expect(subjectHref("d1", false)).toBe("/subject/cards?id=d1");
  });
});

it("sorts folders first and numbers by value", () => {
  const entry = (name: string, isDir = false) => ({ name, isDir, size: 0, modified: null });
  const sorted = sortEntries([entry("Lab 10.pdf"), entry("Lab 2.pdf"), entry("PDFs", true)]);
  expect(sorted.map((e) => e.name)).toEqual(["PDFs", "Lab 2.pdf", "Lab 10.pdf"]);
});

describe("subjects", () => {
  const counts = { newCount: 1, learnCount: 0, dueCount: 2, totalCount: 5, suspendedCount: 0 };
  const deck = (id: string, title: string): Deck => ({
    id,
    title,
    profileId: "p",
    description: "",
    createdAt: 0,
    updatedAt: 0,
  });
  const folder = (id: string, deckId?: string): StudyDirectory => ({
    id,
    deckId,
    name: `folder ${id}`,
    profileId: "p",
    rootId: "r",
    path: id,
    createdAt: 0,
    updatedAt: 0,
  });
  const tree = buildDeckTree(
    [deck("cs", "CS"), deck("sort", "CS::Algorithms::Sorting"), deck("es", "Spanish")].map(
      (d) => ({ deck: d, counts })
    )
  );
  const directories = [folder("d1", "cs"), folder("d2"), folder("d3", "cs")];

  it("are found by the id of their deck or their folder", () => {
    const subject = findSubject("cs", tree, directories)!;
    expect(subject).toMatchObject({ id: "cs", name: "CS", waiting: 6, parents: [] });
    expect(subject.directory?.id).toBe("d1");
    expect(findSubject("d1", tree, directories)).toEqual(subject);
    expect(findSubject("es", tree, directories)!.directory).toBeNull();
    expect(findSubject("gone", tree, directories)).toBeNull();
  });

  it("know the way from a topic back up", () => {
    expect(findSubject("sort", tree, directories)).toMatchObject({
      name: "Sorting",
      directory: null,
      parents: [
        { id: "cs", name: "CS", hasFolder: true },
        { id: null, name: "Algorithms", hasFolder: false },
      ],
    });
  });

  it("include folders whose cards are not loaded", () => {
    expect(findSubject("d2", tree, directories)).toMatchObject({ id: "d2", deck: null });
    const listed = directoriesWithoutDeck(tree, directories).map((d) => d.id);
    expect(listed).toEqual(["d2", "d3"]);
  });
});
