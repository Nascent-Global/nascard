import { describe, expect, it } from "vitest";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import { buildLivePreview } from "@/lib/editor/livePreview";

/** Returns the text covered by replaced (hidden or rendered) ranges. */
function replaced(doc: string, { cursor, cloze = false }: { cursor?: number; cloze?: boolean } = {}) {
  const state = EditorState.create({
    doc,
    selection: { anchor: cursor ?? 0 },
    extensions: [markdown({ base: markdownLanguage })],
  });
  const { decorations, atoms } = buildLivePreview(state, {
    focused: cursor !== undefined,
    cloze,
  });
  const out: string[] = [];
  decorations.between(0, doc.length, (from, to, value) => {
    if (to > from && value.spec.class === undefined) out.push(doc.slice(from, to));
  });
  return { out, atoms: atoms.size };
}

describe("buildLivePreview", () => {
  it("renders a pasted image even when the cursor is right after it", () => {
    const image = "![photo](nascard-media://abc-123)";
    expect(replaced(image, { cursor: image.length })).toEqual({ out: [image], atoms: 1 });
  });

  it("shows web image syntax only while the cursor is on it", () => {
    const image = "![a](https://example.com/a.png)";
    expect(replaced(image).out).toEqual([image]);
    expect(replaced(image, { cursor: 5 }).out).toEqual([]);
  });

  it("hides formatting marks until the cursor touches them", () => {
    const doc = "some **bold** and *it*";
    expect(replaced(doc, { cursor: 0 }).out).toEqual(["**", "**", "*", "*"]);
    expect(replaced(doc, { cursor: 8 }).out).toEqual(["*", "*"]);
  });

  it("hides heading marks including the space", () => {
    expect(replaced("## Title\n\ntext").out).toEqual(["## "]);
  });

  it("renders inline and multi-line math, and ignores marks inside it", () => {
    expect(replaced("x $a*b*c$ y").out).toEqual(["$a*b*c$"]);
    expect(replaced("x\n\n$$\na\n$$").out).toEqual(["$$\na\n$$"]);
  });

  it("leaves dollars inside code alone", () => {
    expect(replaced("`$a$`").out).toEqual(["`", "`"]);
  });

  it("hides cloze syntax and hint only for cloze cards", () => {
    const doc = "It is {{c1::Kathmandu::city}}.";
    expect(replaced(doc, { cloze: true }).out).toEqual(["{{c1::", "::city}}"]);
    expect(replaced(doc).out).toEqual([]);
  });
});
