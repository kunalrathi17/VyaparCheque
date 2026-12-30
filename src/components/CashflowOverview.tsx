import { useMemo, useState } from 'react';
import type { AppView, BankAccount, ChequeFilterState, ChequeRecord } from '../types/cheque';
import {
  addDaysISO,
  computeBankCoverage,
  computeKpiSummary,
  formatINR,
  formatShortDateIN,
} from '../utils/cashflow';
import { BankCoverageCard } from './BankCoverageCard';
import { DailyPayoutStrip } from './DailyPayoutStrip';
import { NeedsActionList } from './NeedsActionList';

interface CashflowOverviewProps {
  bankAccounts: BankAccount[];
  accountsMap: Map<string, BankAccount>;
  cheques: ChequeRecord[];
  todayISO: string;
  onUpdateBalance: (bankAccountId: string, balance: number) => Promise<boolean>;
  onMarkCleared: (cheque: ChequeRecord) => void;
  onMarkBounced: (cheque: ChequeRecord) => void;
  onMarkCancelled: (cheque: ChequeRecord) => void;
  onEditCheque: (cheque: ChequeRecord) => void;
  onScheduleForDate: (dateISO: string) => void;
  onNavigateWithFilter: (view: AppView, partialFilter?: Partial<ChequeFilterState>) => void;
}

export function CashflowOverview({
  bankAccounts,
  accountsMap,
  cheques,
  todayISO,
  onUpdateBalance,
  onMarkCleared,
  onMarkBounced,
  onMarkCancelled,
  onEditCheque,
  onScheduleForDate,
  onNavigateWithFilter,
}: CashflowOverviewProps) {
  const [selectedDate, setSelectedDate] = useState<string>(todayISO);

  const kpi = useMemo(() => computeKpiSummary(cheques, todayISO), [cheques, todayISO]);
  const coverage = useMemo(
    () => computeBankCoverage(bankAccounts, cheques, todayISO),
    [bankAccounts, cheques, todayISO]
  );

  const overdueCheques = useMemo(() => {
    return cheques
      .filter((c) => c.status === 'pending' && c.chequeDate < todayISO)
      .slice()
      .sort((a, b) => a.chequeDate.localeCompare(b.chequeDate));
  }, [cheques, todayISO]);

  const next7EndISO = addDaysISO(todayISO, 6);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
            Cashflow Overview
          </h1>
          <p className="mt-0.5 text-sm text-[#4B5563]">
            Upcoming cheque outflows, bank balance coverage, and overdue items needing reconciliation.
          </p>
        </div>
        {(kpi.expiringSoonCount > 0 || kpi.expiredPendingCount > 0) && (
          <button
            type="button"
            onClick={() => onNavigateWithFilter('validity')}
            className="inline-flex w-fit items-center gap-1.5 rounded-md border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-medium text-orange-800 transition-colors hover:bg-orange-100 tabular-nums"
          >
            <span>
              {kpi.expiredPendingCount + kpi.expiringSoonCount} pending{' '}
              {kpi.expiredPendingCount + kpi.expiringSoonCount === 1 ? 'cheque' : 'cheques'} in
              75–90+ day validity window
            </span>
          </button>
        )}
      </div>

      {/* Compact 5-card KPI strip (plain text labels & values, clean hairline borders per breakpoint) */}
      <section aria-label="Key cashflow metrics" className="@container">
        <div className="grid grid-cols-1 overflow-hidden rounded-lg border border-[#E5E7EB] bg-white sm:grid-cols-2 xl:grid-cols-5">
          <button
            type="button"
            onClick={() =>
              onNavigateWithFilter('register', {
                status: 'pending',
                dateFrom: todayISO,
                dateTo: todayISO,
              })
            }
            className="flex flex-col px-4 py-3.5 text-left transition-colors hover:bg-[#F8F9FA] sm:border-r sm:border-[#E5E7EB]"
          >
            <div className="truncate text-xs font-medium text-[#4B5563]">Due Today</div>
            <div className="mt-1 text-xl font-semibold text-[#111827] tabular-nums">
              {formatINR(kpi.dueTodayAmount)}
            </div>
            <div className="mt-1 text-xs text-[#4B5563] tabular-nums">
              {kpi.dueTodayCount} {kpi.dueTodayCount === 1 ? 'cheque' : 'cheques'}
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              onNavigateWithFilter('register', {
                status: 'pending',
                dateFrom: todayISO,
                dateTo: next7EndISO,
              })
            }
            className="flex flex-col border-t border-[#E5E7EB] px-4 py-3.5 text-left transition-colors hover:bg-[#F8F9FA] sm:border-t-0 xl:border-r xl:border-[#E5E7EB]"
          >
            <div className="truncate text-xs font-medium text-[#4B5563]">Next 7 Days Outflow</div>
            <div className="mt-1 text-xl font-semibold text-[#111827] tabular-nums">
              {formatINR(kpi.next7DaysAmount)}
            </div>
            <div className="mt-1 text-xs text-[#4B5563] tabular-nums">
              {kpi.next7DaysCount} {kpi.next7DaysCount === 1 ? 'cheque' : 'cheques'} ·{' '}
              {formatShortDateIN(todayISO)}–{formatShortDateIN(next7EndISO)}
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              onNavigateWithFilter('register', {
                status: 'pending',
                overdueOnly: true,
              })
            }
            className="flex flex-col border-t border-[#E5E7EB] px-4 py-3.5 text-left transition-colors hover:bg-[#F8F9FA] sm:border-r sm:border-[#E5E7EB] xl:border-t-0"
          >
            <div className="truncate text-xs font-medium text-[#4B5563]">Overdue Pending</div>
            <div
              className={`mt-1 text-xl font-semibold tabular-nums ${
                kpi.overdueCount > 0 ? 'text-amber-800' : 'text-[#111827]'
              }`}
            >
              {kpi.overdueCount} {kpi.overdueCount === 1 ? 'cheque' : 'cheques'}
            </div>
            <div className="mt-1 text-xs text-[#4B5563] tabular-nums">
              {formatINR(kpi.overdueAmount)} uncleared
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              onNavigateWithFilter('register', {
                status: 'cleared',
              })
            }
            className="flex flex-col border-t border-[#E5E7EB] px-4 py-3.5 text-left transition-colors hover:bg-[#F8F9FA] xl:border-t-0 xl:border-r xl:border-[#E5E7EB]"
          >
            <div className="truncate text-xs font-medium text-[#4B5563]">Cleared This Month</div>
            <div className="mt-1 text-xl font-semibold text-emerald-800 tabular-nums">
              {formatINR(kpi.clearedThisMonthAmount)}
            </div>
            <div className="mt-1 text-xs text-[#4B5563] tabular-nums">
              {kpi.clearedThisMonthCount}{' '}
              {kpi.clearedThisMonthCount === 1 ? 'cheque' : 'cheques'} settled
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              onNavigateWithFilter('register', {
                status: 'bounced',
              })
            }
            className="flex flex-col border-t border-[#E5E7EB] px-4 py-3.5 text-left transition-colors hover:bg-[#F8F9FA] sm:col-span-2 xl:col-span-1 xl:border-t-0"
          >
            <div className="truncate text-xs font-medium text-[#4B5563]">Bounced Alerts</div>
            <div
              className={`mt-1 text-xl font-semibold tabular-nums ${
                kpi.bouncedCount > 0 ? 'text-rose-800' : 'text-[#111827]'
              }`}
            >
              {kpi.bouncedCount} {kpi.bouncedCount === 1 ? 'cheque' : 'cheques'}
            </div>
            <div className="mt-1 text-xs text-[#4B5563] tabular-nums">
              {formatINR(kpi.bouncedAmount)} total bounced
            </div>
          </button>
        </div>
      </section>

      {/* Bank Balance Coverage Card */}
      <BankCoverageCard coverage={coverage} onUpdateBalance={onUpdateBalance} />

      {/* Interactive Daily Payout Strip */}
      <DailyPayoutStrip
        cheques={cheques}
        accountsMap={accountsMap}
        todayISO={todayISO}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        onMarkCleared={onMarkCleared}
        onEditCheque={onEditCheque}
        onScheduleForDate={onScheduleForDate}
      />

      {/* Needs Action Strip (Overdue Pending) */}
      <NeedsActionList
        overdueCheques={overdueCheques}
        accountsMap={accountsMap}
        todayISO={todayISO}
        onMarkCleared={onMarkCleared}
        onMarkBounced={onMarkBounced}
        onMarkCancelled={onMarkCancelled}
      />
    </div>
  );
}
