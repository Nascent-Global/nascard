import { Suspense } from "react";
import Subject from "@/components/Subject";
import { SubjectSkeleton } from "@/components/skeletons";

export default function SubjectStatsPage() {
  return (
    <Suspense fallback={<SubjectSkeleton />}>
      <Subject page="stats" />
    </Suspense>
  );
}
