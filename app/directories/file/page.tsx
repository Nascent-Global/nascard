import { Suspense } from "react";
import Directories from "@/components/Directories";
import { SessionSkeleton } from "@/components/skeletons";

export default function FilePage() {
  return (
    <Suspense fallback={<SessionSkeleton />}>
      <Directories page="file" />
    </Suspense>
  );
}
