import { Suspense } from "react";
import StudySession from "@/components/StudySession";
import { SessionSkeleton } from "@/components/skeletons";

export default function StudyPage() {
  return (
    <Suspense fallback={<SessionSkeleton />}>
      <StudySession />
    </Suspense>
  );
}
