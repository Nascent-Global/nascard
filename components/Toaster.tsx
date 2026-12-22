"use client";

import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { cn } from "@/lib/utils";

export default function Toaster() {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed right-4 bottom-4 z-[100] flex max-w-sm flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm shadow-lg backdrop-blur-sm transition-all",
            t.variant === "success" &&
              "border-emerald-500/30 bg-card text-card-foreground",
            t.variant === "error" &&
              "border-destructive/40 bg-card text-destructive",
            t.variant === "info" && "border-border bg-card text-card-foreground"
          )}
        >
          {t.variant === "success" && (
            <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
          )}
          {t.variant === "error" && (
            <AlertCircle className="size-4 shrink-0 text-destructive" />
          )}
          {t.variant === "info" && (
            <Info className="size-4 shrink-0 text-blue-500" />
          )}
          <span className="flex-1">{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="text-muted-foreground hover:text-foreground cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
