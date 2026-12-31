import { describe, expect, it } from "vitest";
import { readsBetterLeftAligned } from "../cardLayout";

describe("readsBetterLeftAligned", () => {
  it("centers short prompts, also with emphasis, math or an image", () => {
    for (const text of ["What is a deadlock?", "**Bold** $x^2$", "![](nascard-media://1)", "-5 + 3"]) {
      expect(readsBetterLeftAligned(text)).toBe(false);
    }
  });

  it("aligns structured or long content to the left", () => {
    for (const text of [
      "Steps:\n\n- one\n- two",
      "1. one",
      "| a | b |\n|---|---|",
      "```js\nlet a\n```",
      "word ".repeat(60),
    ]) {
      expect(readsBetterLeftAligned(text)).toBe(true);
    }
  });
});
