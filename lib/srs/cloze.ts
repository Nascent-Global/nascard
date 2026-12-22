const CLOZE_REGEX = /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g;

/**
 * Extracts unique sorted cloze deletion indices (e.g. [1, 2]) from text.
 */
export function extractClozeIndices(text: string): number[] {
  const found = new Set<number>();
  let match: RegExpExecArray | null;
  const re = new RegExp(CLOZE_REGEX.source, "g");
  while ((match = re.exec(text)) !== null) {
    const idx = Number(match[1]);
    if (Number.isInteger(idx) && idx >= 1) found.add(idx);
  }
  return Array.from(found).sort((a, b) => a - b);
}

/**
 * Returns true if the text contains at least one valid {{cN::...}} cloze deletion.
 */
export function hasClozeSyntax(text: string): boolean {
  return extractClozeIndices(text).length > 0;
}

/**
 * Renders cloze text for either the front (hidden blank/hint) or back (revealed highlight).
 * Other cloze numbers are shown as plain text.
 */
export function renderClozeText(
  text: string,
  activeIndex: number,
  side: "front" | "back"
): string {
  return text.replace(CLOZE_REGEX, (_full, idxStr: string, content: string, hint?: string) => {
    const idx = Number(idxStr);
    if (idx !== activeIndex) {
      return content;
    }
    if (side === "front") {
      const label = hint?.trim() ? `[${hint.trim()}]` : "[...]";
      return `**\`${label}\`**`;
    }
    return `**${content}**`;
  });
}

/**
 * Removes cloze markers so card browser / search shows clean readable text.
 */
export function stripClozeSyntax(text: string): string {
  return text.replace(CLOZE_REGEX, (_full, _idx: string, content: string) => content);
}
