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
      <div className="flex items-center justify-between gap-4">
        <Skeleton variant="rounded" className="h-9 w-32" />
        <Skeleton variant="rounded" className="h-10 w-32 rounded-full" />
      </div>
      <Paper variant="outlined" className="overflow-hidden rounded-2xl">
        {times(4, (i) => (
          <div
            key={i}
            className="flex min-h-20 items-center justify-between gap-4 border-b border-border px-5 last:border-b-0"
          >
            <div className="flex-1">
              <Skeleton className="w-2/5 text-base" />
              <Skeleton className="w-1/4 text-sm" />
            </div>
            <Skeleton variant="rounded" className="h-9 w-20 rounded-full" />
          </div>
        ))}
      </Paper>
    </Loading>
  );
}

export function CardsSkeleton() {
  return (
    <Loading className="max-w-6xl gap-5 px-4 py-6 sm:px-6 sm:py-8">
      <Skeleton variant="rounded" className="h-9 w-32" />
      <div className="flex gap-3">
        <Skeleton variant="rounded" className="h-10 flex-1" />
        <Skeleton variant="rounded" className="hidden h-10 w-48 sm:block" />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <Paper variant="outlined" className="overflow-hidden">
          {times(7, (i) => (
            <div
              key={i}
              className="flex h-16 items-center gap-6 border-b border-border px-4 last:border-b-0"
            >
              <div className="flex-1">
                <Skeleton className="w-3/5 text-sm" />
                <Skeleton className="w-1/4 text-xs" />
              </div>
              <Skeleton className="w-14 text-sm" />
            </div>
          ))}
        </Paper>
        <Skeleton variant="rounded" className="hidden h-80 rounded-xl lg:block" />
      </div>
    </Loading>
  );
}

export function StatsSkeleton() {
  return (
    <Loading className="max-w-5xl gap-6 px-4 py-6 sm:px-6 sm:py-8">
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
    <Loading className="max-w-3xl gap-4 px-4 py-3 sm:px-6 sm:py-5">
      <div className="flex h-10 items-center justify-between">
        <Skeleton className="w-40 text-xl" />
        <Skeleton className="w-14 text-sm" />
      </div>
      <Skeleton variant="rounded" className="min-h-64 flex-1 rounded-2xl" />
      <Skeleton variant="rounded" className="h-14 rounded-2xl" />
    </Loading>
  );
}
