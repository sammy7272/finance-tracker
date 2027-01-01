import { useEffect, useRef } from "react";
import { type Toast, dismiss, useToasts } from "../lib/toasts";
import { Icon } from "./Icon";

const STAYS_FOR = 7000;

export function Toasts() {
  const toasts = useToasts();
  const region = useRef<HTMLDivElement>(null);
  const any = toasts.length > 0;

  // In the top layer, so a message is never hidden behind a sheet that is still closing.
  useEffect(() => {
    if (any) region.current?.showPopover();
    else region.current?.hidePopover();
  }, [any]);

  return (
    <div ref={region} popover="manual" className="toasts" role="region" aria-label="Messages">
      {toasts.map((t) => (
        <Message key={t.id} toast={t} />
      ))}
    </div>
  );
}

function Message({ toast }: { toast: Toast }) {
  const timer = useRef(0);
  const wait = () => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => dismiss(toast.id), STAYS_FOR);
  };
  const hold = () => clearTimeout(timer.current);
  useEffect(() => {
    wait();
    return hold;
  }, []);

  return (
    <div className="toast glass glass-solid" onPointerEnter={hold} onPointerLeave={wait} onFocus={hold} onBlur={wait}>
      <p role="status" className="min-w-0 py-2">{toast.message}</p>
      {toast.action && (
        <button
          type="button"
          className="btn btn-quiet min-h-10 px-3 text-blue-deep"
          onClick={() => {
            dismiss(toast.id);
            toast.action!.run();
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button type="button" className="btn btn-quiet btn-icon min-h-10 w-10" aria-label="Close message" onClick={() => dismiss(toast.id)}>
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}
