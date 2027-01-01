/** Tells the glass under the pointer where the pointer is. One listener, one write per frame, and only to that panel. */
export function startEdgeLight() {
  if (!matchMedia("(hover: hover)").matches) return;
  let frame = 0;
  let last: PointerEvent;
  document.addEventListener(
    "pointermove",
    (event) => {
      last = event;
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        const panel = (last.target as Element | null)?.closest?.<HTMLElement>(".glass");
        if (!panel) return;
        const box = panel.getBoundingClientRect();
        panel.style.setProperty("--x", `${Math.round(last.clientX - box.left)}px`);
        panel.style.setProperty("--y", `${Math.round(last.clientY - box.top)}px`);
      });
    },
    { passive: true },
  );
}
