import { useSyncExternalStore } from "react";

export interface Toast {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const change = (next: Toast[]) => {
  toasts = next;
  for (const tell of listeners) tell();
};

export function toast(message: string, action?: Toast["action"]) {
  change([...toasts.slice(-2), { id: nextId++, message, action }]);
}

export const dismiss = (id: number) => change(toasts.filter((t) => t.id !== id));

export const useToasts = () =>
  useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => toasts,
  );
