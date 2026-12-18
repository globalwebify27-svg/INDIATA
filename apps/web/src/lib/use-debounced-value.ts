"use client";

import { useEffect, useState } from "react";

/**
 * Delays updating a rapidly-changing value (e.g. search text) until the user
 * pauses typing for `delayMs` (default 350ms), preventing overlapping API bursts.
 */
export function useDebouncedValue<T>(value: T, delayMs = 350): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value);
    }, delayMs);

    return () => {
      clearTimeout(timer);
    };
  }, [value, delayMs]);

  return debounced;
}
