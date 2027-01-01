import { useMemo, useState } from 'react';
import { AlertCircle, Download, Loader2, Printer } from 'lucide-react';
import { getDateForBasis, isReversedDateRange } from '../../shared/ledgerRules.js';
import type { ChequeRecord, ChequeStatus, DateBasis } from '../types/cheque';
import {
  computeMonthlyReport,
  filterCheques,
  formatDateBasisLabel,
  formatDateIN,
  formatINR,
  generateChequesCSV,
  triggerDownload,
} from '../utils/cashflow';
import { StatusPill } from './StatusPill';

interface ReportsViewProps {
  cheques: ChequeRecord[];
  isComplete: boolean;
  isLoadingMore: boolean;
  totalActiveCount: number;
  todayISO: string;
  status: ChequeStatus | 'all';
  dateBasis: DateBasis;
  onChangeStatus: (next: ChequeStatus | 'all') => void;
  onChangeDateBasis: (next: DateBasis) => void;
  onLoadAllForExport: () => Promise<ChequeRecord[] | null>;
  onViewDetails: (cheque: ChequeRecord) => void;
}

export function ReportsView({
  cheques,
  isComplete,
  isLoadingMore,
  totalActiveCount,
  todayISO,
  status,
  dateBasis,
  onChangeStatus,
  onChangeDateBasis,
  onLoadAllForExport,
  onViewDetails,
}: ReportsViewProps) {
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  const dateRangeReversed = isReversedDateRange(dateFrom, dateTo);

  const filteredCheques = useMemo(() => {
    return filterCheques(
      cheques,
      {
        search: '',
        status,
        dateBasis,
        dateFrom,
        dateTo,
        overdueOnly: false,
      },
      todayISO
    )
      .slice()
      .sort((a, b) => {
        const da = getDateForBasis(a, dateBasis) ?? '';
        const db = getDateForBasis(b, dateBasis) ?? '';
        return da.localeCompare(db) || a.chequeNumber.localeCompare(b.chequeNumber);
      });
  }, [cheques, dateBasis, dateFrom, dateTo, status, todayISO]);

  const monthlyRows = useMemo(
    () => computeMonthlyReport(filteredCheques, dateBasis),
    [filteredCheques, dateBasis]
  );

  const totals = useMemo(() => {
    return monthlyRows.reduce(
      (acc, row) => ({
        count: acc.count + row.totalCount,
        issued: acc.issued + row.totalIssuedAmount,
        cleared: acc.cleared + row.clearedAmount,
        pending: acc.pending + row.pendingAmount,
        bounced: acc.bounced + row.bouncedAmount,
        cancelled: acc.cancelled + row.cancelledAmount,
      }),
      { count: 0, issued: 0, cleared: 0, pending: 0, bounced: 0, cancelled: 0 }
    );
  }, [monthlyRows]);

  const basisLabel = formatDateBasisLabel(dateBasis);

  const scopeLabel = [
    `Date Basis: ${basisLabel}`,
    status === 'all' ? 'All statuses' : status.charAt(0).toUpperCase() + status.slice(1),
    dateFrom || dateTo
      ? `${dateFrom ? formatDateIN(dateFrom) : 'Start'} – ${dateTo ? formatDateIN(dateTo) : 'Latest'}`
      : 'All dates',
  ].join(' · ');

  const handleExportCsv = async () => {
    if (dateRangeReversed) return;
    let exportSource = filteredCheques;
    if (!isComplete) {
      const loadedAll = await onLoadAllForExport();
      if (!loadedAll) return;
      exportSource = filterCheques(
        loadedAll,
        {
          search: '',
          status,
          dateBasis,
          dateFrom,
          dateTo,
          overdueOnly: false,
        },
        todayISO
      );
    }

    if (exportSource.length === 0) return;

    const csv = generateChequesCSV(exportSource, {
      includeMonthlySummary: true,
      dateBasis,
      dateFrom,
      dateTo,
      scopeLabel,
    });
    triggerDownload(
      `vyaparcheque-statement-${dateBasis}-${todayISO}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const handlePrint = async () => {
    if (dateRangeReversed) return;
    if (!isComplete) {
      const loadedAll = await onLoadAllForExport();
      if (!loadedAll) return;
    }
    window.print();
  };

  return (
    <div className="flex flex-col gap-3.5 sm:gap-5">
      {/* Header & Print/Export Actions */}
      <div className="no-print flex flex-col gap-2.5 sm:gap-3 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
            Reports &amp; Export
          </h1>
          <p className="mt-0.5 text-xs text-[#4B5563] sm:text-sm">
            {scopeLabel}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={filteredCheques.length === 0 || dateRangeReversed || isLoadingMore}
            onClick={() => void handleExportCsv()}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-md border border-[#8492A6] bg-white px-3 text-sm font-medium text-[#111827] whitespace-nowrap hover:bg-[#F8F9FA] disabled:opacity-45 sm:h-9 sm:flex-none"
          >
            {isLoadingMore ? (
              <Loader2 className="size-4 shrink-0 animate-spin text-[#4B5563]" />
            ) : (
              <Download className="size-4 shrink-0 text-[#4B5563]" />
            )}
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            disabled={filteredCheques.length === 0 || dateRangeReversed || isLoadingMore}
            onClick={() => void handlePrint()}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-md bg-[#264182] px-3.5 text-sm font-medium text-white whitespace-nowrap hover:bg-[#1E3469] disabled:opacity-45 sm:h-9 sm:flex-none"
          >
            <Printer className="size-4 shrink-0" />
            <span>Print Statement</span>
          </button>
        </div>
      </div>

      {!isComplete && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <span>
            Loaded {cheques.length} of {totalActiveCount} cheques. Exporting or printing automatically loads all pages first.
          </span>
          <button
            type="button"
            disabled={isLoadingMore}
            onClick={() => void onLoadAllForExport()}
            className="rounded-md border border-amber-300 bg-white px-2.5 py-1 font-semibold text-[#264182] hover:bg-[#EEF2FA] disabled:opacity-50"
          >
            {isLoadingMore ? 'Loading all…' : 'Load all cheques now'}
          </button>
        </div>
      )}

      {/* Filters */}
      <section
        aria-label="Statement filters"
        className="no-print rounded-lg border border-[#CFD8E3] bg-[#F8FAFC] p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="report-date-basis" className="block text-xs font-medium text-[#4B5563]">
              Date Basis
            </label>
            <select
              id="report-date-basis"
              name="reportDateBasis"
              value={dateBasis}
              onChange={(e) => onChangeDateBasis(e.target.value as DateBasis)}
              className="mt-1 h-10 w-full rounded-md border border-[#8492A6] bg-white px-2.5 text-base text-[#111827] sm:h-9 sm:text-sm"
            >
              <option value="chequeDate">Cheque Date (Due)</option>
              <option value="issueDate">Issue Date</option>
              <option value="clearedDate">Cleared Date</option>
            </select>
          </div>

          <div>
            <label htmlFor="report-status" className="block text-xs font-medium text-[#4B5563]">
              Status
            </label>
            <select
              id="report-status"
              name="reportStatus"
              value={status}
              onChange={(e) => onChangeStatus(e.target.value as ChequeStatus | 'all')}
              className="mt-1 h-10 w-full rounded-md border border-[#8492A6] bg-white px-2.5 text-base text-[#111827] sm:h-9 sm:text-sm"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="cleared">Cleared</option>
              <option value="bounced">Bounced</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-2">
            <div>
              <label htmlFor="report-from" className="block text-xs font-medium text-[#4B5563]">
                From ({basisLabel})
              </label>
              <input
                id="report-from"
                name="reportFrom"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-[#8492A6] bg-white px-2.5 text-base text-[#111827] tabular-nums sm:h-9 sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="report-to" className="block text-xs font-medium text-[#4B5563]">
                To ({basisLabel})
              </label>
              <input
                id="report-to"
                name="reportTo"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-[#8492A6] bg-white px-2.5 text-base text-[#111827] tabular-nums sm:h-9 sm:text-sm"
              />
            </div>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                onChangeStatus('all');
                onChangeDateBasis('chequeDate');
                setDateFrom('');
                setDateTo('');
              }}
              className="h-10 w-full rounded-md border border-[#8492A6] bg-[#F8F9FA] px-3 text-sm font-medium text-[#4B5563] hover:bg-white hover:text-[#111827] sm:h-9"
            >
              Reset Filters
            </button>
          </div>
        </div>

        {dateRangeReversed && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            <AlertCircle className="size-4 shrink-0" />
            <span>
              Invalid range: From date ({formatDateIN(dateFrom)}) is after To date ({formatDateIN(dateTo)}).
            </span>
          </div>
        )}
      </section>

      {/* Print-Ready VyaparCheque Statement */}
      <article className="print-clean rounded-lg border border-[#CFD8E3] bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.05)] sm:p-6">
        {/* Statement Header */}
        <div className="flex flex-col justify-between gap-2 border-b border-[#DCE3EC] pb-4 sm:flex-row sm:items-end sm:gap-3">
          <div>
            <div className="text-base font-semibold tracking-tight text-[#111827] sm:text-lg">
              VyaparCheque — Cheque Statement
            </div>
            <div className="mt-0.5 text-xs text-[#4B5563]">{scopeLabel}</div>
          </div>
          <div className="text-xs text-[#4B5563] tabular-nums sm:text-right">
            <div>Statement Date: {formatDateIN(todayISO)}</div>
            <div>
              Entries: <span className="font-semibold text-[#111827]">{totals.count}</span>
            </div>
          </div>
        </div>

        {/* Statement Totals */}
        <div className="print-avoid-break mt-4 grid grid-cols-2 gap-3 rounded-md bg-[#F4F7FB] p-3.5 ring-1 ring-inset ring-[#DCE3EC] sm:p-4 md:grid-cols-5">
          <div className="col-span-2 md:col-span-1">
            <div className="text-xs text-[#4B5563]">Total Issued (Active)</div>
            <div className="mt-0.5 break-words text-base font-semibold text-[#111827] tabular-nums">
              {formatINR(totals.issued)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#4B5563]">Cleared</div>
            <div className="mt-0.5 break-words text-base font-semibold text-emerald-800 tabular-nums">
              {formatINR(totals.cleared)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#4B5563]">Pending</div>
            <div className="mt-0.5 break-words text-base font-semibold text-amber-800 tabular-nums">
              {formatINR(totals.pending)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#4B5563]">Bounced</div>
            <div className="mt-0.5 break-words text-base font-semibold text-rose-800 tabular-nums">
              {formatINR(totals.bounced)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#4B5563]">Cancelled</div>
            <div className="mt-0.5 break-words text-base font-semibold text-[#4B5563] tabular-nums">
              {formatINR(totals.cancelled)}
            </div>
          </div>
        </div>

        {/* Monthly Totals */}
        <div className="print-avoid-break mt-6">
          <h2 className="text-sm font-semibold text-[#111827]">
            Monthly Totals (Grouped by {basisLabel})
          </h2>
          {monthlyRows.length === 0 ? (
            <p className="mt-2 text-sm text-[#4B5563]">
              {dateRangeReversed
                ? 'Correct the reversed date range to view statement totals.'
                : 'No cheques match the selected statement filters.'}
            </p>
          ) : (
            <>
              {/* Mobile Cards */}
              <ul role="list" className="no-print mt-2 divide-y divide-[#E5E7EB] rounded-md border border-[#E5E7EB] md:hidden">
                {monthlyRows.map((row) => (
                  <li key={row.monthKey} className="p-3.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-[#111827] tabular-nums">
                        {row.monthLabel}
                      </span>
                      <span className="text-sm font-semibold text-[#111827] tabular-nums">
                        {formatINR(row.totalIssuedAmount)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
                      {row.totalCount} {row.totalCount === 1 ? 'cheque' : 'cheques'}
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2 rounded bg-[#F8F9FA] p-2.5 text-xs tabular-nums">
                      <div>
                        <span className="text-[#4B5563]">Cleared: </span>
                        <span className="font-semibold text-emerald-800">{formatINR(row.clearedAmount)}</span>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">Pending: </span>
                        <span className="font-semibold text-amber-800">{formatINR(row.pendingAmount)}</span>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">Bounced: </span>
                        <span className="font-semibold text-rose-800">{formatINR(row.bouncedAmount)}</span>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">Cancelled: </span>
                        <span className="font-semibold text-[#4B5563]">{formatINR(row.cancelledAmount)}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Tablet/Desktop/Print Table */}
              <div className="mt-2 hidden overflow-x-auto rounded-md border border-[#DCE3EC] md:block print:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#DCE3EC] bg-[#F1F5F9] text-xs font-medium text-[#4B5563]">
                      <th className="py-2 pr-3 pl-4 whitespace-nowrap">Month</th>
                      <th className="px-3 py-2 text-right whitespace-nowrap">Cheques</th>
                      <th className="px-3 py-2 text-right whitespace-nowrap">Total Issued</th>
                      <th className="px-3 py-2 text-right whitespace-nowrap">Cleared</th>
                      <th className="px-3 py-2 text-right whitespace-nowrap">Pending</th>
                      <th className="px-3 py-2 text-right whitespace-nowrap">Bounced</th>
                      <th className="py-2 pr-4 pl-3 text-right whitespace-nowrap">Cancelled</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {monthlyRows.map((row) => (
                      <tr key={row.monthKey}>
                        <td className="py-2.5 pr-3 pl-4 font-medium text-[#111827] tabular-nums whitespace-nowrap">
                          {row.monthLabel}
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#4B5563] tabular-nums">
                          {row.totalCount}
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium text-[#111827] tabular-nums">
                          {formatINR(row.totalIssuedAmount)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-emerald-800 tabular-nums">
                          {formatINR(row.clearedAmount)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-amber-800 tabular-nums">
                          {formatINR(row.pendingAmount)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-rose-800 tabular-nums">
                          {formatINR(row.bouncedAmount)}
                        </td>
                        <td className="py-2.5 pr-4 pl-3 text-right text-[#4B5563] tabular-nums">
                          {formatINR(row.cancelledAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[#E5E7EB] bg-[#F8F9FA] font-semibold">
                      <td className="py-2.5 pr-3 pl-4 text-[#111827]">Grand Total</td>
                      <td className="px-3 py-2.5 text-right text-[#111827] tabular-nums">
                        {totals.count}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#111827] tabular-nums">
                        {formatINR(totals.issued)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-emerald-800 tabular-nums">
                        {formatINR(totals.cleared)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-amber-800 tabular-nums">
                        {formatINR(totals.pending)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-rose-800 tabular-nums">
                        {formatINR(totals.bounced)}
                      </td>
                      <td className="py-2.5 pr-4 pl-3 text-right text-[#4B5563] tabular-nums">
                        {formatINR(totals.cancelled)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Itemized Statement Ledger */}
        <div className="mt-6">
          <h2 className="text-sm font-semibold text-[#111827]">
            Itemized Cheque Ledger
          </h2>
          {filteredCheques.length === 0 ? (
            <p className="mt-2 text-sm text-[#4B5563]">No records to display.</p>
          ) : (
            <>
              {/* Mobile Cards */}
              <ul role="list" className="no-print mt-2 divide-y divide-[#E5E7EB] rounded-md border border-[#E5E7EB] md:hidden">
                {filteredCheques.map((cheque) => {
                  const basisDate = getDateForBasis(cheque, dateBasis);
                  return (
                    <li key={cheque.id}>
                      <button
                        type="button"
                        onClick={() => onViewDetails(cheque)}
                        className="w-full p-3.5 text-left transition-colors hover:bg-[#F8F9FA]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-[#111827]">
                              {cheque.payeeName}
                            </div>
                            <div className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
                              #{cheque.chequeNumber} ·{' '}
                              {basisDate ? formatDateIN(basisDate) : `${basisLabel}: Unknown`}
                            </div>
                          </div>
                          <div className="shrink-0 text-right font-semibold text-[#111827] tabular-nums">
                            {formatINR(cheque.amount)}
                          </div>
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <StatusPill status={cheque.status} />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {/* Tablet/Desktop/Print Table */}
              <div className="mt-2 hidden overflow-x-auto rounded-md border border-[#DCE3EC] md:block print:block">
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[#DCE3EC] bg-[#F1F5F9] text-xs font-medium text-[#4B5563]">
                      <th className="py-2 pr-3 pl-4 whitespace-nowrap">Cheque #</th>
                      <th className="px-3 py-2 whitespace-nowrap">{basisLabel}</th>
                      <th className="px-3 py-2 whitespace-nowrap">Cheque Date</th>
                      <th className="px-3 py-2 whitespace-nowrap">Payee</th>
                      <th className="px-3 py-2 whitespace-nowrap">Status</th>
                      <th className="hidden px-3 py-2 whitespace-nowrap print:table-cell">
                        Invoice / Note
                      </th>
                      <th className="py-2 pr-4 pl-3 text-right whitespace-nowrap">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {filteredCheques.map((cheque) => {
                      const basisDate = getDateForBasis(cheque, dateBasis);
                      return (
                        <tr
                          key={cheque.id}
                          onClick={() => onViewDetails(cheque)}
                          className="cursor-pointer hover:bg-[#F8F9FA]"
                        >
                          <td className="py-2.5 pr-3 pl-4 font-medium text-[#111827] tabular-nums whitespace-nowrap">
                            #{cheque.chequeNumber}
                          </td>
                          <td className="px-3 py-2.5 text-[#111827] tabular-nums whitespace-nowrap">
                            {basisDate ? formatDateIN(basisDate) : 'Unknown'}
                          </td>
                          <td className="px-3 py-2.5 text-[#4B5563] tabular-nums whitespace-nowrap">
                            {formatDateIN(cheque.chequeDate)}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-[#111827]">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onViewDetails(cheque);
                              }}
                              className="text-left hover:text-[#264182]"
                            >
                              {cheque.payeeName}
                            </button>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <StatusPill status={cheque.status} />
                          </td>
                          <td className="hidden px-3 py-2.5 text-xs text-[#4B5563] print:table-cell">
                            {cheque.notes || '—'}
                            {cheque.status === 'bounced' && cheque.bounceReason
                              ? ` [Bounced: ${cheque.bounceReason}]`
                              : ''}
                          </td>
                          <td className="py-2.5 pr-4 pl-3 text-right font-semibold text-[#111827] tabular-nums whitespace-nowrap">
                            {formatINR(cheque.amount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </article>
    </div>
  );
}
