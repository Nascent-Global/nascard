import { Suspense } from "react";
import Subject from "@/components/Subject";
import { SubjectSkeleton } from "@/components/skeletons";

export default function SubjectCardsPage() {
  return (
    <Suspense fallback={<SubjectSkeleton />}>
      <Subject page="cards" />
    </Suspense>
  );
}
