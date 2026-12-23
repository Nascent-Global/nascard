import { describe, expect, it } from "vitest";
import { diffTypedAnswer } from "../diff";

describe("diffTypedAnswer", () => {
  it("reports exact match cleanly", () => {
    const res = diffTypedAnswer("Kathmandu", "Kathmandu");
    expect(res.exactMatch).toBe(true);
    expect(res.normalizedMatch).toBe(true);
    expect(res.segments).toEqual([{ text: "Kathmandu", status: "equal" }]);
  });

  it("distinguishes case/spacing normalized match from exact match", () => {
    const res = diffTypedAnswer("  kathmandu ", "**Kathmandu**");
    expect(res.exactMatch).toBe(false);
    expect(res.normalizedMatch).toBe(true);
  });

  it("identifies missing and extra characters", () => {
    const res = diffTypedAnswer("Kthmanduu", "Kathmandu");
    expect(res.exactMatch).toBe(false);
    expect(res.segments.some((s) => s.status === "missing" && s.text === "a")).toBe(true);
    expect(res.segments.some((s) => s.status === "extra" && s.text === "u")).toBe(true);
  });
});
