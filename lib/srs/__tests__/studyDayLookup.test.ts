import { afterEach, describe, expect, it } from "vitest";
import { getStudyDayStart, studyDayLookup } from "../sm2";

const timeZone = process.env.TZ;
afterEach(() => {
  if (timeZone === undefined) delete process.env.TZ;
  else process.env.TZ = timeZone;
});

const QUARTER_MS = 15 * 60_000;

describe("studyDayLookup", () => {
  it.each([
    ["UTC", 0],
    ["Asia/Kathmandu", -345],
    ["America/New_York", 300],
    ["America/Sao_Paulo", 180],
    ["Europe/London", 0],
    ["Australia/Lord_Howe", -660],
    ["Pacific/Apia", -780],
  ])("gives the same days as getStudyDayStart in %s", (zone, offset) => {
    process.env.TZ = zone;
    expect(new Date(Date.UTC(2026, 0, 1)).getTimezoneOffset()).toBe(offset);
    for (const rolloverHour of [0, 1, 2, 3, 4, 12, 23]) {
      const dayStartOf = studyDayLookup(rolloverHour);
      const wrong: string[] = [];
      for (const year of [2011, 2026]) {
        for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += QUARTER_MS) {
          for (const time of [t - 1, t]) {
            if (dayStartOf(time) !== getStudyDayStart(time, rolloverHour)) {
              wrong.push(`${new Date(time).toISOString()} at ${rolloverHour}`);
            }
          }
        }
      }
      expect(wrong.slice(0, 3)).toEqual([]);
    }
  });
});
