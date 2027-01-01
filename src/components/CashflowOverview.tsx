import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Loader2 } from 'lucide-react';
import { parseISODateParts } from '../../shared/ledgerRules.js';
import type { ActionResult } from '../hooks/useChequeLedger';
import type {
  AppView,
  ChequeFilterState,
  ChequeRecord,
  CoverageMode,
  LedgerSummary,
} from '../types/cheque';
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
  balanceConfirmedAt: string | null;
  cheques: ChequeRecord[];
  serverSummary: LedgerSummary | null;
  isComplete: boolean;
  isLoadingMore: boolean;
  totalActiveCount: number;
  todayISO: string;
  onRefreshSummaryForDate: (dateISO: string) => Promise<void>;
  onLoadMore: () => Promise<ActionResult>;
  onUpdateBalance: (balance: number) => Promise<ActionResult>;
  onConfirmBalance: () => Promise<ActionResult>;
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
  balanceConfirmedAt,
  cheques,
  serverSummary,
  isComplete,
  isLoadingMore,
  totalActiveCount,
  todayISO,
  onRefreshSummaryForDate,
  onLoadMore,
  onUpdateBalance,
  onConfirmBalance,
  onMarkCleared,
  onMarkBounced,
  onMarkCancelled,
  onEditCheque,
  onViewDetails,
  onScheduleForDate,
  onNavigateWithFilter,
}: CashflowOverviewProps) {
  // Single synchronized date shared by BankCoverageCard and DailyPayoutStrip
  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [coverageMode, setCoverageMode] = useState<CoverageMode>('dayPlusOverdue');

  useEffect(() => {
    if (!isComplete) {
      void onRefreshSummaryForDate(selectedDate);
    }
  }, [selectedDate, isComplete, onRefreshSummaryForDate]);

  const kpi = useMemo(
    () => computeKpiSummary(cheques, todayISO, serverSummary),
    [cheques, todayISO, serverSummary]
  );

  const coverage = useMemo(
    () =>
      computeBankCoverage(
        bankBalance,
        cheques,
        todayISO,
        selectedDate,
        serverSummary
      ),
    [bankBalance, cheques, selectedDate, todayISO, serverSummary]
  );

  const overdueCheques = useMemo(() => {
    return cheques
      .filter((c) => c.status === 'pending' && c.chequeDate < todayISO)
      .slice()
      .sort((a, b) => a.chequeDate.localeCompare(b.chequeDate));
  }, [cheques, todayISO]);

  const handleOpenClearedThisMonth = () => {
    const monthPrefix = todayISO.slice(0, 7);
    const parsed = parseISODateParts(todayISO);
    const lastDayNum = parsed ? new Date(parsed.year, parsed.month, 0).getDate() : 31;
    onNavigateWithFilter('cleared', {
      dateBasis: 'clearedDate',
      dateFrom: `${monthPrefix}-01`,
      dateTo: `${monthPrefix}-${String(lastDayNum).padStart(2, '0')}`,
    });
  };

  const remainingToLoad = Math.max(0, totalActiveCount - cheques.length);

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div className="order-1 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
            Cashflow Overview
          </h1>
          <p className="mt-0.5 hidden text-sm text-[#4B5563] sm:block">
            Upcoming cheque outflows, bank balance coverage, and overdue items needing reconciliation.
          </p>
        </div>

        {!isComplete && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
            <span>
              Loaded {cheques.length} of {totalActiveCount} cheques. Totals include all {totalActiveCount} rows.
            </span>
            <button
              type="button"
              disabled={isLoadingMore}
              onClick={() => void onLoadMore()}
              className="inline-flex items-center gap-1 font-semibold text-[#264182] hover:underline disabled:opacity-50"
            >
              {isLoadingMore ? (
                <>
                  <Loader2 className="size-3 animate-spin" />
                  <span>Loading…</span>
                </>
              ) : (
                <span>Load {remainingToLoad} remaining</span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* KPI Strip: Desktop appears right under heading (lg:order-2); Mobile prioritizes coverage & overdue first (order-4) */}
      <section
        aria-label="Key cashflow metrics"
        className="@container order-4 lg:order-2"
      >
        <div className="mb-2 flex items-center justify-between lg:hidden">
          <h2 className="text-xs font-semibold tracking-wide text-[#4B5563] uppercase">
            Five ledger summaries
          </h2>
          <button
            type="button"
            onClick={() => onNavigateWithFilter('pending')}
            className="inline-flex items-center gap-0.5 text-xs font-medium text-[#264182]"
          >
            <span>Open register</span>
            <ChevronRight className="size-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-5">
          <button
            type="button"
            onClick={() =>
              onNavigateWithFilter('pending', {
                dateBasis: 'chequeDate',
                dateFrom: todayISO,
                dateTo: todayISO,
              })
            }
            className="flex min-w-0 flex-col rounded-lg border border-[#CFD8E3] bg-white px-3.5 py-3 text-left shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:border-[#94A3B8] hover:bg-[#FAFBFD] sm:px-4 sm:py-3.5"
          >
            <div className="text-xs font-medium text-[#4B5563]">Due Today</div>
            <div
              title={formatINR(kpi.dueTodayAmount)}
              className="mt-1 break-words text-base leading-snug font-semibold text-[#111827] tabular-nums sm:text-xl"
            >
              {formatINR(kpi.dueTodayAmount)}
            </div>
            <div className="mt-1 text-xs text-[#4B5563] tabular-nums">
              {kpi.dueTodayCount} {kpi.dueTodayCount === 1 ? 'cheque' : 'cheques'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateWithFilter('pending')}
            className="flex min-w-0 flex-col rounded-lg border border-[#CFD8E3] bg-white px-3.5 py-3 text-left shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:border-[#94A3B8] hover:bg-[#FAFBFD] sm:px-4 sm:py-3.5"
          >
            <div className="text-xs font-medium text-[#4B5563]">Total Pending Cheques</div>
            <div
              title={formatINR(kpi.pendingAmount)}
              className="mt-1 break-words text-base leading-snug font-semibold text-[#111827] tabular-nums sm:text-xl"
            >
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
            className="flex min-w-0 flex-col rounded-lg border border-[#CFD8E3] bg-white px-3.5 py-3 text-left shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:border-[#94A3B8] hover:bg-[#FAFBFD] sm:px-4 sm:py-3.5"
          >
            <div className="text-xs font-medium text-[#4B5563]">Overdue Pending</div>
            <div
              className={`mt-1 text-base leading-snug font-semibold tabular-nums sm:text-xl ${
                kpi.overdueCount > 0 ? 'text-amber-800' : 'text-[#111827]'
              }`}
            >
              {kpi.overdueCount} {kpi.overdueCount === 1 ? 'cheque' : 'cheques'}
            </div>
            <div
              title={formatINR(kpi.overdueAmount)}
              className="mt-1 break-words text-xs text-[#4B5563] tabular-nums"
            >
              {formatINR(kpi.overdueAmount)} uncleared
            </div>
          </button>

          <button
            type="button"
            onClick={handleOpenClearedThisMonth}
            className="flex min-w-0 flex-col rounded-lg border border-[#CFD8E3] bg-white px-3.5 py-3 text-left shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:border-[#94A3B8] hover:bg-[#FAFBFD] sm:px-4 sm:py-3.5"
          >
            <div className="text-xs font-medium text-[#4B5563]">Cleared This Month</div>
            <div
              title={formatINR(kpi.clearedThisMonthAmount)}
              className="mt-1 break-words text-base leading-snug font-semibold text-emerald-800 tabular-nums sm:text-xl"
            >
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
            className="col-span-2 flex min-w-0 flex-col rounded-lg border border-[#CFD8E3] bg-white px-3.5 py-3 text-left shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:border-[#94A3B8] hover:bg-[#FAFBFD] sm:px-4 sm:py-3.5 xl:col-span-1"
          >
            <div className="text-xs font-medium text-[#4B5563]">Bounced Alerts</div>
            <div
              className={`mt-1 text-base leading-snug font-semibold tabular-nums sm:text-xl ${
                kpi.bouncedCount > 0 ? 'text-rose-800' : 'text-[#111827]'
              }`}
            >
              {kpi.bouncedCount} {kpi.bouncedCount === 1 ? 'cheque' : 'cheques'}
            </div>
            <div
              title={formatINR(kpi.bouncedAmount)}
              className="mt-1 break-words text-xs text-[#4B5563] tabular-nums"
            >
              {formatINR(kpi.bouncedAmount)} total bounced
            </div>
          </button>
        </div>
      </section>

      {/* Bank Balance Coverage Card: promoted first under heading on mobile (order-2) */}
      <div className="order-2 lg:order-3">
        <BankCoverageCard
          coverage={coverage}
          coverageMode={coverageMode}
          onChangeCoverageMode={setCoverageMode}
          balanceConfirmedAt={balanceConfirmedAt}
          todayISO={todayISO}
          selectedDate={selectedDate}
          isComplete={isComplete}
          onSelectDate={setSelectedDate}
          onUpdateBalance={onUpdateBalance}
          onConfirmBalance={onConfirmBalance}
        />
      </div>

      {/* Overdue Cheques Needing Review: promoted right below Coverage on mobile (order-3) */}
      <div className="order-3 lg:order-5">
        <NeedsActionList
          overdueCheques={overdueCheques}
          overdueSummaryCount={kpi.overdueCount}
          overdueSummaryAmount={kpi.overdueAmount}
          isComplete={isComplete}
          totalActiveCount={totalActiveCount}
          loadedCount={cheques.length}
          isLoadingMore={isLoadingMore}
          onLoadMore={onLoadMore}
          todayISO={todayISO}
          onMarkCleared={onMarkCleared}
          onMarkBounced={onMarkBounced}
          onMarkCancelled={onMarkCancelled}
          onViewDetails={onViewDetails}
        />
      </div>

      {/* Synchronized 14-Day Daily Payout Strip */}
      <div className="order-5 lg:order-4">
        <DailyPayoutStrip
          cheques={cheques}
          serverSummary={serverSummary}
          todayISO={todayISO}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          onMarkCleared={onMarkCleared}
          onEditCheque={onEditCheque}
          onViewDetails={onViewDetails}
          onScheduleForDate={onScheduleForDate}
        />
      </div>
    </div>
  );
}
