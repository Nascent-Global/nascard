import { useSearchParams } from "next/navigation";
import { subjectHref } from "@/lib/library/paths";
import { useSubject } from "./useSubjects";

/** Where a study session or quiz leads back to: the subject it was started from, or the library. */
export function useSessionExit() {
  const subjectId = useSearchParams().get("subjectId");
  const subject = useSubject(subjectId);
  if (!subjectId || subject === null) {
    return { subjectId: null, href: "/", label: "Back to library" };
  }
  const label = `Back to ${subject && subject.parents.length > 0 ? "topic" : "subject"}`;
  return { subjectId, href: subjectHref(subjectId, Boolean(subject?.directory)), label };
}
