import { useMemo } from 'react';
import { Calendar, CheckCircle2, Plus } from 'lucide-react';
import type { BankAccount, ChequeRecord } from '../types/cheque';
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
  accountsMap: Map<string, BankAccount>;
  todayISO: string;
  selectedDate: string;
  onSelectDate: (dateISO: string) => void;
  onMarkCleared: (cheque: ChequeRecord) => void;
  onEditCheque: (cheque: ChequeRecord) => void;
  onScheduleForDate: (dateISO: string) => void;
}

export function DailyPayoutStrip({
  cheques,
  accountsMap,
  todayISO,
  selectedDate,
  onSelectDate,
  onMarkCleared,
  onEditCheque,
  onScheduleForDate,
}: DailyPayoutStripProps) {
  const windowSlots = useMemo(
    () => computeDailyPayoutWindow(cheques, todayISO, 14),
    [cheques, todayISO]
  );

  const selectedSlot = useMemo(
    () => getPayoutSlotForDate(cheques, selectedDate),
    [cheques, selectedDate]
  );

  const isSelectedInWindow = windowSlots.some((s) => s.date === selectedDate);

  return (
    <section
      aria-labelledby="daily-payout-heading"
      className="rounded-lg border border-[#E5E7EB] bg-white"
    >
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <h2 id="daily-payout-heading" className="text-base font-semibold text-[#111827]">
            Daily Payout Strip
          </h2>
          <p className="mt-0.5 text-sm text-[#4B5563]">
            Select any date to inspect cheques scheduled for clearance and total funds required.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="daily-payout-date-jump" className="text-xs font-medium text-[#4B5563]">
            Jump to date
          </label>
          <div className="relative">
            <Calendar className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#4B5563]" />
            <input
              id="daily-payout-date-jump"
              name="daily-payout-date"
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) onSelectDate(e.target.value);
              }}
              className="h-9 rounded-md border border-[#E5E7EB] bg-white pr-2.5 pl-8 text-sm text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Horizontal 14-day interactive strip */}
      <div className="border-b border-[#E5E7EB] bg-[#F8F9FA]/70 px-4 py-3 sm:px-5">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {windowSlots.map((slot) => {
            const isSelected = slot.date === selectedDate;
            const isToday = slot.date === todayISO;
            const pendingCount = slot.cheques.filter((c) => c.status === 'pending').length;

            return (
              <button
                key={slot.date}
                type="button"
                onClick={() => onSelectDate(slot.date)}
                aria-pressed={isSelected}
                className={`flex min-w-[106px] shrink-0 flex-col rounded-md border px-3 py-2 text-left select-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] ${
                  isSelected
                    ? 'border-[#264182] bg-[#EEF2FA]'
                    : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB] hover:bg-[#F8F9FA]'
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
      <div className="px-4 py-4 sm:px-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-[#111827] tabular-nums">
              {selectedDate === todayISO
                ? `Today (${formatDateIN(selectedDate)})`
                : formatDateIN(selectedDate)}
            </h3>
            <span className="text-sm text-[#4B5563] tabular-nums">
              · {selectedSlot.cheques.length}{' '}
              {selectedSlot.cheques.length === 1 ? 'cheque' : 'cheques'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-sm text-[#4B5563]">
              Pending required:{' '}
              <span className="font-semibold text-[#111827] tabular-nums">
                {formatINR(selectedSlot.pendingAmount)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onScheduleForDate(selectedDate)}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white py-1.5 pr-2.5 pl-2 text-xs font-medium text-[#111827] hover:bg-[#F8F9FA]"
            >
              <Plus className="size-3.5 text-[#4B5563]" />
              <span>Add for date</span>
            </button>
          </div>
        </div>

        {selectedSlot.cheques.length === 0 ? (
          <div className="mt-3 rounded-md border border-dashed border-[#E5E7EB] bg-[#F8F9FA] px-4 py-5 text-center text-sm text-[#4B5563]">
            No cheques scheduled on {formatDateIN(selectedDate)}.
          </div>
        ) : (
          <ul role="list" className="mt-3 divide-y divide-[#E5E7EB] rounded-md border border-[#E5E7EB]">
            {selectedSlot.cheques.map((cheque) => {
              const bank = accountsMap.get(cheque.bankAccountId);
              return (
                <li
                  key={cheque.id}
                  className="flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#111827]">{cheque.payeeName}</span>
                      <StatusPill status={cheque.status} />
                      <span className="text-xs text-[#4B5563] tabular-nums">
                        #{cheque.chequeNumber} · {bank?.name ?? cheque.bankAccountId}
                      </span>
                    </div>
                    {cheque.notes && (
                      <p className="mt-0.5 truncate text-xs text-[#4B5563]">{cheque.notes}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                    <span className="text-sm font-semibold text-[#111827] tabular-nums">
                      {formatINR(cheque.amount)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {cheque.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => onMarkCleared(cheque)}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="size-3.5" />
                          <span>Clear</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditCheque(cheque)}
                        className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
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
