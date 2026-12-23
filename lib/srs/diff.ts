export type DiffStatus = "equal" | "missing" | "extra";

export interface DiffSegment {
  text: string;
  status: DiffStatus;
}

export interface AnswerDiffResult {
  exactMatch: boolean;
  normalizedMatch: boolean;
  segments: DiffSegment[];
}

function normalize(s: string): string {
  return s.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Strips simple Markdown formatting so type-in-the-answer compares against the readable expected text.
 */
export function stripFormattingForTypeCheck(text: string): string {
  return text
    .replace(/[`*_~]/g, "")
    .replace(/^\s*#+\s*/gm, "")
    .trim();
}

/**
 * Character-level LCS diff between user's typed input and the expected answer.
 * `missing` = characters in expected answer that the user didn't type.
 * `extra`   = characters the user typed that aren't in the expected answer.
 */
export function diffTypedAnswer(typed: string, expected: string): AnswerDiffResult {
  const cleanExpected = stripFormattingForTypeCheck(expected);
  const cleanTyped = typed.trim();

  const exactMatch = cleanTyped === cleanExpected;
  const normalizedMatch = normalize(cleanTyped) === normalize(cleanExpected);

  if (exactMatch) {
    return {
      exactMatch: true,
      normalizedMatch: true,
      segments: cleanExpected ? [{ text: cleanExpected, status: "equal" }] : [],
    };
  }

  // Cap length to avoid O(n*m) blowup on huge pasted text
  const a = Array.from(cleanTyped.slice(0, 200));
  const b = Array.from(cleanExpected.slice(0, 200));
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const raw: DiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ text: b[j], status: "equal" });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ text: a[i], status: "extra" });
      i++;
    } else {
      raw.push({ text: b[j], status: "missing" });
      j++;
    }
  }
  while (i < m) raw.push({ text: a[i++], status: "extra" });
  while (j < n) raw.push({ text: b[j++], status: "missing" });

  // Merge adjacent segments with identical status
  const merged: DiffSegment[] = [];
  for (const seg of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.status === seg.status) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }

  return {
    exactMatch: false,
    normalizedMatch,
    segments: merged,
  };
}
