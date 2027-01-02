import { useEffect, useState } from "react";
import { useActiveProfile } from "./useActiveProfile";
import { useProfileRows } from "./useProfileRows";

/** Long enough to draw the cards that were just read, and to react to a first tap */
const SETTLE_MS = 1000;

/** True once the app has started and shows its cards. Work that can wait starts then. */
export function useIsSettled(): boolean {
  const isLoaded = useProfileRows(useActiveProfile()?.id) !== undefined;
  const [isSettled, setIsSettled] = useState(false);
  useEffect(() => {
    if (!isLoaded) return;
    const timer = setTimeout(() => setIsSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [isLoaded]);
  return isSettled;
}
