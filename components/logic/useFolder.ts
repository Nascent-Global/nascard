import { useCallback, useEffect, useState } from "react";
import { LibraryError, listFolder, type FolderEntry } from "@/lib/library/client";

interface FolderState {
  key: string;
  entries?: FolderEntry[];
  error?: LibraryError;
}

/** Lists a folder, and again when the user comes back to the app, as files may have changed. */
export function useFolder(rootId: string | undefined, path: string) {
  const key = `${rootId}/${path}`;
  const [state, setState] = useState<FolderState>({ key: "" });

  const load = useCallback(async () => {
    if (!rootId) return;
    let next: FolderState;
    try {
      next = { key, entries: await listFolder(rootId, path) };
    } catch (err) {
      next = { key, error: err instanceof LibraryError ? err : new LibraryError("other") };
    }
    return next;
  }, [rootId, path, key]);

  useEffect(() => {
    let cancelled = false;
    const refresh = () =>
      void load().then((next) => {
        if (next && !cancelled) setState(next);
      });
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", refresh);
    };
  }, [load]);

  // Never show the previous folder under a new name
  return state.key === key ? state : { key };
}
