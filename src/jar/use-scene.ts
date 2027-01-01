import { type RefObject, useEffect, useState } from "react";

/**
 * Puts a WebGL scene on an element once it is ready to draw, and makes it again if the graphics card drops it
 * (after sleep, or a driver update). `flat` means this browser can't draw it, so show something simpler.
 */
export function useScene<T extends { dispose: () => void }>(host: RefObject<HTMLElement | null>, create: (host: HTMLElement, onLost: () => void) => Promise<T | null>) {
  const [scene, setScene] = useState<T | null>(null);
  const [flat, setFlat] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let wanted = true;
    let made: T | null = null;
    void create(host.current!, () => wanted && setAttempt((n) => n + 1)).then((result) => {
      if (!wanted) return result?.dispose();
      made = result;
      setScene(result);
      setFlat(!result);
    });
    return () => {
      wanted = false;
      made?.dispose();
      setScene(null);
    };
  }, [host, create, attempt]);

  return { scene, flat };
}
