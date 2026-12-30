import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import type { BankAccount, ChequeRecord, ChequeStatus } from '../types/cheque';
import {
  computeMonthlyReport,
  filterCheques,
  formatDateIN,
  formatINR,
  generateChequesCSV,
  triggerDownload,
} from '../utils/cashflow';
import { StatusPill } from './StatusPill';

interface ReportsViewProps {
  bankAccounts: BankAccount[];
  accountsMap: Map<string, BankAccount>;
  cheques: ChequeRecord[];
  todayISO: string;
}

export function ReportsView({
  bankAccounts,
  accountsMap,
  cheques,
  todayISO,
}: ReportsViewProps) {
  const [status, setStatus] = useState<ChequeStatus | 'all'>('all');
  const [bankAccountId, setBankAccountId] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  const filteredCheques = useMemo(() => {
    return filterCheques(
      cheques,
      {
        search: '',
        status,
        bankAccountId,
        dateFrom,
        dateTo,
        expiringSoonOnly: false,
        overdueOnly: false,
      },
      accountsMap,
      todayISO
    )
      .slice()
      .sort((a, b) => a.chequeDate.localeCompare(b.chequeDate) || a.chequeNumber.localeCompare(b.chequeNumber));
  }, [accountsMap, bankAccountId, cheques, dateFrom, dateTo, status, todayISO]);

  const monthlyRows = useMemo(() => computeMonthlyReport(filteredCheques), [filteredCheques]);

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

  const bankBreakdown = useMemo(() => {
    return bankAccounts.map((account) => {
      const items = filteredCheques.filter((c) => c.bankAccountId === account.id);
      const pending = items.filter((c) => c.status === 'pending').reduce((s, c) => s + c.amount, 0);
      const cleared = items.filter((c) => c.status === 'cleared').reduce((s, c) => s + c.amount, 0);
      const bounced = items.filter((c) => c.status === 'bounced').reduce((s, c) => s + c.amount, 0);
      return {
        account,
        count: items.length,
        pending,
        cleared,
        bounced,
      };
    });
  }, [bankAccounts, filteredCheques]);

  const handleExportCsv = () => {
    const csv = generateChequesCSV(filteredCheques, accountsMap, {
      includeMonthlySummary: true,
    });
    triggerDownload(
      `vyaparcheque-statement-${todayISO}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const handlePrint = () => {
    window.print();
  };

  const scopeLabel = [
    bankAccountId === 'all' ? 'All bank accounts' : accountsMap.get(bankAccountId)?.name ?? bankAccountId,
    status === 'all' ? 'All statuses' : status.charAt(0).toUpperCase() + status.slice(1),
    dateFrom || dateTo
      ? `${dateFrom ? formatDateIN(dateFrom) : 'Start'} – ${dateTo ? formatDateIN(dateTo) : 'Latest'}`
      : 'All dates',
  ].join(' · ');

  return (
    <div className="flex flex-col gap-5">
      {/* Header & Print/Export Actions */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
            Reports &amp; Export
          </h1>
          <p className="mt-0.5 text-sm text-[#4B5563]">
            Filter statement scope, export CSV with monthly totals, or print a clean ledger statement.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredCheques.length === 0}
            onClick={handleExportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-45"
          >
            <Download className="size-4 text-[#4B5563]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            disabled={filteredCheques.length === 0}
            onClick={handlePrint}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#264182] px-3.5 text-sm font-medium text-white hover:bg-[#1E3469] disabled:opacity-45"
          >
            <Printer className="size-4" />
            <span>Print Statement</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <section
        aria-label="Statement filters"
        className="no-print rounded-lg border border-[#E5E7EB] bg-white p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="report-bank" className="block text-xs font-medium text-[#4B5563]">
              Bank Account
            </label>
            <select
              id="report-bank"
              name="reportBank"
              value={bankAccountId}
              onChange={(e) => setBankAccountId(e.target.value)}
              className="mt-1 h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-sm text-[#111827]"
            >
              <option value="all">All banks</option>
              {bankAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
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
              onChange={(e) => setStatus(e.target.value as ChequeStatus | 'all')}
              className="mt-1 h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-sm text-[#111827]"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="cleared">Cleared</option>
              <option value="bounced">Bounced</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div>
            <label htmlFor="report-from" className="block text-xs font-medium text-[#4B5563]">
              Cheque Date From
            </label>
            <input
              id="report-from"
              name="reportFrom"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="mt-1 h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-sm text-[#111827] tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="report-to" className="block text-xs font-medium text-[#4B5563]">
              Cheque Date To
            </label>
            <input
              id="report-to"
              name="reportTo"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="mt-1 h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-sm text-[#111827] tabular-nums"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                setBankAccountId('all');
                setStatus('all');
                setDateFrom('');
                setDateTo('');
              }}
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F8F9FA] px-3 text-sm font-medium text-[#4B5563] hover:bg-white hover:text-[#111827]"
            >
              Reset Statement Filters
            </button>
          </div>
        </div>
      </section>

      {/* Print-Ready VyaparCheque Statement */}
      <article className="print-clean rounded-lg border border-[#E5E7EB] bg-white p-5 sm:p-6">
        {/* Statement Header */}
        <div className="flex flex-col justify-between gap-3 border-b border-[#E5E7EB] pb-4 sm:flex-row sm:items-end">
          <div>
            <div className="text-lg font-semibold tracking-tight text-[#111827]">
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
        <div className="print-avoid-break mt-4 grid grid-cols-2 gap-3 rounded-md bg-[#F8F9FA] p-4 ring-1 ring-inset ring-[#E5E7EB] sm:grid-cols-5">
          <div>
            <div className="text-xs text-[#4B5563]">Total Issued (Active)</div>
            <div className="mt-0.5 text-base font-semibold text-[#111827] tabular-nums">
              {formatINR(totals.issued)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#4B5563]">Cleared</div>
            <div className="mt-0.5 text-base font-semibold text-emerald-800 tabular-nums">
              {formatINR(totals.cleared)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#4B5563]">Pending</div>
            <div className="mt-0.5 text-base font-semibold text-amber-800 tabular-nums">
              {formatINR(totals.pending)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#4B5563]">Bounced</div>
            <div className="mt-0.5 text-base font-semibold text-rose-800 tabular-nums">
              {formatINR(totals.bounced)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#4B5563]">Cancelled</div>
            <div className="mt-0.5 text-base font-semibold text-[#4B5563] tabular-nums">
              {formatINR(totals.cancelled)}
            </div>
          </div>
        </div>

        {/* Monthly Totals */}
        <div className="print-avoid-break mt-6">
          <h2 className="text-sm font-semibold text-[#111827]">Monthly Totals</h2>
          {monthlyRows.length === 0 ? (
            <p className="mt-2 text-sm text-[#4B5563]">
              No cheques match the selected statement filters.
            </p>
          ) : (
            <div className="mt-2 overflow-x-auto rounded-md border border-[#E5E7EB]">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F8F9FA] text-xs font-medium text-[#4B5563]">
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
          )}
        </div>

        {/* Bank Summary */}
        <div className="print-avoid-break mt-6">
          <h2 className="text-sm font-semibold text-[#111827]">Bank Account Breakdown</h2>
          <div className="mt-2 overflow-x-auto rounded-md border border-[#E5E7EB]">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F8F9FA] text-xs font-medium text-[#4B5563]">
                  <th className="py-2 pr-3 pl-4 whitespace-nowrap">Account</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">Cheques</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">Cleared</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">Pending</th>
                  <th className="py-2 pr-4 pl-3 text-right whitespace-nowrap">Bounced</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {bankBreakdown.map((item) => (
                  <tr key={item.account.id}>
                    <td className="py-2.5 pr-3 pl-4 font-medium text-[#111827] whitespace-nowrap">
                      {item.account.name}{' '}
                      <span className="text-xs font-normal text-[#4B5563] tabular-nums">
                        ({item.account.accountMask})
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#4B5563] tabular-nums">
                      {item.count}
                    </td>
                    <td className="px-3 py-2.5 text-right text-emerald-800 tabular-nums">
                      {formatINR(item.cleared)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-amber-800 tabular-nums">
                      {formatINR(item.pending)}
                    </td>
                    <td className="py-2.5 pr-4 pl-3 text-right text-rose-800 tabular-nums">
                      {formatINR(item.bounced)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Itemized Statement Ledger */}
        <div className="mt-6">
          <h2 className="text-sm font-semibold text-[#111827]">Itemized Cheque Ledger</h2>
          {filteredCheques.length === 0 ? (
            <p className="mt-2 text-sm text-[#4B5563]">No records to display.</p>
          ) : (
            <div className="mt-2 overflow-x-auto rounded-md border border-[#E5E7EB]">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F8F9FA] text-xs font-medium text-[#4B5563]">
                    <th className="py-2 pr-3 pl-4 whitespace-nowrap">Cheque #</th>
                    <th className="px-3 py-2 whitespace-nowrap">Cheque Date</th>
                    <th className="px-3 py-2 whitespace-nowrap">Payee</th>
                    <th className="px-3 py-2 whitespace-nowrap">Bank</th>
                    <th className="px-3 py-2 whitespace-nowrap">Status</th>
                    <th className="px-3 py-2 whitespace-nowrap">Invoice / Note</th>
                    <th className="py-2 pr-4 pl-3 text-right whitespace-nowrap">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {filteredCheques.map((cheque) => {
                    const bank = accountsMap.get(cheque.bankAccountId);
                    return (
                      <tr key={cheque.id}>
                        <td className="py-2.5 pr-3 pl-4 font-medium text-[#111827] tabular-nums whitespace-nowrap">
                          #{cheque.chequeNumber}
                        </td>
                        <td className="px-3 py-2.5 text-[#111827] tabular-nums whitespace-nowrap">
                          {formatDateIN(cheque.chequeDate)}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#111827]">
                          {cheque.payeeName}
                        </td>
                        <td className="px-3 py-2.5 text-[#4B5563] whitespace-nowrap">
                          {bank?.name ?? cheque.bankAccountId}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <StatusPill status={cheque.status} />
                        </td>
                        <td className="px-3 py-2.5 text-xs text-[#4B5563]">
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
          )}
        </div>
      </article>
    </div>
  );
}
