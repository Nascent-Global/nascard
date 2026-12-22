import { describe, expect, it } from "vitest";
import {
  detectDelimiter,
  mapRowsToCards,
  parseDelimited,
  serializeCardsToCsv,
} from "../csv";

describe("CSV / TSV utilities", () => {
  it("auto-detects comma, tab, and semicolon delimiters", () => {
    expect(detectDelimiter("Front,Back,Tags\na,b,c")).toBe(",");
    expect(detectDelimiter("Front\tBack\tTags\na\tb\tc")).toBe("\t");
    expect(detectDelimiter("Front;Back;Tags\na;b;c")).toBe(";");
  });

  it("parses quoted cells with commas, escaped quotes, and embedded newlines", () => {
    const csv = 'Front,Back,Tags\n"Hello, ""World""","Line 1\nLine 2",tag1 tag2';
    const parsed = parseDelimited(csv);
    expect(parsed.delimiter).toBe(",");
    expect(parsed.rows).toEqual([
      ["Front", "Back", "Tags"],
      ['Hello, "World"', "Line 1\nLine 2", "tag1 tag2"],
    ]);
  });

  it("round-trips cards through serializeCardsToCsv -> parseDelimited -> mapRowsToCards", () => {
    const cards = [
      { question: "What is 1+1?", answer: "**2**", tags: ["math", "easy"] },
      { question: 'Quote: "hi", test', answer: "Line A\nLine B", tags: ["edge"] },
    ];
    const csv = serializeCardsToCsv(cards);
    const { rows } = parseDelimited(csv);
    const mapped = mapRowsToCards(rows, {
      frontIndex: 0,
      backIndex: 1,
      tagsIndex: 2,
      skipHeader: true,
    });
    expect(mapped).toEqual(cards);
  });

  it("skips empty or incomplete rows when mapping", () => {
    const rows = [
      ["Front", "Back"],
      ["Q1", "A1"],
      ["OnlyFront", ""],
      ["", "OnlyBack"],
    ];
    expect(
      mapRowsToCards(rows, { frontIndex: 0, backIndex: 1, tagsIndex: null, skipHeader: true })
    ).toEqual([{ question: "Q1", answer: "A1", tags: [] }]);
  });
});
