import { Suspense } from "react";
import Directories from "@/components/Directories";
import { DirectorySkeleton } from "@/components/skeletons";

export default function DirectoryStatsPage() {
  return (
    <Suspense fallback={<DirectorySkeleton />}>
      <Directories page="stats" />
    </Suspense>
  );
}
