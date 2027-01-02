import { useSyncExternalStore } from "react";

const never = () => () => {};

/** False in the exported HTML and while React takes it over, when the device is still unknown. */
export function useIsHydrated(): boolean {
  return useSyncExternalStore(never, () => true, () => false);
}
