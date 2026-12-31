/** Characters after which centered text gets tiring to read */
const LONG_TEXT = 180;

/** Lists, tables, code, quotes and headings at the start of a line */
const BLOCK_SYNTAX = /^\s{0,3}(?:[-*+]\s|\d+[.)]\s|\||```|~~~|>|#{1,6}\s)/m;

/** Short prompts look best centered; anything structured or long reads better from the left. */
export function readsBetterLeftAligned(markdown: string): boolean {
  const text = markdown.trim();
  return text.length > LONG_TEXT || BLOCK_SYNTAX.test(text);
}
