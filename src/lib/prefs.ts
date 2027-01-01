import { useSyncExternalStore } from "react";

const KEY = "silt:floating";
const listeners = new Set<() => void>();
const apply = (on: boolean) => document.documentElement.toggleAttribute("data-still", !on);

/** On unless switched off here. The system's reduced motion setting always wins. */
export const isFloating = () => localStorage.getItem(KEY) !== "off";

export function setFloating(on: boolean) {
  localStorage.setItem(KEY, on ? "on" : "off");
  apply(on);
  for (const tell of listeners) tell();
}

export function useFloating(): boolean {
  return useSyncExternalStore((tell) => {
    listeners.add(tell);
    return () => listeners.delete(tell);
  }, isFloating);
}

export const applyPrefs = () => apply(isFloating());
