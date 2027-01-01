import { useState, type FormEvent } from 'react';
import { Archive, X } from 'lucide-react';
import { MAX_VOID_REASON_LENGTH } from '../../shared/ledgerRules.js';
import type { ActionResult } from '../hooks/useChequeLedger';
import type { ChequeRecord } from '../types/cheque';
import { formatINR } from '../utils/cashflow';
import { useDialogFocus } from './useDialogFocus';

interface ConfirmArchiveModalProps {
  cheque: ChequeRecord;
  onConfirm: (cheque: ChequeRecord, reason: string) => Promise<ActionResult>;
  onClose: () => void;
}

const VOID_PRESETS = [
  'Entered in error',
  'Duplicate entry',
  'Replaced with new cheque',
  'Voided by mutual agreement',
];

export function ConfirmArchiveModal({
  cheque,
  onConfirm,
  onClose,
}: ConfirmArchiveModalProps) {
  const [reason, setReason] = useState('Entered in error');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const dialogRef = useDialogFocus({
    open: true,
    onClose,
    canClose: !isSubmitting,
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setError('Enter a brief reason for archiving/voiding this cheque.');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    const result = await onConfirm(cheque, trimmed);
    setIsSubmitting(false);
    if (result.ok) {
      onClose();
    } else {
      setError(result.error || 'Could not archive cheque.');
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-[#111827]/35"
        aria-hidden="true"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="archive-cheque-title"
        tabIndex={-1}
        className="relative z-10 max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-xl border border-[#CFD8E3] bg-white pb-[env(safe-area-inset-bottom)] shadow-lg outline-none sm:max-w-md sm:rounded-lg"
      >
        <div className="flex items-start justify-between border-b border-[#DCE3EC] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200">
              <Archive className="size-4" />
            </span>
            <div className="min-w-0">
              <h2 id="archive-cheque-title" className="text-base font-semibold text-[#111827]">
                Archive / Void Cheque
              </h2>
              <p className="mt-0.5 truncate text-xs text-[#4B5563] tabular-nums">
                #{cheque.chequeNumber} · {cheque.payeeName} · {formatINR(cheque.amount)}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close modal"
            className="relative shrink-0 rounded-md p-2 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] disabled:opacity-50 sm:p-1.5"
          >
            <X className="size-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-4 py-4 sm:px-5">
          <p className="rounded-md bg-[#F8FAFC] px-3 py-2 text-xs text-[#4B5563] ring-1 ring-inset ring-[#DCE3EC]">
            Archiving removes this cheque from active cashflow totals and statements while preserving its audit trail.
          </p>

          <div>
            <label htmlFor="archive-reason-input" className="block text-sm font-medium text-[#111827]">
              Void / Archive Reason
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {VOID_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={reason === preset}
                  onClick={() => setReason(preset)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    reason === preset
                      ? 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-300'
                      : 'bg-[#F8F9FA] text-[#4B5563] ring-1 ring-inset ring-[#CFD8E3] hover:bg-[#F3F4F6]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              id="archive-reason-input"
              type="text"
              required
              maxLength={MAX_VOID_REASON_LENGTH}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter reason for archiving"
              className="mt-2 h-11 w-full rounded-md border border-[#8492A6] bg-white px-3 text-base text-[#111827] sm:h-9 sm:text-sm"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="h-10 rounded-md border border-[#CFD8E3] bg-white px-3.5 text-sm font-medium text-[#4B5563] hover:bg-[#F8F9FA] sm:h-9"
            >
              Keep Cheque
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 rounded-md bg-rose-700 px-4 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-50 sm:h-9"
            >
              {isSubmitting ? 'Archiving…' : 'Archive Cheque'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
