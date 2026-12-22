import { describe, expect, it } from "vitest";
import {
  extractClozeIndices,
  hasClozeSyntax,
  renderClozeText,
  stripClozeSyntax,
} from "../cloze";

describe("cloze utilities", () => {
  it("extracts sorted unique cloze indices", () => {
    const text = "{{c2::Paris}} is the capital of {{c1::France}} and {{c2::city of light::nickname}}.";
    expect(extractClozeIndices(text)).toEqual([1, 2]);
    expect(hasClozeSyntax(text)).toBe(true);
    expect(hasClozeSyntax("Plain text without cloze")).toBe(false);
  });

  it("renders front blank/hint and reveals back highlight cleanly", () => {
    const text = "Default ease is {{c1::2.5}} and floor is {{c2::1.3::minimum}}.";
    expect(renderClozeText(text, 1, "front")).toBe(
      "Default ease is **`[...]`** and floor is 1.3."
    );
    expect(renderClozeText(text, 1, "back")).toBe(
      "Default ease is **2.5** and floor is 1.3."
    );
    expect(renderClozeText(text, 2, "front")).toBe(
      "Default ease is 2.5 and floor is **`[minimum]`**."
    );
    expect(renderClozeText(text, 2, "back")).toBe(
      "Default ease is 2.5 and floor is **1.3**."
    );
  });

  it("strips cloze syntax for search/browser previews", () => {
    expect(stripClozeSyntax("The {{c1::mitochondria::organelle}} makes ATP.")).toBe(
      "The mitochondria makes ATP."
    );
  });
});
