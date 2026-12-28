import { Suspense } from "react";
import CardBrowser from "@/components/CardBrowser";
import { CardsSkeleton } from "@/components/skeletons";

export default function BrowsePage() {
  return (
    <Suspense fallback={<CardsSkeleton />}>
      <CardBrowser />
    </Suspense>
  );
}
