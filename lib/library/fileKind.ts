export type FileKind = "pdf" | "image" | "markdown" | "text" | "unknown" | "external";

const IMAGE_TYPES: Record<string, string> = {
  avif: "image/avif",
  bmp: "image/bmp",
  gif: "image/gif",
  ico: "image/x-icon",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  svg: "image/svg+xml",
  webp: "image/webp",
};

/** Extension to highlight.js language. An empty string means plain text. */
const TEXT_LANGUAGES: Record<string, string> = {
  bash: "bash", c: "c", cc: "cpp", conf: "ini", cpp: "cpp", cs: "csharp", css: "css", csv: "",
  diff: "diff", go: "go", h: "c", hpp: "cpp", html: "xml", ini: "ini", java: "java",
  js: "javascript", json: "json", jsx: "javascript", kt: "kotlin", log: "", lua: "lua",
  mjs: "javascript", org: "", php: "php", py: "python", r: "r", rb: "ruby", rs: "rust",
  scss: "scss", sh: "bash", sql: "sql", swift: "swift", tex: "", toml: "ini", ts: "typescript",
  tsv: "", tsx: "typescript", txt: "", xml: "xml", yaml: "yaml", yml: "yaml",
};

/** Common formats that are never text, so there is no point in reading them first */
const EXTERNAL = new Set(
  (
    "7z apk avi bin class db dll dmg doc docm docx epub exe flac gz iso jar key m4a mkv mov mp3 " +
    "mp4 numbers o odp ods odt ogg pages pkg ppt pptm pptx pyc rar so sqlite tar wasm wav webm " +
    "xls xlsm xlsx xz zip"
  ).split(" ")
);

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/** "unknown" files are worth a try as text: see `decodeText` */
export function getFileKind(name: string): FileKind {
  const ext = fileExtension(name);
  if (ext === "pdf") return "pdf";
  if (ext in IMAGE_TYPES) return "image";
  if (ext === "md" || ext === "markdown") return "markdown";
  if (ext in TEXT_LANGUAGES) return "text";
  return EXTERNAL.has(ext) ? "external" : "unknown";
}

export function imageType(name: string): string {
  return IMAGE_TYPES[fileExtension(name)] ?? "application/octet-stream";
}

/** Returns null when the bytes are not text. */
export function decodeText(bytes: Uint8Array): string | null {
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** Puts a file in a Markdown code block, with a fence longer than any inside the file. */
export function toCodeBlock(name: string, text: string): string {
  const longest = Math.max(0, ...Array.from(text.matchAll(/`+/g), (run) => run[0].length));
  const fence = "`".repeat(Math.max(3, longest + 1));
  const language = TEXT_LANGUAGES[fileExtension(name)] || "plaintext";
  return `${fence}${language}\n${text}\n${fence}`;
}
