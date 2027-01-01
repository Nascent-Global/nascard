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

/** Where a subject opens: on its files if it has a folder, otherwise on its cards. */
export function subjectHref(id: string, hasFolder: boolean): string {
  return hasFolder ? filesHref(id) : sectionHref("cards", id);
}

export function filesHref(id: string, path = ""): string {
  return `/subject?${new URLSearchParams({ id, ...(path && { path }) })}`;
}

export function fileHref(id: string, path: string): string {
  return `/subject/file?${new URLSearchParams({ id, path })}`;
}

export function sectionHref(section: "cards" | "stats", id: string): string {
  return `/subject/${section}?${new URLSearchParams({ id })}`;
}

/** With a subject, the session leads back to it instead of to the library. */
export function sessionHref(kind: "study" | "quiz", deckId: string, subjectId?: string): string {
  return `/${kind}?${new URLSearchParams({ deckId, ...(subjectId && { subjectId }) })}`;
}
