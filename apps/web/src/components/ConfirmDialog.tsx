import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  pendingLabel?: string;
  variant?: 'danger' | 'default';
  pending?: boolean;
  /** Shown inside the dialog, which stays open so the user can retry. */
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, ...props }: ConfirmDialogProps) {
  return open ? <Dialog {...props} /> : null;
}

function Dialog({
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  pendingLabel = 'Working…',
  variant = 'default',
  pending = false,
  error,
  onConfirm,
  onCancel,
}: Omit<ConfirmDialogProps, 'open'>) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const isDanger = variant === 'danger';

  // Native modal: traps focus and makes the page behind inert.
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-message`}
      onCancel={(e) => { e.preventDefault(); if (!pending) onCancel(); }}
      onClick={(e) => { if (e.target === e.currentTarget && !pending) onCancel(); }}
      className="fixed inset-0 !m-auto h-fit max-h-[calc(100dvh-2rem)] overflow-y-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border-etched bg-surface-container p-0 text-on-surface shadow-2xl backdrop:bg-black/60 animate-fade-in"
    >
      <div className="p-6">
        <div className="mb-3 flex items-center gap-3">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${isDanger ? 'bg-critical/10' : 'bg-primary/10'}`}>
            <Icon
              name={isDanger ? 'warning' : 'help'}
              className={isDanger ? 'text-critical' : 'text-primary'}
              size={22}
            />
          </div>
          <h2 id={`${id}-title`} className="font-headline text-headline-md text-on-surface">{title}</h2>
        </div>
        <div id={`${id}-message`} className="text-sm leading-relaxed text-on-surface-variant">{message}</div>
        {error && <p role="alert" className="mt-4 text-sm text-critical">{error}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            disabled={pending}
            className="min-h-11 rounded-lg px-4 text-sm text-on-surface-variant hover:bg-surface-container-high transition-colors disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className={`min-h-11 rounded-lg px-4 text-sm font-medium transition-colors disabled:opacity-50 ${
              isDanger
                ? 'bg-critical/10 text-critical hover:bg-critical/20'
                : 'bg-primary text-on-primary hover:shadow-glow'
            }`}
          >
            {pending ? pendingLabel : error ? 'Try again' : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
