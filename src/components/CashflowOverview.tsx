import { useMemo, useState } from 'react';
import type { AppView, ChequeFilterState, ChequeRecord } from '../types/cheque';
import {
  computeBankCoverage,
  computeKpiSummary,
  formatINR,
} from '../utils/cashflow';
import { BankCoverageCard } from './BankCoverageCard';
import { DailyPayoutStrip } from './DailyPayoutStrip';
import { NeedsActionList } from './NeedsActionList';

interface CashflowOverviewProps {
  bankBalance: number;
  cheques: ChequeRecord[];
  todayISO: string;
  onUpdateBalance: (balance: number) => Promise<boolean>;
  onMarkCleared: (cheque: ChequeRecord) => void;
  onMarkBounced: (cheque: ChequeRecord) => void;
  onMarkCancelled: (cheque: ChequeRecord) => void;
  onEditCheque: (cheque: ChequeRecord) => void;
  onViewDetails: (cheque: ChequeRecord) => void;
  onScheduleForDate: (dateISO: string) => void;
  onNavigateWithFilter: (view: AppView, partialFilter?: Partial<ChequeFilterState>) => void;
}

export function CashflowOverview({
  bankBalance,
  cheques,
  todayISO,
  onUpdateBalance,
  onMarkCleared,
  onMarkBounced,
  onMarkCancelled,
  onEditCheque,
  onViewDetails,
  onScheduleForDate,
  onNavigateWithFilter,
}: CashflowOverviewProps) {
  const [coverageDate, setCoverageDate] = useState<string>(todayISO);
  const [payoutDate, setPayoutDate] = useState<string>(todayISO);

  const kpi = useMemo(() => computeKpiSummary(cheques, todayISO), [cheques, todayISO]);
  const coverage = useMemo(
    () => computeBankCoverage(bankBalance, cheques, todayISO, coverageDate),
    [bankBalance, cheques, coverageDate, todayISO]
  );

  const overdueCheques = useMemo(() => {
    return cheques
      .filter((c) => c.status === 'pending' && c.chequeDate < todayISO)
      .slice()
      .sort((a, b) => a.chequeDate.localeCompare(b.chequeDate));
  }, [cheques, todayISO]);

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
          Cashflow Overview
        </h1>
        <p className="mt-0.5 hidden text-sm text-[#4B5563] sm:block">
          Upcoming cheque outflows, bank balance coverage, and overdue items needing reconciliation.
        </p>
      </div>

      {/* Compact 5-card KPI strip (2-col on mobile/tablet, 5-col on xl+) */}
      <section aria-label="Key cashflow metrics" className="@container">
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-5">
          <button
            type="button"
            onClick={() =>
              onNavigateWithFilter('pending', {
                dateFrom: todayISO,
                dateTo: todayISO,
              })
            }
            className="flex min-w-0 flex-col rounded-lg border border-[#CFD8E3] border-t-[3px] border-t-[#264182] bg-white px-3.5 py-3 text-left shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:border-x-[#94A3B8] hover:border-b-[#94A3B8] hover:bg-[#FAFBFD] sm:px-4 sm:py-3.5"
          >
            <div className="truncate text-xs font-medium text-[#4B5563]">Due Today</div>
            <div className="mt-1 truncate text-lg font-semibold text-[#111827] tabular-nums sm:text-xl">
              {formatINR(kpi.dueTodayAmount)}
            </div>
            <div className="mt-1 text-xs text-[#4B5563] tabular-nums">
              {kpi.dueTodayCount} {kpi.dueTodayCount === 1 ? 'cheque' : 'cheques'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateWithFilter('pending')}
            className="flex min-w-0 flex-col rounded-lg border border-[#CFD8E3] border-t-[3px] border-t-slate-400 bg-white px-3.5 py-3 text-left shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:border-x-[#94A3B8] hover:border-b-[#94A3B8] hover:bg-[#FAFBFD] sm:px-4 sm:py-3.5"
          >
            <div className="truncate text-xs font-medium text-[#4B5563]">Total Pending Cheques</div>
            <div className="mt-1 truncate text-lg font-semibold text-[#111827] tabular-nums sm:text-xl">
              {formatINR(kpi.pendingAmount)}
            </div>
            <div className="mt-1 text-xs text-[#4B5563] tabular-nums">
              {kpi.pendingCount} {kpi.pendingCount === 1 ? 'cheque' : 'cheques'} pending
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              onNavigateWithFilter('pending', {
                overdueOnly: true,
              })
            }
            className="flex min-w-0 flex-col rounded-lg border border-[#CFD8E3] border-t-[3px] border-t-amber-500 bg-white px-3.5 py-3 text-left shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:border-x-[#94A3B8] hover:border-b-[#94A3B8] hover:bg-[#FAFBFD] sm:px-4 sm:py-3.5"
          >
            <div className="truncate text-xs font-medium text-[#4B5563]">Overdue Pending</div>
            <div
              className={`mt-1 truncate text-lg font-semibold tabular-nums sm:text-xl ${
                kpi.overdueCount > 0 ? 'text-amber-800' : 'text-[#111827]'
              }`}
            >
              {kpi.overdueCount} {kpi.overdueCount === 1 ? 'cheque' : 'cheques'}
            </div>
            <div className="mt-1 truncate text-xs text-[#4B5563] tabular-nums">
              {formatINR(kpi.overdueAmount)} uncleared
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateWithFilter('cleared')}
            className="flex min-w-0 flex-col rounded-lg border border-[#CFD8E3] border-t-[3px] border-t-emerald-600 bg-white px-3.5 py-3 text-left shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:border-x-[#94A3B8] hover:border-b-[#94A3B8] hover:bg-[#FAFBFD] sm:px-4 sm:py-3.5"
          >
            <div className="truncate text-xs font-medium text-[#4B5563]">Cleared This Month</div>
            <div className="mt-1 truncate text-lg font-semibold text-emerald-800 tabular-nums sm:text-xl">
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
              onNavigateWithFilter('reports', {
                status: 'bounced',
              })
            }
            className="col-span-2 flex min-w-0 flex-col rounded-lg border border-[#CFD8E3] border-t-[3px] border-t-rose-600 bg-white px-3.5 py-3 text-left shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:border-x-[#94A3B8] hover:border-b-[#94A3B8] hover:bg-[#FAFBFD] sm:px-4 sm:py-3.5 xl:col-span-1"
          >
            <div className="truncate text-xs font-medium text-[#4B5563]">Bounced Alerts</div>
            <div
              className={`mt-1 truncate text-lg font-semibold tabular-nums sm:text-xl ${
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
      <BankCoverageCard
        coverage={coverage}
        todayISO={todayISO}
        selectedDate={coverageDate}
        onSelectDate={setCoverageDate}
        onUpdateBalance={onUpdateBalance}
      />

      {/* Interactive Daily Payout Strip */}
      <DailyPayoutStrip
        cheques={cheques}
        todayISO={todayISO}
        selectedDate={payoutDate}
        onSelectDate={setPayoutDate}
        onMarkCleared={onMarkCleared}
        onEditCheque={onEditCheque}
        onViewDetails={onViewDetails}
        onScheduleForDate={onScheduleForDate}
      />

      {/* Needs Action Strip (Overdue Pending) */}
      <NeedsActionList
        overdueCheques={overdueCheques}
        todayISO={todayISO}
        onMarkCleared={onMarkCleared}
        onMarkBounced={onMarkBounced}
        onMarkCancelled={onMarkCancelled}
        onViewDetails={onViewDetails}
      />
    </div>
  );
}
