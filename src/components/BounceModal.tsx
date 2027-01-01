import { useState, type FormEvent } from 'react';
import { X, XCircle } from 'lucide-react';
import { MAX_BOUNCE_REASON_LENGTH, isValidIsoDate } from '../../shared/ledgerRules.js';
import type { ActionResult } from '../hooks/useChequeLedger';
import type { ChequeRecord } from '../types/cheque';
import { formatDateIN, formatINR } from '../utils/cashflow';
import { useDialogFocus } from './useDialogFocus';

interface BounceModalProps {
  cheque: ChequeRecord;
  todayISO: string;
  onConfirm: (
    cheque: ChequeRecord,
    bounceReason: string,
    bounceDate: string
  ) => Promise<ActionResult>;
  onClose: () => void;
}

const COMMON_BOUNCE_REASONS = [
  'Insufficient Funds',
  'Signature Mismatch',
  'Exceeds Arrangement',
  'Stop Payment',
  'Refer to Drawer',
];

export function BounceModal({ cheque, todayISO, onConfirm, onClose }: BounceModalProps) {
  const [bounceDate, setBounceDate] = useState(cheque.bounceDate || todayISO);
  const [bounceReason, setBounceReason] = useState(cheque.bounceReason || 'Insufficient Funds');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const dialogRef = useDialogFocus({
    open: true,
    onClose,
    canClose: !isSubmitting,
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!bounceReason.trim()) {
      setError('Enter the bank return / bounce reason.');
      return;
    }
    if (!isValidIsoDate(bounceDate)) {
      setError('Select a valid calendar bounce date.');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    const result = await onConfirm(cheque, bounceReason.trim(), bounceDate.trim());
    setIsSubmitting(false);
    if (!result.ok) {
      setError(result.error || 'Could not mark cheque bounced.');
      return;
    }
    onClose();
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-[#111827]/30"
        aria-hidden="true"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="bounce-modal-title"
        tabIndex={-1}
        className="relative z-10 max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-xl border border-[#CFD8E3] bg-white pb-[env(safe-area-inset-bottom)] shadow-lg outline-none sm:max-w-md sm:rounded-lg"
      >
        <div className="flex items-start justify-between border-b border-[#DCE3EC] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-start gap-2.5">
            <XCircle className="mt-0.5 size-5 shrink-0 text-rose-700" />
            <div className="min-w-0">
              <h2 id="bounce-modal-title" className="text-base font-semibold text-[#111827]">
                Mark Cheque Bounced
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
          <div className="rounded-md bg-[#F8F9FA] px-3 py-2 text-xs text-[#4B5563] ring-1 ring-inset ring-[#DCE3EC] tabular-nums">
            Cheque date: <span className="font-medium text-[#111827]">{formatDateIN(cheque.chequeDate)}</span>
          </div>

          <div>
            <label htmlFor="bounce-date-input" className="block text-sm font-medium text-[#111827]">
              Bounce Date
            </label>
            <input
              id="bounce-date-input"
              name="bounceDate"
              type="date"
              required
              value={bounceDate}
              onChange={(e) => setBounceDate(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-md border border-[#8492A6] bg-white px-3 text-base text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="bounce-reason-input"
              className="block text-sm font-medium text-[#111827]"
            >
              Bounce Reason (Bank Return Memo)
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {COMMON_BOUNCE_REASONS.map((preset) => {
                const selected = bounceReason === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setBounceReason(preset)}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors sm:px-2.5 sm:py-1 sm:text-xs ${
                      selected
                        ? 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-300'
                        : 'bg-[#F8F9FA] text-[#4B5563] ring-1 ring-inset ring-[#CFD8E3] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <input
              id="bounce-reason-input"
              name="bounceReason"
              type="text"
              required
              maxLength={MAX_BOUNCE_REASON_LENGTH}
              value={bounceReason}
              onChange={(e) => setBounceReason(e.target.value)}
              placeholder="Enter reason from return memo"
              className="mt-2 h-11 w-full rounded-md border border-[#8492A6] bg-white px-3 text-base text-[#111827] placeholder:text-[#64748B] focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] pt-4">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="h-11 flex-1 rounded-md border border-[#8492A6] bg-white px-3 text-sm font-medium text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] sm:h-9 sm:flex-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 flex-1 rounded-md bg-rose-700 px-3.5 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-50 sm:h-9 sm:flex-none"
            >
              {isSubmitting ? 'Saving…' : 'Confirm Bounced'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
