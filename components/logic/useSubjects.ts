import { useMemo, useSyncExternalStore } from "react";
import { db } from "@/lib/db/database";
import { LiveRows } from "@/lib/db/liveRows";
import type { StudyDirectory } from "@/lib/db/types";
import { canUseDirectories } from "@/lib/library/client";
import { findSubject, type Subject } from "@/lib/library/subjects";
import { useActiveProfile } from "./useActiveProfile";
import { useDeckOverview } from "./useDeckOverview";

/** Shared and kept, so that a page knows its folders the first time it renders */
const allDirectories = new LiveRows<{ directories: StudyDirectory }>(
  {
    directories: {
      table: db.directories,
      load: () => db.directories.toArray(),
      keep: () => true,
      sort: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
    },
  },
  Infinity
);

const nothing = () => undefined;

/** The connected folders by name. Undefined while loading, and always empty on the website. */
export function useDirectories(): StudyDirectory[] | undefined {
  const profileId = useActiveProfile()?.id;
  const all = useSyncExternalStore(allDirectories.subscribe, allDirectories.get, nothing);
  return useMemo(() => {
    if (!profileId || !all) return undefined;
    // A restored backup can contain folders, but a website cannot open them
    if (!canUseDirectories()) return [];
    return all.directories.filter((d) => d.profileId === profileId);
  }, [profileId, all]);
}

/** A subject or topic, by the id of its deck or directory. Null when it does not exist. */
export function useSubject(id: string | null): Subject | null | undefined {
  const overview = useDeckOverview(useActiveProfile());
  const directories = useDirectories();
  return useMemo(() => {
    if (!id) return null;
    if (!overview || !directories) return undefined;
    return findSubject(id, overview.tree, directories);
  }, [id, overview, directories]);
}
