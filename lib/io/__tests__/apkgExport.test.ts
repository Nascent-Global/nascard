import { describe, expect, it } from "vitest";
import { formatApkgFilename, markdownToAnkiHtml } from "../apkgExport";

describe("apkg export helpers", () => {
  it("converts markdown formatting, code fences, and media links to Anki HTML", () => {
    const mediaMap = new Map([["abc-123", "nascard_abc_0.png"]]);
    const html = markdownToAnkiHtml(
      "**Hello** *world* `code`\n![pic](nascard-media://abc-123)\n```ts\nconst x = 1;\n```",
      mediaMap
    );
    expect(html).toContain("<b>Hello</b>");
    expect(html).toContain("<i>world</i>");
    expect(html).toContain("<code>code</code>");
    expect(html).toContain('<img src="nascard_abc_0.png" alt="pic" />');
    expect(html).toContain("<pre><code>const x = 1;</code></pre>");
  });

  it("formats .apkg filenames safely", () => {
    expect(formatApkgFilename("CS::Algorithms & Trees")).toBe("cs-algorithms-trees.apkg");
  });
});
