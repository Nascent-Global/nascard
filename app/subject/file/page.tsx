import { Suspense } from "react";
import Subject from "@/components/Subject";
import { SessionSkeleton } from "@/components/skeletons";

export default function FilePage() {
  return (
    <Suspense fallback={<SessionSkeleton />}>
      <Subject page="file" />
    </Suspense>
  );
}
