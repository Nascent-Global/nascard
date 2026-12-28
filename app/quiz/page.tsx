import { Suspense } from "react";
import QuizSession from "@/components/QuizSession";
import { SessionSkeleton } from "@/components/skeletons";

export default function QuizPage() {
  return (
    <Suspense fallback={<SessionSkeleton />}>
      <QuizSession />
    </Suspense>
  );
}
