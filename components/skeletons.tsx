import type { ReactNode } from "react";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import BrandLogo from "./BrandLogo";
import { cn } from "@/lib/utils";

/** First thing shown when the app starts, already in the exported HTML. */
export function SplashScreen() {
  return (
    <div role="status" className="flex h-dvh items-center justify-center">
      <BrandLogo variant="icon" className="size-32 animate-pulse" />
      <span className="sr-only">Loading Nascard</span>
    </div>
  );
}

/**
 * Wrapper for page placeholders. They mirror the real layout so nothing jumps, and appear
 * after a short delay, because most pages load too fast to need one.
 */
function Loading({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div role="status" className={cn("loading-placeholder mx-auto flex w-full flex-1 flex-col", className)}>
      <span className="sr-only">Loading</span>
      {children}
    </div>
  );
}

function times(count: number, render: (index: number) => ReactNode) {
  return Array.from({ length: count }, (_, i) => render(i));
}

export function DecksSkeleton() {
  return (
    <Loading className="gap-6">
      <Skeleton variant="rounded" className="h-9 w-32" />
      <Skeleton variant="rounded" className="h-40 rounded-xl" />
      <Paper variant="outlined" className="overflow-hidden rounded-xl">
        {times(5, (i) => (
          <div
            key={i}
            className="flex min-h-13 items-center justify-between gap-4 border-b border-border px-4 last:border-b-0"
          >
            <div className="flex-1">
              <Skeleton className="w-2/5 text-base" />
            </div>
            <Skeleton variant="rounded" className="h-5 w-36" />
          </div>
        ))}
      </Paper>
    </Loading>
  );
}

/** The list of directories, and the files in one */
export function DirectorySkeleton() {
  return (
    <Loading className="max-w-5xl gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <Skeleton variant="rounded" className="h-9 w-48" />
      <Paper variant="outlined" className="overflow-hidden rounded-xl">
        {times(6, (i) => (
          <div
            key={i}
            className="flex h-14 items-center gap-4 border-b border-border px-4 last:border-b-0"
          >
            <Skeleton variant="rounded" className="size-6" />
            <Skeleton className="w-2/5 text-base" />
          </div>
        ))}
      </Paper>
    </Loading>
  );
}

export function CardsSkeleton() {
  return (
    <Loading className="flex-row">
      <div className="flex min-w-0 flex-1 flex-col pt-5">
        <div className="flex flex-col gap-3 px-4 pb-3 sm:px-5">
          <Skeleton variant="rounded" className="h-9 w-40" />
          <Skeleton variant="rounded" className="h-10" />
        </div>
        <div className="border-t border-border">
          {times(9, (i) => (
            <div key={i} className="flex h-14 items-center gap-6 border-b border-border px-5">
              <div className="flex-1">
                <Skeleton className="w-3/5 text-sm" />
                <Skeleton className="w-1/4 text-xs" />
              </div>
              <Skeleton className="w-10 text-xs" />
            </div>
          ))}
        </div>
      </div>
      <div className="hidden w-88 shrink-0 border-l border-border bg-card lg:block" />
    </Loading>
  );
}

export function StatsSkeleton() {
  return (
    <Loading className="max-w-6xl gap-4 px-4 py-6 sm:px-8 sm:py-8">
      <Skeleton variant="rounded" className="h-9 w-40" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {times(4, (i) => (
          <Skeleton key={i} variant="rounded" className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton variant="rounded" className="h-48 rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton variant="rounded" className="h-56 rounded-xl" />
        <Skeleton variant="rounded" className="h-56 rounded-xl" />
      </div>
    </Loading>
  );
}

/** Study, quiz and shared deck import: a title and one large surface */
export function SessionSkeleton() {
  return (
    <Loading className="max-w-[53rem] gap-4 px-4 py-3 sm:px-6 sm:py-5">
      <div className="flex h-10 items-center justify-between">
        <Skeleton className="w-40 text-xl" />
        <Skeleton className="w-14 text-sm" />
      </div>
      <Skeleton variant="rounded" className="min-h-64 flex-1 rounded-xl" />
      <Skeleton variant="rounded" className="h-14 rounded-xl" />
    </Loading>
  );
}
