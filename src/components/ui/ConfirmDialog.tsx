import { useEffect, useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** Red confirm button for deleting things. */
  danger?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, children, confirmLabel, cancelLabel = 'Cancel', danger, confirmDisabled, onConfirm, onCancel }: Props) {
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] grid place-items-center px-6">
      <div className="sheet-backdrop absolute inset-0 bg-black/60" onClick={onCancel} />
      <div role="alertdialog" aria-modal="true" aria-labelledby={id} className="sheet-panel relative w-full max-w-[380px] rounded-2xl bg-surface p-5">
        <h2 id={id} className="font-display text-2xl font-bold">{title}</h2>
        {children && <div className="mt-2 text-[15px] text-muted">{children}</div>}
        <div className="mt-5 flex gap-3">
          <button onClick={onCancel} className="h-12 flex-1 rounded-xl border border-line font-semibold">{cancelLabel}</button>
          <button onClick={onConfirm} disabled={confirmDisabled} className={`h-12 flex-1 rounded-xl font-semibold disabled:opacity-40 ${danger ? 'bg-danger text-white' : 'bg-btn text-on-btn'}`}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
