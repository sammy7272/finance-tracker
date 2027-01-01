import { type RefObject, useLayoutEffect, useRef, useState } from "react";

/** The width of an element, so charts can draw at real pixels and keep their text sharp. */
export function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current!;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    setWidth(element.clientWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** One rem in pixels. Charts are sized in rem so they grow with the rest of the page. */
export const rem = () => Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
