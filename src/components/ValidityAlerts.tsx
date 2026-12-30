import { useMemo } from 'react';
import { Ban, CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import type { BankAccount, ChequeRecord } from '../types/cheque';
import {
  diffDaysISO,
  formatDateIN,
  formatINR,
  getChequeValidityInfo,
} from '../utils/cashflow';
import { ExpiryWarningPill, StatusPill } from './StatusPill';

interface ValidityAlertsProps {
  cheques: ChequeRecord[];
  accountsMap: Map<string, BankAccount>;
  todayISO: string;
  onMarkCleared: (cheque: ChequeRecord) => void;
  onMarkCancelled: (cheque: ChequeRecord) => void;
  onReissue: (cheque: ChequeRecord) => void;
  onEdit: (cheque: ChequeRecord) => void;
}

export function ValidityAlerts({
  cheques,
  accountsMap,
  todayISO,
  onMarkCleared,
  onMarkCancelled,
  onReissue,
  onEdit,
}: ValidityAlertsProps) {
  const chequesById = useMemo(() => new Map(cheques.map((c) => [c.id, c])), [cheques]);

  const { expiredPending, expiringSoonPending, watchPending, bouncedList } = useMemo(() => {
    const expired: Array<{ cheque: ChequeRecord; ageDays: number; label: string }> = [];
    const expiring: Array<{ cheque: ChequeRecord; ageDays: number; label: string }> = [];
    const watch: Array<{ cheque: ChequeRecord; ageDays: number; label: string }> = [];
    const bounced: ChequeRecord[] = [];

    for (const cheque of cheques) {
      if (cheque.status === 'pending') {
        const info = getChequeValidityInfo(cheque, todayISO);
        if (info.state === 'expired') {
          expired.push({ cheque, ageDays: info.ageDays, label: info.label });
        } else if (info.state === 'expiring_soon') {
          expiring.push({ cheque, ageDays: info.ageDays, label: info.label });
        } else if (info.state === 'watch') {
          watch.push({ cheque, ageDays: info.ageDays, label: info.label });
        }
      } else if (cheque.status === 'bounced') {
        bounced.push(cheque);
      }
    }

    expired.sort((a, b) => b.ageDays - a.ageDays);
    expiring.sort((a, b) => b.ageDays - a.ageDays);
    watch.sort((a, b) => b.ageDays - a.ageDays);
    bounced.sort((a, b) => (b.bounceDate || b.chequeDate).localeCompare(a.bounceDate || a.chequeDate));

    return {
      expiredPending: expired,
      expiringSoonPending: expiring,
      watchPending: watch,
      bouncedList: bounced,
    };
  }, [cheques, todayISO]);

  const expiredTotal = expiredPending.reduce((s, x) => s + x.cheque.amount, 0);
  const expiringTotal = expiringSoonPending.reduce((s, x) => s + x.cheque.amount, 0);
  const watchTotal = watchPending.reduce((s, x) => s + x.cheque.amount, 0);
  const bouncedTotal = bouncedList.reduce((s, x) => s + x.amount, 0);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
          3-Month Validity &amp; Alerts
        </h1>
        <p className="mt-0.5 text-sm text-[#4B5563]">
          Indian cheques expire 3 months (90 days) from the Cheque Date. Monitor ageing pending
          cheques and bounced returns needing re-issue.
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 divide-y divide-[#E5E7EB] overflow-hidden rounded-lg border border-[#E5E7EB] bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="px-4 py-3.5">
          <div className="text-xs font-medium text-[#4B5563]">Expired (90+ days)</div>
          <div className="mt-1 text-xl font-semibold text-orange-800 tabular-nums">
            {expiredPending.length} {expiredPending.length === 1 ? 'cheque' : 'cheques'}
          </div>
          <div className="mt-0.5 text-xs text-[#4B5563] tabular-nums">{formatINR(expiredTotal)}</div>
        </div>

        <div className="px-4 py-3.5">
          <div className="text-xs font-medium text-[#4B5563]">Expiring Soon (75–89 days)</div>
          <div className="mt-1 text-xl font-semibold text-orange-800 tabular-nums">
            {expiringSoonPending.length}{' '}
            {expiringSoonPending.length === 1 ? 'cheque' : 'cheques'}
          </div>
          <div className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
            {formatINR(expiringTotal)}
          </div>
        </div>

        <div className="border-t border-[#E5E7EB] px-4 py-3.5 lg:border-t-0">
          <div className="text-xs font-medium text-[#4B5563]">Watch Window (60–74 days)</div>
          <div className="mt-1 text-xl font-semibold text-[#111827] tabular-nums">
            {watchPending.length} {watchPending.length === 1 ? 'cheque' : 'cheques'}
          </div>
          <div className="mt-0.5 text-xs text-[#4B5563] tabular-nums">{formatINR(watchTotal)}</div>
        </div>

        <div className="border-t border-[#E5E7EB] px-4 py-3.5 lg:border-t-0">
          <div className="text-xs font-medium text-[#4B5563]">Bounced Re-issue Queue</div>
          <div className="mt-1 text-xl font-semibold text-rose-800 tabular-nums">
            {bouncedList.length} {bouncedList.length === 1 ? 'cheque' : 'cheques'}
          </div>
          <div className="mt-0.5 text-xs text-[#4B5563] tabular-nums">{formatINR(bouncedTotal)}</div>
        </div>
      </div>

      {/* Urgent: Expired & Expiring Soon (75-90+ days) */}
      <section
        aria-labelledby="validity-urgent-heading"
        className="rounded-lg border border-[#E5E7EB] bg-white"
      >
        <div className="flex items-start gap-2.5 border-b border-[#E5E7EB] px-4 py-4 sm:px-5">
          <Clock className="mt-0.5 size-4.5 shrink-0 text-orange-700" />
          <div>
            <h2 id="validity-urgent-heading" className="text-base font-semibold text-[#111827]">
              Validity Warning &amp; Expired Cheques (75–90+ Days)
            </h2>
            <p className="mt-0.5 text-sm text-[#4B5563]">
              Confirm presentation with the payee or cancel and re-issue a fresh cheque leaf.
            </p>
          </div>
        </div>

        {expiredPending.length === 0 && expiringSoonPending.length === 0 ? (
          <div className="px-4 py-6 text-center text-sm text-[#4B5563] sm:px-5">
            No pending cheques are in the 75–90+ day expiry window.
          </div>
        ) : (
          <ul role="list" className="divide-y divide-[#E5E7EB]">
            {[...expiredPending, ...expiringSoonPending].map(({ cheque, ageDays, label }) => {
              const bank = accountsMap.get(cheque.bankAccountId);
              return (
                <li
                  key={cheque.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#111827]">{cheque.payeeName}</span>
                      <ExpiryWarningPill label={label} />
                      <span className="text-xs text-[#4B5563] tabular-nums">
                        Age: {ageDays} days
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4B5563] tabular-nums">
                      <span>Cheque #{cheque.chequeNumber}</span>
                      <span>{bank?.name ?? cheque.bankAccountId}</span>
                      <span>Cheque Date: {formatDateIN(cheque.chequeDate)}</span>
                      {cheque.notes && <span>· {cheque.notes}</span>}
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
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="size-3.5" />
                        <span>Mark Cleared</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onReissue(cheque)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[#C7D2FE] bg-[#EEF2FA] px-2.5 text-xs font-medium text-[#264182] hover:bg-[#E0E7F7]"
                      >
                        <RefreshCw className="size-3.5" />
                        <span>Re-issue</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onMarkCancelled(cheque)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
                      >
                        <Ban className="size-3.5" />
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

      {/* Bounced Cheques Needing Re-issue Follow-up */}
      <section
        aria-labelledby="bounced-followup-heading"
        className="rounded-lg border border-[#E5E7EB] bg-white"
      >
        <div className="flex items-start gap-2.5 border-b border-[#E5E7EB] px-4 py-4 sm:px-5">
          <XCircle className="mt-0.5 size-4.5 shrink-0 text-rose-700" />
          <div>
            <h2 id="bounced-followup-heading" className="text-base font-semibold text-[#111827]">
              Bounced Cheques Needing Follow-up
            </h2>
            <p className="mt-0.5 text-sm text-[#4B5563]">
              Track return reasons and issue replacement cheques or settle via NEFT/RTGS.
            </p>
          </div>
        </div>

        {bouncedList.length === 0 ? (
          <div className="px-4 py-6 text-center text-sm text-[#4B5563] sm:px-5">
            No bounced cheques pending follow-up.
          </div>
        ) : (
          <ul role="list" className="divide-y divide-[#E5E7EB]">
            {bouncedList.map((cheque) => {
              const bank = accountsMap.get(cheque.bankAccountId);
              const bounceRefDate = cheque.bounceDate || cheque.chequeDate;
              const daysSinceBounce = Math.max(0, diffDaysISO(bounceRefDate, todayISO));
              const replacement = cheque.replacedByChequeId
                ? chequesById.get(cheque.replacedByChequeId)
                : undefined;

              return (
                <li
                  key={cheque.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#111827]">{cheque.payeeName}</span>
                      <StatusPill status="bounced" />
                      {cheque.bounceReason && (
                        <span className="rounded-md bg-[#F8F9FA] px-2 py-0.5 text-xs font-medium text-rose-800 ring-1 ring-inset ring-[#E5E7EB]">
                          {cheque.bounceReason}
                        </span>
                      )}
                      {replacement && (
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200 tabular-nums">
                          Replaced by #{replacement.chequeNumber}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4B5563] tabular-nums">
                      <span>Cheque #{cheque.chequeNumber}</span>
                      <span>{bank?.name ?? cheque.bankAccountId}</span>
                      <span>
                        Bounced {formatDateIN(bounceRefDate)} ({daysSinceBounce}d ago)
                      </span>
                      {cheque.notes && <span>· {cheque.notes}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
                    <span className="text-base font-semibold text-[#111827] tabular-nums">
                      {formatINR(cheque.amount)}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!replacement && (
                        <button
                          type="button"
                          onClick={() => onReissue(cheque)}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-[#264182] px-2.5 text-xs font-medium text-white hover:bg-[#1E3469]"
                        >
                          <RefreshCw className="size-3.5" />
                          <span>Issue Replacement</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEdit(cheque)}
                        className="h-8 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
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
      </section>

      {/* Optional Watch Window (60-74 days) */}
      {watchPending.length > 0 && (
        <section
          aria-labelledby="watch-window-heading"
          className="rounded-lg border border-[#E5E7EB] bg-white"
        >
          <div className="border-b border-[#E5E7EB] px-4 py-3.5 sm:px-5">
            <h2 id="watch-window-heading" className="text-sm font-semibold text-[#111827]">
              Early Watch Window (60–74 Days)
            </h2>
          </div>
          <ul role="list" className="divide-y divide-[#E5E7EB]">
            {watchPending.map(({ cheque, label }) => {
              const bank = accountsMap.get(cheque.bankAccountId);
              return (
                <li
                  key={cheque.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[#111827]">{cheque.payeeName}</div>
                    <div className="text-xs text-[#4B5563] tabular-nums">
                      #{cheque.chequeNumber} · {bank?.name ?? cheque.bankAccountId} ·{' '}
                      {formatDateIN(cheque.chequeDate)} · {label}
                    </div>
                  </div>
                  <div className="font-semibold text-[#111827] tabular-nums">
                    {formatINR(cheque.amount)}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
