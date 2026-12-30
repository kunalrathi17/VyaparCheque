import { useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import type { TotalCoverageSummary } from '../types/cheque';
import { formatINR, formatSignedVarianceINR } from '../utils/cashflow';

interface BankCoverageCardProps {
  coverage: TotalCoverageSummary;
  onUpdateBalance: (bankAccountId: string, balance: number) => Promise<boolean>;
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

export function BankCoverageCard({ coverage, onUpdateBalance }: BankCoverageCardProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const startEdit = (accountId: string, currentBalance: number) => {
    setEditingId(accountId);
    setDraftValue(String(currentBalance));
    setEditError(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraftValue('');
    setEditError(null);
  };

  const commitEdit = async (accountId: string) => {
    const cleaned = draftValue.replace(/,/g, '').trim();
    const numeric = Number(cleaned);
    if (cleaned === '' || !Number.isFinite(numeric) || numeric < 0) {
      setEditError('Enter a valid non-negative balance (₹0 or above).');
      return;
    }
    setIsSaving(true);
    const ok = await onUpdateBalance(accountId, numeric);
    setIsSaving(false);
    if (ok) {
      setEditingId(null);
      setEditError(null);
    }
  };

  return (
    <section
      aria-labelledby="bank-coverage-heading"
      className="rounded-lg border border-[#E5E7EB] bg-white"
    >
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <h2 id="bank-coverage-heading" className="text-base font-semibold text-[#111827]">
            Bank Balance Coverage
          </h2>
          <p className="mt-0.5 text-sm text-[#4B5563]">
            Click any bank balance to update available funds and check 3-day and 7-day cheque coverage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-md bg-[#F8F9FA] px-2.5 py-1.5 text-xs text-[#4B5563] ring-1 ring-inset ring-[#E5E7EB]">
            <span>Total Balance: </span>
            <span className="font-semibold text-[#111827] tabular-nums">
              {formatINR(coverage.totalBalance)}
            </span>
          </div>
          <VariancePill variance={coverage.sevenDayVariance} />
        </div>
      </div>

      {editError && (
        <div
          role="alert"
          className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-800 sm:px-5"
        >
          {editError}
        </div>
      )}

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E5E7EB] bg-[#F8F9FA] text-xs font-medium text-[#4B5563]">
              <th className="py-2.5 pr-4 pl-5 whitespace-nowrap">Account</th>
              <th className="px-4 py-2.5 text-right whitespace-nowrap">Current Balance</th>
              <th className="px-4 py-2.5 text-right whitespace-nowrap">3-Day Cheques</th>
              <th className="px-4 py-2.5 text-right whitespace-nowrap">3-Day Coverage</th>
              <th className="px-4 py-2.5 text-right whitespace-nowrap">7-Day Cheques</th>
              <th className="py-2.5 pr-5 pl-4 text-right whitespace-nowrap">7-Day Coverage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {coverage.accounts.map((row) => {
              const isEditing = editingId === row.account.id;
              return (
                <tr key={row.account.id} className="hover:bg-[#F8F9FA]/60">
                  <td className="py-3.5 pr-4 pl-5 align-middle">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#111827]">{row.account.name}</span>
                      <span className="rounded bg-[#F8F9FA] px-1.5 py-0.5 text-[11px] font-medium text-[#4B5563] ring-1 ring-inset ring-[#E5E7EB]">
                        {row.account.accountType === 'od' ? 'OD' : 'CA'}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-[#4B5563] tabular-nums">
                      <span>{row.account.accountMask}</span>
                      {row.overdueCount > 0 && (
                        <span className="text-rose-700">
                          · {formatINR(row.overdueCommitment)} overdue ({row.overdueCount})
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-4 py-3.5 text-right align-middle">
                    {isEditing ? (
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <label htmlFor={`bal-${row.account.id}`} className="sr-only">
                          Current balance for {row.account.name}
                        </label>
                        <input
                          id={`bal-${row.account.id}`}
                          name={`balance-${row.account.id}`}
                          type="number"
                          min="0"
                          step="1"
                          autoFocus
                          value={draftValue}
                          onChange={(e) => setDraftValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void commitEdit(row.account.id);
                            } else if (e.key === 'Escape') {
                              cancelEdit();
                            }
                          }}
                          className="w-32 rounded-md border border-[#264182] bg-white px-2.5 py-1 text-right text-sm font-medium text-[#111827] tabular-nums focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void commitEdit(row.account.id)}
                          aria-label={`Save balance for ${row.account.name}`}
                          className="rounded-md bg-[#264182] p-1.5 text-white hover:bg-[#1E3469] disabled:opacity-50"
                        >
                          <Check className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={cancelEdit}
                          aria-label="Cancel balance edit"
                          className="rounded-md border border-[#E5E7EB] bg-white p-1.5 text-[#4B5563] hover:bg-[#F8F9FA]"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startEdit(row.account.id, row.account.currentBalance)}
                        className="group inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-right font-semibold text-[#111827] tabular-nums hover:bg-[#EEF2FA] hover:text-[#264182] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182]"
                        title="Click to edit bank balance"
                      >
                        <span>{formatINR(row.account.currentBalance)}</span>
                        <Pencil className="size-3.5 text-[#4B5563] opacity-70 group-hover:text-[#264182] group-hover:opacity-100" />
                      </button>
                    )}
                  </td>

                  <td className="px-4 py-3.5 text-right align-middle tabular-nums">
                    <div className="font-medium text-[#111827]">
                      {formatINR(row.threeDayCommitment)}
                    </div>
                    <div className="text-xs text-[#4B5563]">
                      {row.threeDayCount} {row.threeDayCount === 1 ? 'cheque' : 'cheques'}
                    </div>
                  </td>

                  <td className="px-4 py-3.5 text-right align-middle">
                    <VariancePill variance={row.threeDayVariance} />
                  </td>

                  <td className="px-4 py-3.5 text-right align-middle tabular-nums">
                    <div className="font-medium text-[#111827]">
                      {formatINR(row.sevenDayCommitment)}
                    </div>
                    <div className="text-xs text-[#4B5563]">
                      {row.sevenDayCount} {row.sevenDayCount === 1 ? 'cheque' : 'cheques'}
                    </div>
                  </td>

                  <td className="py-3.5 pr-5 pl-4 text-right align-middle">
                    <VariancePill variance={row.sevenDayVariance} />
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-[#E5E7EB] bg-[#F8F9FA] font-medium">
              <td className="py-3 pr-4 pl-5 text-sm font-semibold text-[#111827]">
                All Accounts Total
              </td>
              <td className="px-4 py-3 text-right font-semibold text-[#111827] tabular-nums">
                {formatINR(coverage.totalBalance)}
              </td>
              <td className="px-4 py-3 text-right text-sm text-[#111827] tabular-nums">
                {formatINR(coverage.threeDayCommitment)}
              </td>
              <td className="px-4 py-3 text-right">
                <VariancePill variance={coverage.threeDayVariance} />
              </td>
              <td className="px-4 py-3 text-right text-sm text-[#111827] tabular-nums">
                {formatINR(coverage.sevenDayCommitment)}
              </td>
              <td className="py-3 pr-5 pl-4 text-right">
                <VariancePill variance={coverage.sevenDayVariance} />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="divide-y divide-[#E5E7EB] md:hidden">
        {coverage.accounts.map((row) => {
          const isEditing = editingId === row.account.id;
          return (
            <div key={row.account.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#111827]">{row.account.name}</span>
                    <span className="rounded bg-[#F8F9FA] px-1.5 py-0.5 text-xs font-medium text-[#4B5563] ring-1 ring-inset ring-[#E5E7EB]">
                      {row.account.accountType === 'od' ? 'OD' : 'CA'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
                    {row.account.accountMask}
                  </div>
                </div>

                {isEditing ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      autoFocus
                      aria-label={`Current balance for ${row.account.name}`}
                      value={draftValue}
                      onChange={(e) => setDraftValue(e.target.value)}
                      className="w-28 rounded-md border border-[#264182] bg-white px-2 py-1.5 text-right text-base font-medium text-[#111827] tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void commitEdit(row.account.id)}
                      aria-label="Save balance"
                      className="rounded-md bg-[#264182] p-2 text-white"
                    >
                      <Check className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      aria-label="Cancel edit"
                      className="rounded-md border border-[#E5E7EB] p-2 text-[#4B5563]"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => startEdit(row.account.id, row.account.currentBalance)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-[#F8F9FA] px-2.5 py-1.5 text-sm font-semibold text-[#111827] tabular-nums"
                  >
                    <span>{formatINR(row.account.currentBalance)}</span>
                    <Pencil className="size-3.5 text-[#4B5563]" />
                  </button>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 rounded-md bg-[#F8F9FA] p-3 ring-1 ring-inset ring-[#E5E7EB]">
                <div>
                  <div className="text-xs text-[#4B5563]">3-Day Outflow</div>
                  <div className="mt-0.5 text-sm font-semibold text-[#111827] tabular-nums">
                    {formatINR(row.threeDayCommitment)}
                  </div>
                  <div className="mt-1.5">
                    <VariancePill variance={row.threeDayVariance} />
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#4B5563]">7-Day Outflow</div>
                  <div className="mt-0.5 text-sm font-semibold text-[#111827] tabular-nums">
                    {formatINR(row.sevenDayCommitment)}
                  </div>
                  <div className="mt-1.5">
                    <VariancePill variance={row.sevenDayVariance} />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
