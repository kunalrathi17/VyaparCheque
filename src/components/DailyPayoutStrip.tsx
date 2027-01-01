import { useMemo } from 'react';
import { Calendar, CalendarDays, CheckCircle2, Plus } from 'lucide-react';
import type { ChequeRecord, LedgerSummary } from '../types/cheque';
import {
  computeDailyPayoutWindow,
  formatDateIN,
  formatINR,
  formatShortDateIN,
  formatWeekdayShort,
  getPayoutSlotForDate,
} from '../utils/cashflow';
import { StatusPill } from './StatusPill';

interface DailyPayoutStripProps {
  cheques: ChequeRecord[];
  serverSummary?: LedgerSummary | null;
  todayISO: string;
  selectedDate: string;
  onSelectDate: (dateISO: string) => void;
  onMarkCleared: (cheque: ChequeRecord) => void;
  onEditCheque: (cheque: ChequeRecord) => void;
  onViewDetails: (cheque: ChequeRecord) => void;
  onScheduleForDate: (dateISO: string) => void;
}

export function DailyPayoutStrip({
  cheques,
  serverSummary,
  todayISO,
  selectedDate,
  onSelectDate,
  onMarkCleared,
  onEditCheque,
  onViewDetails,
  onScheduleForDate,
}: DailyPayoutStripProps) {
  const windowSlots = useMemo(
    () => computeDailyPayoutWindow(cheques, todayISO, 14, serverSummary),
    [cheques, todayISO, serverSummary]
  );

  const selectedSlot = useMemo(
    () => getPayoutSlotForDate(cheques, selectedDate),
    [cheques, selectedDate]
  );

  const isSelectedInWindow = windowSlots.some((s) => s.date === selectedDate);

  return (
    <section
      aria-labelledby="daily-payout-heading"
      className="overflow-hidden rounded-lg border border-[#CFD8E3] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]"
    >
      <div className="flex flex-col gap-2.5 border-b border-[#DCE3EC] bg-[#F4F8FC] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
        <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200">
            <CalendarDays className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 id="daily-payout-heading" className="text-base font-semibold text-[#111827]">
              Daily Payout Strip
            </h2>
            <p className="mt-0.5 hidden text-sm text-[#4B5563] sm:block">
              Select any date to inspect cheques scheduled for clearance and total funds required.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="daily-payout-date-jump" className="shrink-0 text-xs font-medium text-[#4B5563]">
            Jump to
          </label>
          <div className="relative flex-1 sm:flex-none">
            <Calendar className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#4B5563]" />
            <input
              id="daily-payout-date-jump"
              name="daily-payout-date"
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) onSelectDate(e.target.value);
              }}
              className="h-9 w-full rounded-md border border-[#8492A6] bg-white pr-2.5 pl-8 text-base text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none sm:w-auto sm:text-sm"
            />
          </div>
        </div>
      </div>

      {/* Horizontal 14-day interactive strip */}
      <div className="border-b border-[#DCE3EC] bg-[#EEF3F8] px-3.5 py-2.5 sm:px-5 sm:py-3">
        <div className="strip-scroll flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1.5 scroll-px-4">
          {windowSlots.map((slot) => {
            const isSelected = slot.date === selectedDate;
            const isToday = slot.date === todayISO;
            const pendingCount = slot.pendingCount;

            return (
              <button
                key={slot.date}
                type="button"
                onClick={() => onSelectDate(slot.date)}
                aria-pressed={isSelected}
                className={`flex min-w-[104px] shrink-0 snap-start flex-col rounded-md border px-3 py-2.5 text-left select-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] sm:min-w-[110px] sm:py-2 ${
                  isSelected
                    ? 'border-[#264182] bg-[#EEF2FA] ring-1 ring-[#264182]/20'
                    : 'border-[#CFD8E3] bg-white shadow-[0_1px_1px_rgba(15,23,42,0.03)] hover:border-[#94A3B8] hover:bg-[#FAFBFD]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-xs">
                  <span className={isSelected ? 'font-medium text-[#264182]' : 'text-[#4B5563]'}>
                    {isToday ? 'Today' : formatWeekdayShort(slot.date)}
                  </span>
                  {pendingCount > 0 && (
                    <span
                      className={`rounded px-1 text-[11px] font-medium tabular-nums ${
                        isSelected
                          ? 'bg-white text-[#264182]'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {pendingCount}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-sm font-semibold text-[#111827] tabular-nums">
                  {formatShortDateIN(slot.date)}
                </div>
                <div
                  className={`mt-1 text-xs font-medium tabular-nums ${
                    slot.pendingAmount > 0 ? 'text-[#111827]' : 'text-[#6B7280]'
                  }`}
                >
                  {slot.pendingAmount > 0 ? formatINR(slot.pendingAmount) : '₹0 due'}
                </div>
              </button>
            );
          })}
        </div>
        {!isSelectedInWindow && (
          <div className="mt-2 text-xs text-[#4B5563] tabular-nums">
            Showing custom selected date: <span className="font-medium text-[#111827]">{formatDateIN(selectedDate)}</span>
            {' · '}
            <button
              type="button"
              onClick={() => onSelectDate(todayISO)}
              className="font-medium text-[#264182] hover:underline"
            >
              Return to Today
            </button>
          </div>
        )}
      </div>

      {/* Selected Date Inspection Panel */}
      <div className="px-3.5 py-3 sm:px-5 sm:py-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-[#111827] tabular-nums">
              {selectedDate === todayISO
                ? `Today (${formatDateIN(selectedDate)})`
                : formatDateIN(selectedDate)}
            </h3>
            <span className="text-xs text-[#4B5563] tabular-nums sm:text-sm">
              · {selectedSlot.cheques.length}{' '}
              {selectedSlot.cheques.length === 1 ? 'cheque' : 'cheques'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end sm:gap-3">
            <div className="text-xs text-[#4B5563] sm:text-sm">
              Required:{' '}
              <span className="font-semibold text-[#111827] tabular-nums">
                {formatINR(selectedSlot.pendingAmount)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onScheduleForDate(selectedDate)}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E5E7EB] bg-white py-1 pr-2.5 pl-2 text-xs font-medium text-[#111827] hover:bg-[#F8F9FA]"
            >
              <Plus className="size-3.5 text-[#4B5563]" />
              <span>Add for date</span>
            </button>
          </div>
        </div>

        {selectedSlot.cheques.length === 0 ? (
          <div className="mt-2.5 rounded-md border border-dashed border-[#CFD8E3] bg-[#F8FAFC] px-4 py-4 text-center text-sm text-[#4B5563]">
            No cheques scheduled on {formatDateIN(selectedDate)}.
          </div>
        ) : (
          <ul role="list" className="mt-2.5 divide-y divide-[#DCE3EC] rounded-md border border-[#DCE3EC]">
            {selectedSlot.cheques.map((cheque) => {
              return (
                <li
                  key={cheque.id}
                  onClick={() => onViewDetails(cheque)}
                  className="flex cursor-pointer flex-col gap-2 px-3 py-2.5 transition-colors hover:bg-[#F8F9FA] sm:flex-row sm:items-center sm:justify-between sm:px-3.5 sm:py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2 sm:justify-start">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onViewDetails(cheque);
                        }}
                        className="truncate text-left font-semibold text-[#111827] hover:text-[#264182] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182]"
                      >
                        {cheque.payeeName}
                      </button>
                      <span className="shrink-0 text-sm font-semibold text-[#111827] tabular-nums sm:hidden">
                        {formatINR(cheque.amount)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#4B5563] tabular-nums">
                      <span>#{cheque.chequeNumber}</span>
                      <StatusPill status={cheque.status} />
                    </div>
                  </div>

                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex shrink-0 items-center justify-end gap-2"
                  >
                    <span className="hidden text-sm font-semibold text-[#111827] tabular-nums sm:inline">
                      {formatINR(cheque.amount)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {cheque.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => onMarkCleared(cheque)}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 sm:h-7"
                        >
                          <CheckCircle2 className="size-3.5" />
                          <span>Clear</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditCheque(cheque)}
                        className="h-8 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] sm:h-7"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
