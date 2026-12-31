import { describe, expect, it } from "vitest";
import { sortEntries } from "../client";
import { decodeText, getFileKind, toCodeBlock } from "../fileKind";
import { baseName, directoryHref, fileHref, joinPath, parentPath } from "../paths";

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
    expect(directoryHref("d1")).toBe("/directories?id=d1");
  });
});

it("sorts folders first and numbers by value", () => {
  const entry = (name: string, isDir = false) => ({ name, isDir, size: 0, modified: null });
  const sorted = sortEntries([entry("Lab 10.pdf"), entry("Lab 2.pdf"), entry("PDFs", true)]);
  expect(sorted.map((e) => e.name)).toEqual(["PDFs", "Lab 2.pdf", "Lab 10.pdf"]);
});
