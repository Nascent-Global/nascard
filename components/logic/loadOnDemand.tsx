"use client";

import { useEffect, useState, type ComponentType } from "react";

/**
 * A component whose code is loaded when it is first shown, or earlier with `preload`. Unlike
 * `next/dynamic` it appears at once when the code is there: React holds back the content of a
 * Suspense boundary for 300 ms, and these can be inside each other.
 */
export function loadOnDemand<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>,
  Loading: ComponentType
) {
  let Loaded: ComponentType<P> | null = null;
  const preload = async () => {
    Loaded = (await load()).default;
  };

  function OnDemand(props: P) {
    const [, setIsLoaded] = useState(Loaded !== null);
    const [error, setError] = useState<unknown>(null);
    useEffect(() => {
      if (Loaded) return;
      let cancelled = false;
      preload().then(
        () => !cancelled && setIsLoaded(true),
        (err) => !cancelled && setError(err ?? new Error("The page could not be loaded"))
      );
      return () => {
        cancelled = true;
      };
    }, []);

    if (error) throw error;
    return Loaded ? <Loaded {...props} /> : <Loading />;
  }
  return Object.assign(OnDemand, { preload });
}
