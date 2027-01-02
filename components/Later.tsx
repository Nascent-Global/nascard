"use client";

import { useDeferredValue, type ReactNode } from "react";

/** Shows its content right after the rest of the page, which then appears sooner. */
export default function Later({ placeholder, children }: { placeholder?: ReactNode; children: ReactNode }) {
  return useDeferredValue(true, false) ? children : placeholder;
}
