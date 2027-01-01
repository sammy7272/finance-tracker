import { useSyncExternalStore } from "react";

let signedOut = false;
const listeners = new Set<() => void>();

/** Set as soon as the server asks for a password, so the sign-in page takes over from whatever was open. */
export function setSignedOut(next: boolean) {
  if (next === signedOut) return;
  signedOut = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useSignedOut = () => useSyncExternalStore(subscribe, () => signedOut);
