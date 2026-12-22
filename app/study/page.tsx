import { Suspense } from "react";
import StudySession from "@/components/StudySession";

export default function StudyPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Loading study session…
        </div>
      }
    >
      <StudySession />
    </Suspense>
  );
}
