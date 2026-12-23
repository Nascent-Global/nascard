import { Suspense } from "react";
import QuizSession from "@/components/QuizSession";

export default function QuizPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Preparing quiz…
        </div>
      }
    >
      <QuizSession />
    </Suspense>
  );
}
