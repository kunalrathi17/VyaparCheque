import { useEffect, useState, type FormEvent } from 'react';
import { Landmark, X } from 'lucide-react';
import type { ActionResult } from '../hooks/useChequeLedger';
import { formatDateIN, formatINR } from '../utils/cashflow';

interface OpeningBalanceModalProps {
  currentBalance: number;
  todayISO: string;
  dueTodayAmount: number;
  dueTodayCount: number;
  overdueAmount: number;
  overdueCount: number;
  onSave: (balance: number) => Promise<ActionResult>;
  onDismiss: () => void;
}

export function OpeningBalanceModal({
  currentBalance,
  todayISO,
  dueTodayAmount,
  dueTodayCount,
  overdueAmount,
  overdueCount,
  onSave,
  onDismiss,
}: OpeningBalanceModalProps) {
  const [draftBalance, setDraftBalance] = useState(() => String(currentBalance));
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, onDismiss]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draftBalance.replace(/,/g, '').trim();
    const numeric = Number(cleaned);

    if (cleaned === '' || !Number.isFinite(numeric) || numeric < 0) {
      setError('Enter a valid non-negative balance (₹0 or above).');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    const result = await onSave(numeric);
    setIsSubmitting(false);
    if (!result.ok) {
      setError(result.error || 'Could not update opening balance.');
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
        role="dialog"
        aria-modal="true"
        aria-labelledby="opening-balance-title"
        className="relative z-10 max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-xl border border-[#E5E7EB] bg-white pb-[env(safe-area-inset-bottom)] shadow-lg sm:max-w-md sm:rounded-lg"
      >
        <div className="flex items-start justify-between border-b border-[#E5E7EB] px-4 py-4 sm:px-5">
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
            <span
              className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
              aria-hidden="true"
            />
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
            {totalChequesDue > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span>
                  Cheques due today + overdue ({totalChequesDue})
                </span>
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
              id="daily-opening-balance-input"
              name="openingBalance"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              required
              autoFocus
              value={draftBalance}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                setDraftBalance(e.target.value);
                if (error) setError(null);
              }}
              placeholder="0"
              className="mt-1.5 h-11 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-base font-medium text-[#111827] tabular-nums placeholder:text-[#6B7280] focus:border-[#264182] focus:outline-none sm:h-10"
            />
            <p className="mt-1.5 text-xs text-[#4B5563]">
              Update your available bank balance for today. You can edit it anytime from Bank Balance Coverage.
            </p>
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
              onClick={onDismiss}
              className="h-11 flex-1 rounded-md border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] disabled:opacity-50 sm:h-9 sm:flex-none"
            >
              Keep Current
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 flex-1 rounded-md bg-[#264182] px-4 text-sm font-medium text-white hover:bg-[#1E3469] disabled:opacity-50 sm:h-9 sm:flex-none"
            >
              {isSubmitting ? 'Saving…' : 'Save Opening Balance'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
