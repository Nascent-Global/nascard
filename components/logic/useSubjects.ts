import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db/database";
import type { StudyDirectory } from "@/lib/db/types";
import { canUseDirectories } from "@/lib/library/client";
import { findSubject, type Subject } from "@/lib/library/subjects";
import { useActiveProfile } from "./useActiveProfile";
import { useDeckOverview } from "./useDeckOverview";

/** The connected folders by name. Undefined while loading, and always empty on the website. */
export function useDirectories(): StudyDirectory[] | undefined {
  const profileId = useActiveProfile()?.id;
  return useLiveQuery(async () => {
    if (!profileId) return undefined;
    // A restored backup can contain folders, but a website cannot open them
    if (!canUseDirectories()) return [];
    const rows = await db.directories.where("profileId").equals(profileId).toArray();
    return rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }, [profileId]);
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
