/** Relative paths always use "/", on every platform. The folder itself is "". */
export function joinPath(...parts: string[]): string {
  return parts.filter(Boolean).join("/");
}

export function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function parentPath(path: string): string {
  return path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
}

export function directoryHref(id: string, path = ""): string {
  return `/directories?${new URLSearchParams({ id, ...(path && { path }) })}`;
}

export function fileHref(id: string, path: string): string {
  return `/directories/file?${new URLSearchParams({ id, path })}`;
}

export function sectionHref(section: "cards" | "stats", id: string): string {
  return `/directories/${section}?${new URLSearchParams({ id })}`;
}

/** With a directory, the session leads back to it instead of to the decks. */
export function sessionHref(
  kind: "study" | "quiz",
  deckId: string,
  directoryId?: string
): string {
  return `/${kind}?${new URLSearchParams({ deckId, ...(directoryId && { directoryId }) })}`;
}
