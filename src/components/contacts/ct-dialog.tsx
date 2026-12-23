"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { usePanel } from "@/components/mobile/use-panel";

// Modal for the Contacts flows that need more than "Annuleren / Bevestigen":
// a title, a scrollable body and a footer with the flow's own buttons.
export function CtDialog({
  open,
  title,
  description,
  onClose,
  footer,
  wide = false,
  children,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  usePanel(open, onClose);
  useEffect(() => {
    const el = ref.current;
    if (open && el && !el.open) el.showModal();
    else if (!open && el?.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={"ct-dialog" + (wide ? " is-wide" : "")}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={(e) => {
        // Android may close it without asking (Back twice).
        if (open && !e.currentTarget.open) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open && (
        <div className="ct-dialog-inner">
          <header className="ct-dialog-head">
            <div>
              <h2 id={id}>{title}</h2>
              {description && <p>{description}</p>}
            </div>
            <button type="button" className="ct-dialog-close" aria-label="Sluiten" onClick={onClose}>
              <X size={16} />
            </button>
          </header>
          <div className="ct-dialog-body">{children}</div>
          {footer && <footer className="ct-dialog-foot">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
