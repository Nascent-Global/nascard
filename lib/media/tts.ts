import { stripClozeSyntax } from "@/lib/srs/cloze";

/**
 * Strips Markdown, code fences, images, and cloze syntax to produce clean spoken text.
 */
export function cleanTextForSpeech(raw: string): string {
  return stripClozeSyntax(raw)
    .replace(/```[\s\S]*?```/g, " code block ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\$\$[\s\S]*?\$\$/g, " formula ")
    .replace(/\$([^$]+)\$/g, "$1")
    .replace(/[#*_`>~|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isTtsSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function stopSpeaking(): void {
  if (!isTtsSupported()) return;
  window.speechSynthesis.cancel();
}

export function speakText(raw: string, lang?: string): boolean {
  if (!isTtsSupported()) return false;
  const text = cleanTextForSpeech(raw);
  if (!text) return false;

  stopSpeaking();
  const utterance = new SpeechSynthesisUtterance(text);
  if (lang) utterance.lang = lang;
  utterance.rate = 0.95;
  window.speechSynthesis.speak(utterance);
  return true;
}
