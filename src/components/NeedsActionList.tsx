import { AlertCircle, Ban, CheckCircle2, XCircle } from 'lucide-react';
import type { ActionResult } from '../hooks/useChequeLedger';
import type { ChequeRecord } from '../types/cheque';
import { formatDateIN, formatINR, getTimingStatus } from '../utils/cashflow';
import { TimingPill } from './StatusPill';

interface NeedsActionListProps {
  overdueCheques: ChequeRecord[];
  overdueSummaryCount?: number;
  overdueSummaryAmount?: number;
  isComplete?: boolean;
  totalActiveCount?: number;
  loadedCount?: number;
  isLoadingMore?: boolean;
  onLoadMore?: () => Promise<ActionResult>;
  todayISO: string;
  onMarkCleared: (cheque: ChequeRecord) => void;
  onMarkBounced: (cheque: ChequeRecord) => void;
  onMarkCancelled: (cheque: ChequeRecord) => void;
  onViewDetails: (cheque: ChequeRecord) => void;
}

export function NeedsActionList({
  overdueCheques,
  overdueSummaryCount,
  overdueSummaryAmount,
  isComplete = true,
  totalActiveCount,
  loadedCount,
  isLoadingMore = false,
  onLoadMore,
  todayISO,
  onMarkCleared,
  onMarkBounced,
  onMarkCancelled,
  onViewDetails,
}: NeedsActionListProps) {
  const displayCount = overdueSummaryCount ?? overdueCheques.length;
  const displayTotal =
    overdueSummaryAmount ?? overdueCheques.reduce((sum, c) => sum + c.amount, 0);
  const hasOverdue = displayCount > 0;

  return (
    <section
      aria-labelledby="needs-action-heading"
      className={`overflow-hidden rounded-lg border bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] ${
        hasOverdue ? 'border-[#E7D0A8]' : 'border-[#CFD8E3]'
      }`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-3 sm:px-5 sm:py-3.5 ${
          hasOverdue
            ? 'border-amber-200/80 bg-amber-50/75'
            : 'border-[#DCE3EC] bg-[#F5F8FA]'
        }`}
      >
        <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
          <span
            className={`inline-flex size-8 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${
              hasOverdue
                ? 'bg-amber-100 text-amber-800 ring-amber-300/80'
                : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
            }`}
          >
            <AlertCircle className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 id="needs-action-heading" className="text-base font-semibold text-[#111827]">
              Overdue Pending
            </h2>
            <p className="mt-0.5 hidden text-sm text-[#4B5563] sm:block">
              Cheques past their due date that have not yet been marked cleared, bounced, or cancelled.
            </p>
          </div>
        </div>

        <div
          className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums sm:text-sm ${
            hasOverdue
              ? 'bg-white text-amber-900 ring-1 ring-inset ring-amber-200'
              : 'text-[#4B5563]'
          }`}
        >
          {displayCount} {displayCount === 1 ? 'cheque' : 'cheques'} ·{' '}
          {formatINR(displayTotal)}
        </div>
      </div>

      {overdueCheques.length === 0 ? (
        !isComplete ? (
          <div className="px-4 py-6 text-center text-sm text-[#4B5563] sm:px-5">
            <p className="font-medium text-[#111827]">
              {displayCount > 0
                ? `${displayCount} overdue ${displayCount === 1 ? 'cheque is' : 'cheques are'} in older ledger pages.`
                : `Showing latest ${loadedCount ?? 0} of ${totalActiveCount ?? 0} cheques.`}
            </p>
            <p className="mt-1 text-xs text-[#4B5563]">
              Load remaining ledger rows before treating past-due entries as reconciled.
            </p>
            {onLoadMore && (
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={() => void onLoadMore()}
                className="mt-3 inline-flex h-9 items-center rounded-md border border-[#8492A6] bg-white px-3.5 text-xs font-medium text-[#264182] hover:bg-[#EEF2FA] disabled:opacity-50"
              >
                {isLoadingMore ? 'Loading remaining cheques…' : 'Load remaining cheques'}
              </button>
            )}
          </div>
        ) : (
          <div className="px-4 py-6 text-center text-sm text-[#4B5563] sm:px-5">
            No overdue pending cheques. All past-due entries are reconciled.
          </div>
        )
      ) : (
        <ul role="list" className="divide-y divide-[#DCE3EC]">
          {overdueCheques.map((cheque) => {
            const timing = getTimingStatus(cheque, todayISO);

            return (
              <li
                key={cheque.id}
                onClick={() => onViewDetails(cheque)}
                className="flex cursor-pointer flex-col gap-2.5 px-3.5 py-3 transition-colors hover:bg-[#F8F9FA] sm:px-5 sm:py-3.5 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2 lg:justify-start">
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
                    <span className="shrink-0 text-base font-semibold text-[#111827] tabular-nums lg:hidden">
                      {formatINR(cheque.amount)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#4B5563] tabular-nums">
                    <span>
                      #{cheque.chequeNumber} · {formatDateIN(cheque.chequeDate)}
                    </span>
                    <TimingPill category={timing.category} label={timing.label} />
                  </div>
                </div>

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center justify-between gap-3 lg:justify-end"
                >
                  <span className="hidden text-base font-semibold text-[#111827] tabular-nums lg:inline">
                    {formatINR(cheque.amount)}
                  </span>

                  <div className="grid w-full grid-cols-3 gap-1.5 sm:flex sm:w-auto sm:items-center">
                    <button
                      type="button"
                      onClick={() => onMarkCleared(cheque)}
                      className="inline-flex h-9 items-center justify-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-800 select-none transition-colors hover:bg-emerald-100 sm:h-8"
                    >
                      <CheckCircle2 className="size-3.5 shrink-0" />
                      <span className="truncate">Clear</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onMarkBounced(cheque)}
                      className="inline-flex h-9 items-center justify-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-800 select-none transition-colors hover:bg-rose-100 sm:h-8"
                    >
                      <XCircle className="size-3.5 shrink-0" />
                      <span className="truncate">Bounce</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onMarkCancelled(cheque)}
                      className="inline-flex h-9 items-center justify-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#4B5563] select-none transition-colors hover:bg-[#F8F9FA] hover:text-[#111827] sm:h-8"
                    >
                      <Ban className="size-3.5 shrink-0" />
                      <span className="truncate">Cancel</span>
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
