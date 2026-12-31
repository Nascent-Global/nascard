import { useSearchParams } from "next/navigation";
import { directoryHref } from "@/lib/library/paths";

/** Where a study session or quiz leads back to: the directory it was started from, or the decks. */
export function useSessionExit() {
  const directoryId = useSearchParams().get("directoryId");
  return directoryId
    ? { directoryId, href: directoryHref(directoryId), label: "Back to directory" }
    : { directoryId: null, href: "/", label: "Back to decks" };
}
