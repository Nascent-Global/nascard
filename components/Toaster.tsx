"use client";

import Alert from "@mui/material/Alert";
import { useAppStore } from "@/store/appStore";

const ICON_CLASS = {
  success: "[&_.MuiAlert-icon]:text-good",
  error: "[&_.MuiAlert-icon]:text-again",
  info: "[&_.MuiAlert-icon]:text-easy",
};

export default function Toaster() {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  // The live region stays mounted so screen readers announce the first message too
  return (
    <div
      className="pointer-events-none fixed inset-x-4 bottom-24 z-[1500] flex flex-col items-center gap-2 sm:bottom-6"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <Alert
          key={t.id}
          role="presentation"
          severity={t.variant}
          onClose={() => dismissToast(t.id)}
          elevation={4}
          className={`pointer-events-auto w-full max-w-md bg-accent text-foreground ${ICON_CLASS[t.variant]}`}
        >
          {t.message}
        </Alert>
      ))}
    </div>
  );
}
