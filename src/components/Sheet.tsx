import { type ReactNode, useEffect, useRef } from "react";
import { Icon } from "./Icon";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  width?: string;
  children: ReactNode;
}

/** A native dialog, so focus, Escape and the page behind it are all handled by the browser. */
export function Sheet({ open, onClose, title, width, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current!;
    if (open && !element.open) {
      element.showModal();
      // React's autoFocus runs before the dialog is open, too early for the browser to honour it.
      element.querySelector<HTMLElement>("[data-first]")?.focus();
    }
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      className="sheet glass-solid"
      style={{ "--width": width }}
      aria-label={title}
      onClose={onClose}
      onPointerDown={(event) => {
        // A press on the backdrop reaches the dialog itself. Its content is always in a child.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className="p-6 sm:p-8">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-h2">{title}</h2>
          <button type="button" className="btn btn-quiet btn-icon -me-3 -mt-1" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
