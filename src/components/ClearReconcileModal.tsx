import { useState, type FormEvent } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import type { ChequeRecord } from '../types/cheque';
import { formatINR } from '../utils/cashflow';
import { useDialogFocus } from './useDialogFocus';

interface ClearReconcileModalProps {
  cheques: ChequeRecord[];
  bankBalance: number;
  todayISO: string;
  onConfirm: (options: {
    clearedDate: string;
    deductFromBalance: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onCancel?: () => void;
  onClose: () => void;
}

export function ClearReconcileModal({
  cheques,
  bankBalance,
  todayISO,
  onConfirm,
  onCancel,
  onClose,
}: ClearReconcileModalProps) {
  const [clearedDate, setClearedDate] = useState(todayISO);
  const [deductFromBalance, setDeductFromBalance] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleDismiss = () => {
    if (onCancel) onCancel();
    else onClose();
  };

  const dialogRef = useDialogFocus({
    open: true,
    onClose: handleDismiss,
    canClose: !isSubmitting,
  });

  const totalAmount = cheques.reduce((sum, c) => sum + c.amount, 0);
  const projectedBalance = Math.max(0, bankBalance - totalAmount);
  const isSingle = cheques.length === 1;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!clearedDate) {
      setError('Select the clearance date.');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    const result = await onConfirm({ clearedDate, deductFromBalance });
    setIsSubmitting(false);
    if (result.ok) {
      onClose();
    } else if (result.error) {
      setError(result.error);
    } else {
      handleDismiss();
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-[#111827]/35"
        aria-hidden="true"
        onClick={() => {
          if (!isSubmitting) handleDismiss();
        }}
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="clear-reconcile-title"
        tabIndex={-1}
        className="relative z-10 max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-xl border border-[#CFD8E3] bg-white pb-[env(safe-area-inset-bottom)] shadow-lg outline-none sm:max-w-md sm:rounded-lg"
      >
        <div className="flex items-start justify-between border-b border-[#DCE3EC] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200">
              <CheckCircle2 className="size-4" />
            </span>
            <div className="min-w-0">
              <h2 id="clear-reconcile-title" className="text-base font-semibold text-[#111827]">
                {isSingle
                  ? `Mark Cheque #${cheques[0].chequeNumber} Cleared`
                  : `Mark ${cheques.length} Cheques Cleared`}
              </h2>
              <p className="mt-0.5 truncate text-xs text-[#4B5563] tabular-nums">
                {isSingle ? `${cheques[0].payeeName} · ` : ''}Total {formatINR(totalAmount)}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleDismiss}
            aria-label="Close modal"
            className="relative shrink-0 rounded-md p-2 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] disabled:opacity-50 sm:p-1.5"
          >
            <X className="size-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-4 py-4 sm:px-5">
          <div>
            <label
              htmlFor="clear-reconcile-date"
              className="block text-sm font-medium text-[#111827]"
            >
              Cleared Date
            </label>
            <input
              id="clear-reconcile-date"
              type="date"
              required
              value={clearedDate}
              onChange={(e) => setClearedDate(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-md border border-[#8492A6] bg-white px-3 text-base text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-[#111827]">
              Bank balance reconciliation
            </legend>
            <p className="text-xs text-[#4B5563] tabular-nums">
              Current saved balance is <span className="font-semibold text-[#111827]">{formatINR(bankBalance)}</span>.
              Has this debit already posted in your saved balance?
            </p>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[#CFD8E3] bg-[#F8FAFC] p-3 transition-colors has-[:checked]:border-[#264182] has-[:checked]:bg-[#EEF2FA]">
              <input
                type="radio"
                name="clearReconcileMode"
                checked={!deductFromBalance}
                onChange={() => setDeductFromBalance(false)}
                className="mt-0.5 size-4 accent-[#264182]"
              />
              <span className="text-xs">
                <span className="block font-semibold text-[#111827]">
                  Already reflected — keep balance as {formatINR(bankBalance)}
                </span>
                <span className="mt-0.5 block text-[#4B5563]">
                  Use this if you already updated today&apos;s balance after this debit cleared.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[#CFD8E3] bg-[#F8FAFC] p-3 transition-colors has-[:checked]:border-[#264182] has-[:checked]:bg-[#EEF2FA]">
              <input
                type="radio"
                name="clearReconcileMode"
                checked={deductFromBalance}
                onChange={() => setDeductFromBalance(true)}
                className="mt-0.5 size-4 accent-[#264182]"
              />
              <span className="text-xs">
                <span className="block font-semibold text-[#111827]">
                  Deduct {formatINR(totalAmount)} from saved balance
                </span>
                <span className="mt-0.5 block text-[#4B5563] tabular-nums">
                  Updates saved bank balance to {formatINR(projectedBalance)} and records confirmation timestamp.
                </span>
              </span>
            </label>
          </fieldset>

          {error && (
            <div role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleDismiss}
              className="h-10 rounded-md border border-[#CFD8E3] bg-white px-3.5 text-sm font-medium text-[#4B5563] hover:bg-[#F8F9FA] sm:h-9"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 rounded-md bg-emerald-700 px-4 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 sm:h-9"
            >
              {isSubmitting ? 'Saving…' : 'Confirm Cleared'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
