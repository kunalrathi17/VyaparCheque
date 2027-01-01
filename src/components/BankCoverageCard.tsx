import { useState } from 'react';
import { Check, CheckCircle2, Landmark, Pencil, X } from 'lucide-react';
import { paiseToRupeesNumber, parseCurrencyToPaise } from '../../shared/ledgerRules.js';
import type { ActionResult } from '../hooks/useChequeLedger';
import type {
  BankCoverageSummary,
  CoverageMode,
} from '../types/cheque';
import {
  formatDateIN,
  formatDateTimeIN,
  formatINR,
  formatPaiseINR,
  formatShortDateIN,
} from '../utils/cashflow';

interface BankCoverageCardProps {
  coverage: BankCoverageSummary;
  coverageMode: CoverageMode;
  onChangeCoverageMode: (mode: CoverageMode) => void;
  balanceConfirmedAt: string | null;
  todayISO: string;
  selectedDate: string;
  isComplete: boolean;
  onSelectDate: (dateISO: string) => void;
  onUpdateBalance: (balance: number) => Promise<ActionResult>;
  onConfirmBalance: () => Promise<ActionResult>;
}

export function BankCoverageCard({
  coverage,
  coverageMode,
  onChangeCoverageMode,
  balanceConfirmedAt,
  todayISO,
  selectedDate,
  isComplete,
  onSelectDate,
  onUpdateBalance,
  onConfirmBalance,
}: BankCoverageCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftValue, setDraftValue] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);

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
    const paise = parseCurrencyToPaise(draftValue, { allowZero: true });
    if (paise === null) {
      setEditError('Enter a valid balance between ₹0 and ₹99,999,999,999.99.');
      return;
    }
    setIsSaving(true);
    const result = await onUpdateBalance(paiseToRupeesNumber(paise));
    setIsSaving(false);
    if (result.ok) {
      setIsEditing(false);
      setEditError(null);
    } else {
      setEditError(result.error || 'Could not update bank balance.');
    }
  };

  const handleConfirmUnchanged = async () => {
    setEditError(null);
    setIsConfirming(true);
    const result = await onConfirmBalance();
    setIsConfirming(false);
    if (!result.ok && result.error) {
      setEditError(result.error);
    }
  };

  const isToday = selectedDate === todayISO;
  const isPastDate = selectedDate < todayISO;
  const isFutureDate = selectedDate > todayISO;
  const dayHeadingLabel = isToday ? 'Today' : formatShortDateIN(selectedDate);

  const isThroughMode = coverageMode === 'throughDate';
  const activeObligationsPaise = isThroughMode
    ? coverage.throughDatePaise
    : coverage.chequesGivenPaise;
  const activeAfterBalancePaise = isThroughMode
    ? coverage.throughDateAfterBalancePaise
    : coverage.balanceAfterChequesPaise;
  const activeVarianceStatus = isThroughMode
    ? coverage.throughDateVarianceStatus
    : coverage.varianceStatus;

  const afterBalanceTextClass =
    activeVarianceStatus === 'exact'
      ? 'text-[#111827]'
      : activeVarianceStatus === 'surplus'
        ? 'text-emerald-800'
        : 'text-rose-800';

  return (
    <section
      aria-labelledby="bank-coverage-heading"
      className="overflow-hidden rounded-lg border border-[#CFD8E3] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]"
    >
      <div className="flex flex-col gap-3 border-b border-[#DCE3EC] bg-[#F5F7FC] px-3.5 py-3 sm:px-5 sm:py-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-[#EEF2FA] text-[#264182] ring-1 ring-inset ring-[#C7D2FE]">
            <Landmark className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 id="bank-coverage-heading" className="text-base font-semibold text-[#111827]">
              Bank Balance Coverage
            </h2>
            <p className="mt-0.5 text-xs text-[#4B5563] sm:text-sm">
              {isThroughMode
                ? `Cumulative through ${formatDateIN(selectedDate)}: all pending cheques due on or before ${dayHeadingLabel}. No inflows assumed.`
                : `Day + overdue: cheques scheduled on ${formatDateIN(selectedDate)} plus overdue cheques.`}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between lg:justify-end">
          {/* Coverage Mode Toggle */}
          <div
            role="group"
            aria-label="Coverage calculation scope"
            className="grid w-full grid-cols-2 rounded-md border border-[#CFD8E3] bg-white p-0.5 sm:inline-grid sm:w-auto sm:shrink-0"
          >
            <button
              type="button"
              aria-pressed={!isThroughMode}
              onClick={() => onChangeCoverageMode('dayPlusOverdue')}
              className={`rounded px-2.5 py-1.5 text-center text-xs font-medium whitespace-nowrap transition-colors sm:py-1 ${
                !isThroughMode
                  ? 'bg-[#264182] text-white'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Day + overdue
            </button>
            <button
              type="button"
              aria-pressed={isThroughMode}
              onClick={() => onChangeCoverageMode('throughDate')}
              className={`rounded px-2.5 py-1.5 text-center text-xs font-medium whitespace-nowrap transition-colors sm:py-1 ${
                isThroughMode
                  ? 'bg-[#264182] text-white'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Through date
            </button>
          </div>

          <div className="flex w-full items-center gap-2 sm:w-auto sm:justify-end">
            <label htmlFor="coverage-date-input" className="shrink-0 text-xs font-medium text-[#4B5563]">
              Date
            </label>
            <input
              id="coverage-date-input"
              name="coverageDate"
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) onSelectDate(e.target.value);
              }}
              className="h-9 min-w-0 flex-1 rounded-md border border-[#8492A6] bg-white px-2.5 text-base font-medium text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none sm:h-8 sm:flex-none sm:text-xs"
            />
            {!isToday && (
              <button
                type="button"
                onClick={() => onSelectDate(todayISO)}
                className="h-9 shrink-0 rounded-md border border-[#8492A6] bg-[#F8F9FA] px-2.5 text-xs font-medium text-[#264182] hover:bg-[#EEF2FA] sm:h-8 sm:px-2"
              >
                Today
              </button>
            )}
          </div>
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
        {/* Editable & Confirmable Current Balance */}
        <div className="col-span-2 min-w-0 border-b border-[#DCE3EC] px-3.5 py-3 sm:px-5 sm:py-4 md:col-span-1 md:border-r md:border-b-0">
          <div className="flex flex-col gap-2">
            <div>
              <div className="text-xs font-medium text-[#4B5563]">
                Current Bank Balance
              </div>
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
                      step="0.01"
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
                      <Check className="size-4 sm:size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      aria-label="Cancel balance edit"
                      className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[#8492A6] bg-white text-[#4B5563] hover:bg-[#F8F9FA] sm:size-8"
                    >
                      <X className="size-4 sm:size-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 md:justify-start">
                    <button
                      type="button"
                      onClick={startEdit}
                      className="group inline-flex items-center gap-1.5 rounded-md py-0.5 pr-2 text-left text-lg font-semibold text-[#111827] tabular-nums break-words hover:bg-[#EEF2FA] hover:px-2 hover:text-[#264182] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] sm:text-xl"
                      title="Click to edit bank balance"
                    >
                      <span>{formatINR(coverage.currentBalance)}</span>
                      <Pencil className="size-3.5 shrink-0 text-[#4B5563] opacity-70 group-hover:text-[#264182] group-hover:opacity-100" />
                    </button>

                    <button
                      type="button"
                      disabled={isConfirming}
                      onClick={() => void handleConfirmUnchanged()}
                      title="Confirm saved balance without changing amount"
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-[#CFD8E3] bg-[#F8FAFC] px-2.5 text-xs font-medium text-[#264182] hover:bg-[#EEF2FA] disabled:opacity-50 sm:h-7 sm:px-2"
                    >
                      <CheckCircle2 className="size-3.5 sm:size-3" />
                      <span>{isConfirming ? 'Confirming…' : 'Confirm'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs text-[#4B5563] tabular-nums md:block md:space-y-0.5">
              <div>
                Confirmed:{' '}
                <span className="font-medium text-[#111827]">
                  {formatDateTimeIN(balanceConfirmedAt)}
                </span>
              </div>
              {coverage.overdueCount > 0 ? (
                <div className="font-medium text-rose-700">
                  {formatINR(coverage.overdueAmount)} overdue ({coverage.overdueCount})
                </div>
              ) : isComplete ? (
                <div>No overdue pending cheques</div>
              ) : (
                <div>Full-ledger count active</div>
              )}
            </div>
          </div>
        </div>

        {/* Obligations Column */}
        <div className="min-w-0 border-r border-[#DCE3EC] px-3.5 py-3 sm:px-5 sm:py-4">
          <div className="text-xs font-medium text-[#4B5563]">
            {isThroughMode
              ? `Through ${dayHeadingLabel} (${coverage.throughDateCount})`
              : `Given (${dayHeadingLabel} + Overdue)`}
          </div>
          <div className="mt-1 break-words text-lg font-semibold text-[#111827] tabular-nums sm:mt-1.5 sm:text-xl">
            {formatPaiseINR(activeObligationsPaise)}
          </div>
          <div className="mt-1 text-xs text-[#4B5563] tabular-nums">
            {isThroughMode
              ? `Includes all pending cheques up to ${formatDateIN(selectedDate)}.`
              : isPastDate
                ? `${coverage.overdueCount} overdue`
                : coverage.overdueCount > 0
                  ? `${formatINR(coverage.scheduledForDayAmount)} on day + ${formatINR(coverage.overdueAmount)} overdue`
                  : `${coverage.scheduledForDayCount} ${coverage.scheduledForDayCount === 1 ? 'cheque' : 'cheques'} on ${formatDateIN(selectedDate)}`}
          </div>
        </div>

        {/* Balance After Cheques Column */}
        <div className="min-w-0 px-3.5 py-3 sm:px-5 sm:py-4">
          <div className="text-xs font-medium text-[#4B5563]">
            {isThroughMode
              ? `Balance After (${dayHeadingLabel} cumul.)`
              : `Balance After (${dayHeadingLabel})`}
          </div>
          <div className="mt-1 sm:mt-1.5">
            <span
              className={`break-words text-lg font-semibold tabular-nums sm:text-xl ${afterBalanceTextClass}`}
            >
              {formatPaiseINR(activeAfterBalancePaise)}
            </span>
          </div>
          <div className="mt-1 text-xs text-[#4B5563] tabular-nums">
            {isFutureDate && !isThroughMode ? (
              <span>
                Through {dayHeadingLabel}:{' '}
                <span
                  className={`font-semibold ${
                    coverage.throughDateVarianceStatus === 'shortfall'
                      ? 'text-rose-700'
                      : 'text-[#111827]'
                  }`}
                >
                  {formatPaiseINR(coverage.throughDateAfterBalancePaise)}
                </span>{' '}
                (No inflows assumed)
              </span>
            ) : activeVarianceStatus === 'exact' ? (
              `Covered exactly for ${isToday ? 'today' : dayHeadingLabel}`
            ) : activeVarianceStatus === 'surplus' ? (
              isThroughMode
                ? `Surplus · covers cumulative outflows through ${dayHeadingLabel}`
                : `Surplus · covers ${isToday ? 'today' : dayHeadingLabel} & overdue`
            ) : isThroughMode ? (
              `Shortfall through ${dayHeadingLabel} · No inflows assumed`
            ) : (
              `Shortfall for ${isToday ? 'today' : dayHeadingLabel}`
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
