import { useState } from 'react';
import { Calendar, Check, Landmark, Pencil, X } from 'lucide-react';
import type { ActionResult } from '../hooks/useChequeLedger';
import type { BankCoverageSummary } from '../types/cheque';
import {
  formatDateIN,
  formatINR,
  formatShortDateIN,
  formatSignedVarianceINR,
} from '../utils/cashflow';

interface BankCoverageCardProps {
  coverage: BankCoverageSummary;
  todayISO: string;
  selectedDate: string;
  onSelectDate: (dateISO: string) => void;
  onUpdateBalance: (balance: number) => Promise<ActionResult>;
}

function VariancePill({ variance }: { variance: number }) {
  const isSurplus = variance >= 0;
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium tabular-nums whitespace-nowrap ${
        isSurplus
          ? 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200'
          : 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-200'
      }`}
    >
      {isSurplus
        ? `Surplus ${formatSignedVarianceINR(variance)}`
        : `Shortfall ${formatSignedVarianceINR(variance)}`}
    </span>
  );
}

export function BankCoverageCard({
  coverage,
  todayISO,
  selectedDate,
  onSelectDate,
  onUpdateBalance,
}: BankCoverageCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftValue, setDraftValue] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const startEdit = () => {
    setIsEditing(true);
    setDraftValue(String(coverage.currentBalance));
    setEditError(null);
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setDraftValue('');
    setEditError(null);
  };

  const commitEdit = async () => {
    const cleaned = draftValue.replace(/,/g, '').trim();
    const numeric = Number(cleaned);
    if (cleaned === '' || !Number.isFinite(numeric) || numeric < 0) {
      setEditError('Enter a valid non-negative balance (₹0 or above).');
      return;
    }
    setIsSaving(true);
    const result = await onUpdateBalance(numeric);
    setIsSaving(false);
    if (result.ok) {
      setIsEditing(false);
      setEditError(null);
    } else {
      setEditError(result.error || 'Could not update bank balance.');
    }
  };

  const isToday = selectedDate === todayISO;
  const isPastDate = selectedDate < todayISO;
  const dayHeadingLabel = isToday ? 'Today' : formatShortDateIN(selectedDate);

  return (
    <section
      aria-labelledby="bank-coverage-heading"
      className="overflow-hidden rounded-lg border border-[#CFD8E3] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]"
    >
      <div className="flex flex-col gap-2.5 border-b border-[#DCE3EC] bg-[#F5F7FC] px-3.5 py-3 sm:px-5 sm:py-3.5 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-[#EEF2FA] text-[#264182] ring-1 ring-inset ring-[#C7D2FE]">
            <Landmark className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 id="bank-coverage-heading" className="text-base font-semibold text-[#111827]">
              Bank Balance Coverage
            </h2>
            <p className="mt-0.5 hidden text-sm text-[#4B5563] sm:block">
              Coverage for cheques scheduled on the selected day plus overdue cheques.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 md:justify-end">
          <div className="flex min-w-0 items-center gap-1.5">
            <label htmlFor="coverage-date-input" className="text-xs font-medium text-[#4B5563]">
              Day
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#4B5563]" />
              <input
                id="coverage-date-input"
                name="coverageDate"
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) onSelectDate(e.target.value);
                }}
                className="h-9 rounded-md border border-[#E5E7EB] bg-white pr-2 pl-8 text-base font-medium text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none sm:h-8 sm:pr-2.5 sm:text-xs"
              />
            </div>
            {!isToday && (
              <button
                type="button"
                onClick={() => onSelectDate(todayISO)}
                className="h-9 rounded-md border border-[#E5E7EB] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#264182] hover:bg-[#EEF2FA] sm:h-8 sm:px-2"
              >
                Today
              </button>
            )}
          </div>
          <VariancePill variance={coverage.balanceAfterCheques} />
        </div>
      </div>

      {editError && (
        <div
          role="alert"
          className="border-b border-rose-200 bg-rose-50 px-3.5 py-2 text-sm text-rose-800 sm:px-5"
        >
          {editError}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3">
        {/* Editable Current Balance */}
        <div className="col-span-2 min-w-0 border-b border-[#DCE3EC] px-3.5 py-3 sm:px-5 sm:py-4 md:col-span-1 md:border-r md:border-b-0">
          <div className="flex flex-wrap items-center justify-between gap-2 md:block">
            <div>
              <div className="text-xs font-medium text-[#4B5563]">Current Bank Balance</div>
              <div className="mt-1 sm:mt-1.5">
                {isEditing ? (
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="primary-bank-balance" className="sr-only">
                      Current bank balance
                    </label>
                    <input
                      id="primary-bank-balance"
                      name="bankBalance"
                      type="number"
                      min="0"
                      step="1"
                      autoFocus
                      value={draftValue}
                      onChange={(e) => setDraftValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void commitEdit();
                        } else if (e.key === 'Escape') {
                          cancelEdit();
                        }
                      }}
                      className="h-9 min-w-0 flex-1 max-w-44 rounded-md border border-[#264182] bg-white px-2.5 py-1 text-base font-medium text-[#111827] tabular-nums focus:outline-none sm:h-8 sm:text-sm"
                    />
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void commitEdit()}
                      aria-label="Save bank balance"
                      className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-[#264182] text-white hover:bg-[#1E3469] disabled:opacity-50 sm:size-8"
                    >
                      <span
                        className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
                        aria-hidden="true"
                      />
                      <Check className="size-4 sm:size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      aria-label="Cancel balance edit"
                      className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F8F9FA] sm:size-8"
                    >
                      <span
                        className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
                        aria-hidden="true"
                      />
                      <X className="size-4 sm:size-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={startEdit}
                    className="group inline-flex items-center gap-1.5 rounded-md py-0.5 pr-2 text-left text-lg font-semibold text-[#111827] tabular-nums hover:bg-[#EEF2FA] hover:px-2 hover:text-[#264182] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] sm:text-xl"
                    title="Click to edit bank balance"
                  >
                    <span>{formatINR(coverage.currentBalance)}</span>
                    <Pencil className="size-3.5 text-[#4B5563] opacity-70 group-hover:text-[#264182] group-hover:opacity-100" />
                  </button>
                )}
              </div>
            </div>
            {coverage.overdueCount > 0 ? (
              <div className="text-xs font-medium text-rose-700 tabular-nums md:mt-1 md:font-normal">
                {formatINR(coverage.overdueAmount)} overdue ({coverage.overdueCount})
              </div>
            ) : (
              <div className="text-xs text-[#4B5563] md:mt-1">No overdue pending cheques</div>
            )}
          </div>
        </div>

        {/* Scheduled for Selected Day + Overdue */}
        <div className="min-w-0 border-r border-[#DCE3EC] px-3.5 py-3 sm:px-5 sm:py-4">
          <div className="truncate text-xs font-medium text-[#4B5563]">
            Given ({dayHeadingLabel} + Overdue)
          </div>
          <div className="mt-1 text-lg font-semibold text-[#111827] tabular-nums sm:mt-1.5 sm:text-xl">
            {formatINR(coverage.chequesGivenAmount)}
          </div>
          <div className="mt-1 text-xs text-[#4B5563] tabular-nums">
            {isPastDate
              ? `${coverage.overdueCount} overdue`
              : coverage.overdueCount > 0
                ? `${formatINR(coverage.scheduledForDayAmount)} + ${formatINR(coverage.overdueAmount)} overdue`
                : `${coverage.scheduledForDayCount} ${coverage.scheduledForDayCount === 1 ? 'cheque' : 'cheques'} on ${formatDateIN(selectedDate)}`}
          </div>
        </div>

        {/* Balance After Cheques for Selected Day */}
        <div className="min-w-0 px-3.5 py-3 sm:px-5 sm:py-4">
          <div className="truncate text-xs font-medium text-[#4B5563]">
            Balance After ({dayHeadingLabel})
          </div>
          <div className="mt-1 flex flex-wrap items-baseline justify-between gap-1.5 sm:mt-1.5 sm:gap-2">
            <span
              className={`text-lg font-semibold tabular-nums sm:text-xl ${
                coverage.balanceAfterCheques >= 0 ? 'text-emerald-800' : 'text-rose-800'
              }`}
            >
              {formatINR(coverage.balanceAfterCheques)}
            </span>
            <span className="hidden sm:inline-flex">
              <VariancePill variance={coverage.balanceAfterCheques} />
            </span>
          </div>
          <div className="mt-1 text-xs text-[#4B5563]">
            {coverage.balanceAfterCheques >= 0
              ? `Covers ${isToday ? 'today' : dayHeadingLabel} & overdue`
              : `Shortfall for ${isToday ? 'today' : dayHeadingLabel}`}
          </div>
        </div>
      </div>
    </section>
  );
}
