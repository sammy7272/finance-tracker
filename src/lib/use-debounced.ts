import { useCallback, useEffect, useRef } from "react";

/** Calls `run` once the calls stop coming for `wait` milliseconds. */
export function useDebounced<T>(run: (value: T) => void, wait: number): (value: T) => void {
  const timer = useRef(0);
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  return useCallback(
    (value: T) => {
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => latest.current(value), wait);
    },
    [wait],
  );
}
