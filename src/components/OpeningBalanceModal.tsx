import { useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Landmark, X } from 'lucide-react';
import { paiseToRupeesNumber, parseCurrencyToPaise } from '../../shared/ledgerRules.js';
import type { ActionResult } from '../hooks/useChequeLedger';
import { formatDateIN, formatDateTimeIN, formatINR } from '../utils/cashflow';
import { useDialogFocus } from './useDialogFocus';

interface OpeningBalanceModalProps {
  currentBalance: number;
  balanceConfirmedAt: string | null;
  todayISO: string;
  dueTodayAmount: number;
  dueTodayCount: number;
  overdueAmount: number;
  overdueCount: number;
  onSave: (balance: number) => Promise<ActionResult>;
  onConfirmUnchanged: () => Promise<ActionResult>;
  onDismiss: () => void;
}

export function OpeningBalanceModal({
  currentBalance,
  balanceConfirmedAt,
  todayISO,
  dueTodayAmount,
  dueTodayCount,
  overdueAmount,
  overdueCount,
  onSave,
  onConfirmUnchanged,
  onDismiss,
}: OpeningBalanceModalProps) {
  const [draftBalance, setDraftBalance] = useState(() => String(currentBalance));
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useDialogFocus({
    open: true,
    onClose: onDismiss,
    canClose: !isSubmitting,
    initialFocusRef: inputRef,
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const paise = parseCurrencyToPaise(draftBalance, { allowZero: true });
    if (paise === null) {
      setError('Enter a valid non-negative balance up to ₹99,999,999,999.99.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    const result = await onSave(paiseToRupeesNumber(paise));
    setIsSubmitting(false);
    if (!result.ok) {
      setError(result.error || 'Could not update opening balance.');
    }
  };

  const handleConfirmUnchanged = async () => {
    setError(null);
    setIsSubmitting(true);
    const result = await onConfirmUnchanged();
    setIsSubmitting(false);
    if (!result.ok) {
      setError(result.error || 'Could not confirm opening balance.');
    }
  };

  const totalOutflowDue = dueTodayAmount + overdueAmount;
  const totalChequesDue = dueTodayCount + overdueCount;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-[#111827]/30"
        aria-hidden="true"
        onClick={() => {
          if (!isSubmitting) onDismiss();
        }}
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="opening-balance-title"
        tabIndex={-1}
        className="relative z-10 max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-xl border border-[#CFD8E3] bg-white pb-[env(safe-area-inset-bottom)] shadow-lg outline-none sm:max-w-md sm:rounded-lg"
      >
        <div className="flex items-start justify-between border-b border-[#DCE3EC] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-[#EEF2FA] text-[#264182] ring-1 ring-inset ring-[#C7D2FE]">
              <Landmark className="size-4" />
            </span>
            <div className="min-w-0">
              <h2 id="opening-balance-title" className="text-base font-semibold text-[#111827]">
                Today&apos;s Opening Balance
              </h2>
              <p className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
                As of {formatDateIN(todayISO)}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onDismiss}
            aria-label="Close modal"
            className="relative shrink-0 rounded-md p-2 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] disabled:opacity-50 sm:p-1.5"
          >
            <X className="size-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-4 py-4 sm:px-5">
          <div className="space-y-1.5 rounded-md bg-[#F8FAFC] px-3 py-2.5 text-xs text-[#4B5563] ring-1 ring-inset ring-[#DCE3EC] tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <span>Last recorded balance</span>
              <span className="font-semibold text-[#111827]">
                {formatINR(currentBalance)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Last confirmed</span>
              <span className="font-medium text-[#111827]">
                {formatDateTimeIN(balanceConfirmedAt)}
              </span>
            </div>
            {totalChequesDue > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span>Cheques due today + overdue ({totalChequesDue})</span>
                <span className="font-semibold text-[#111827]">
                  {formatINR(totalOutflowDue)}
                </span>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="daily-opening-balance-input"
              className="block text-sm font-medium text-[#111827]"
            >
              Opening Bank Balance (₹)
            </label>
            <input
              ref={inputRef}
              id="daily-opening-balance-input"
              name="openingBalance"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              required
              value={draftBalance}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                setDraftBalance(e.target.value);
                if (error) setError(null);
              }}
              placeholder="0"
              className="mt-1.5 h-11 w-full rounded-md border border-[#8492A6] bg-white px-3 text-base font-medium text-[#111827] tabular-nums placeholder:text-[#64748B] focus:border-[#264182] focus:outline-none sm:h-10"
            />
            <p className="mt-1.5 text-xs text-[#4B5563]">
              Update or confirm your opening balance for today. Each update records a confirmation timestamp.
            </p>
          </div>

          {error && (
            <div role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleConfirmUnchanged()}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-md border border-[#8492A6] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827] hover:bg-[#EEF2FA] disabled:opacity-50 sm:h-9"
              >
                <CheckCircle2 className="size-4 text-emerald-700" />
                <span>Confirm {formatINR(currentBalance)}</span>
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="h-10 flex-1 rounded-md bg-[#264182] px-4 text-sm font-medium text-white hover:bg-[#1E3469] disabled:opacity-50 sm:h-9"
              >
                {isSubmitting ? 'Saving…' : 'Save New Balance'}
              </button>
            </div>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onDismiss}
              className="h-9 w-full rounded-md text-xs font-medium text-[#4B5563] hover:text-[#111827] disabled:opacity-50"
            >
              Skip for today
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
