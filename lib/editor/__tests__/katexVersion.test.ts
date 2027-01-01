import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import katex from "katex";
import { describe, expect, it } from "vitest";

const appRequire = createRequire(path.resolve(__dirname, "../../../package.json"));

describe("KaTeX", () => {
  // Cards are rendered by the copy rehype-katex uses, but styled with the app's stylesheet.
  // Class names differ between versions, so a mismatch breaks fractions and roots.
  it("has one version for cards, the editor and the stylesheet", () => {
    const cardRequire = createRequire(appRequire.resolve("rehype-katex"));
    expect(cardRequire.resolve("katex")).toBe(appRequire.resolve("katex"));
  });

  it("has styles for the classes that hold a formula's height", () => {
    const css = readFileSync(appRequire.resolve("katex/dist/katex.min.css"), "utf8");
    const html = katex.renderToString("\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}");
    for (const name of ["base", "strut", "vlist-t", "svg-align"]) {
      expect(html).toMatch(new RegExp(`class="[^"]*\\b${name}\\b`));
      expect(css).toContain(`.${name}`);
    }
  });
});
