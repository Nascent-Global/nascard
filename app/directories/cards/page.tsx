import { Suspense } from "react";
import Directories from "@/components/Directories";
import { DirectorySkeleton } from "@/components/skeletons";

export default function DirectoryCardsPage() {
  return (
    <Suspense fallback={<DirectorySkeleton />}>
      <Directories page="cards" />
    </Suspense>
  );
}
