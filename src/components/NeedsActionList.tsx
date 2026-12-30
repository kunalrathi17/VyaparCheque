import { AlertCircle, Ban, CheckCircle2, XCircle } from 'lucide-react';
import type { BankAccount, ChequeRecord } from '../types/cheque';
import { formatDateIN, formatINR, getChequeValidityInfo, getTimingStatus } from '../utils/cashflow';
import { ExpiryWarningPill, TimingPill } from './StatusPill';

interface NeedsActionListProps {
  overdueCheques: ChequeRecord[];
  accountsMap: Map<string, BankAccount>;
  todayISO: string;
  onMarkCleared: (cheque: ChequeRecord) => void;
  onMarkBounced: (cheque: ChequeRecord) => void;
  onMarkCancelled: (cheque: ChequeRecord) => void;
}

export function NeedsActionList({
  overdueCheques,
  accountsMap,
  todayISO,
  onMarkCleared,
  onMarkBounced,
  onMarkCancelled,
}: NeedsActionListProps) {
  const totalOverdue = overdueCheques.reduce((sum, c) => sum + c.amount, 0);

  return (
    <section
      aria-labelledby="needs-action-heading"
      className="rounded-lg border border-[#E5E7EB] bg-white"
    >
      <div className="flex flex-col gap-2 border-b border-[#E5E7EB] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="mt-0.5 size-4.5 shrink-0 text-amber-700" />
          <div>
            <h2 id="needs-action-heading" className="text-base font-semibold text-[#111827]">
              Needs Action — Overdue Pending Cheques
            </h2>
            <p className="mt-0.5 text-sm text-[#4B5563]">
              Cheques past their due date that have not yet been marked cleared, bounced, or cancelled.
            </p>
          </div>
        </div>

        <div className="text-sm font-medium text-[#111827] tabular-nums">
          {overdueCheques.length} {overdueCheques.length === 1 ? 'cheque' : 'cheques'} ·{' '}
          {formatINR(totalOverdue)}
        </div>
      </div>

      {overdueCheques.length === 0 ? (
        <div className="px-4 py-6 text-center text-sm text-[#4B5563] sm:px-5">
          No overdue pending cheques. All past-due entries are reconciled.
        </div>
      ) : (
        <ul role="list" className="divide-y divide-[#E5E7EB]">
          {overdueCheques.map((cheque) => {
            const bank = accountsMap.get(cheque.bankAccountId);
            const timing = getTimingStatus(cheque, todayISO);
            const validity = getChequeValidityInfo(cheque, todayISO);

            return (
              <li
                key={cheque.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#111827]">{cheque.payeeName}</span>
                    <TimingPill category={timing.category} label={timing.label} />
                    {(validity.state === 'expiring_soon' || validity.state === 'expired') && (
                      <ExpiryWarningPill label={validity.label} />
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4B5563] tabular-nums">
                    <span>Cheque #{cheque.chequeNumber}</span>
                    <span>{bank?.name ?? cheque.bankAccountId}</span>
                    <span>Due {formatDateIN(cheque.chequeDate)}</span>
                    {cheque.notes && <span className="truncate text-[#4B5563]">{cheque.notes}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
                  <span className="text-base font-semibold text-[#111827] tabular-nums">
                    {formatINR(cheque.amount)}
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onMarkCleared(cheque)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-800 select-none transition-colors hover:bg-emerald-100"
                    >
                      <CheckCircle2 className="size-3.5 shrink-0" />
                      <span>Mark Cleared</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onMarkBounced(cheque)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-800 select-none transition-colors hover:bg-rose-100"
                    >
                      <XCircle className="size-3.5 shrink-0" />
                      <span>Mark Bounced</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onMarkCancelled(cheque)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#4B5563] select-none transition-colors hover:bg-[#F8F9FA] hover:text-[#111827]"
                    >
                      <Ban className="size-3.5 shrink-0" />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
