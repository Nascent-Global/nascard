import { Suspense } from "react";
import CardBrowser from "@/components/CardBrowser";

export default function BrowsePage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Loading card browser…
        </div>
      }
    >
      <CardBrowser />
    </Suspense>
  );
}
