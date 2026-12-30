"use client";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";

export function useSearchDraft(
  value: React.InputHTMLAttributes<HTMLInputElement>["value"],
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void,
  debounceMs?: number,
  onDebouncedChange?: (value: string) => void,
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void,
) {
  const delay = debounceMs ?? (onDebouncedChange ? 300 : 0);
  const [draftValue, setDraftValue] = useState(String(value ?? ""));
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const input = useRef<HTMLInputElement | null>(null);
  const queued = useRef<ChangeEvent<HTMLInputElement> | undefined>(undefined);
  const cancel = () => {
    clearTimeout(pending.current);
    pending.current = undefined;
    queued.current = undefined;
  };

  useEffect(() => {
    cancel();
    setDraftValue(String(value ?? ""));
    return cancel;
  }, [value]);

  function commit(event: ChangeEvent<HTMLInputElement>) {
    cancel();
    onChange?.(event);
    onDebouncedChange?.(event.target.value);
  }

  function change(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.value;
    input.current = event.target;
    setDraftValue(next);
    if (!next || delay <= 0) return commit(event);
    cancel();
    // React clears currentTarget when the synchronous handler returns.
    const snapshot = { ...event, currentTarget: event.target };
    queued.current = snapshot;
    pending.current = setTimeout(() => commit(snapshot), delay);
  }

  function clear() {
    cancel();
    setDraftValue("");
    if (input.current) input.current.value = "";
    onDebouncedChange?.("");
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && queued.current && !event.nativeEvent.isComposing) {
      commit(queued.current);
    }
    onKeyDown?.(event);
  }

  return { draftValue: delay > 0 && value !== undefined ? draftValue : value, change, clear, keyDown };
}
