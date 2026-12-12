import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = true,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-on-surface/50 flex items-center justify-center p-gutter-md"
    >
      <div className="bg-surface rounded-md border border-border shadow-lg max-w-md w-full p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                danger
                  ? 'bg-danger-container text-on-danger-container'
                  : 'bg-primary-container text-on-primary-container'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2 className="font-title text-title-lg text-on-surface">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="p-1.5 rounded text-text-secondary hover:bg-surface-subtle"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-body-md text-text-secondary">{description}</p>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="px-gutter-md py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`px-gutter-lg py-2 rounded text-label-lg shadow-sm disabled:opacity-50 ${
              danger
                ? 'bg-danger text-on-danger hover:opacity-90'
                : 'bg-primary text-on-primary hover:bg-primary-hover'
            }`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
