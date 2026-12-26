import { useEffect, useState } from "react";

/**
 * Delays updating a value until `delayMs` has passed without further changes.
 * Useful for search inputs so filtering and URL updates stay smooth while typing.
 */
export function useDebouncedValue<T>(
  value: T,
  delayMs = 250,
  options?: { immediateEmpty?: boolean },
): { debounced: T; pending: boolean } {
  const immediateEmpty = options?.immediateEmpty ?? false;
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    if (immediateEmpty && typeof value === "string" && value.trim() === "") {
      setDebounced(value);
      return;
    }
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs, immediateEmpty]);

  return { debounced, pending: debounced !== value };
}
