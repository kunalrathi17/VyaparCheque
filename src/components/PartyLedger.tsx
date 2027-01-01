import { useMemo, useState } from 'react';
import { ChevronRight, Image as ImageIcon, Pencil, Plus, Search, X } from 'lucide-react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import type { ChequeRecord, PartySummary } from '../types/cheque';
import { computePartyLedgers, formatDateIN, formatINR } from '../utils/cashflow';
import { StatusPill } from './StatusPill';
import { useDialogFocus } from './useDialogFocus';

interface PartyLedgerProps {
  cheques: ChequeRecord[];
  onNewChequeForParty: (payeeName: string) => void;
  onEditCheque: (cheque: ChequeRecord) => void;
  onViewPhoto: (cheque: ChequeRecord) => void;
  onViewDetails: (cheque: ChequeRecord) => void;
}

type PartySortKey = 'pending' | 'issued' | 'bounced' | 'recent' | 'name';

export function PartyLedger({
  cheques,
  onNewChequeForParty,
  onEditCheque,
  onViewPhoto,
  onViewDetails,
}: PartyLedgerProps) {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<PartySortKey>('pending');
  const [activePartyKey, setActivePartyKey] = useState<string | null>(null);
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const parties = useMemo(() => computePartyLedgers(cheques), [cheques]);

  const filteredParties = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = q
      ? parties.filter((p) => p.payeeName.toLowerCase().includes(q))
      : parties.slice();

    matched.sort((a, b) => {
      switch (sortBy) {
        case 'issued':
          return b.totalIssuedAmount - a.totalIssuedAmount;
        case 'bounced':
          return b.bouncedCount - a.bouncedCount || b.bouncedAmount - a.bouncedAmount;
        case 'recent':
          return b.lastChequeDate.localeCompare(a.lastChequeDate);
        case 'name':
          return a.payeeName.localeCompare(b.payeeName);
        case 'pending':
        default:
          return b.pendingAmount - a.pendingAmount || b.totalIssuedAmount - a.totalIssuedAmount;
      }
    });

    return matched;
  }, [parties, search, sortBy]);

  const activeParty: PartySummary | null = useMemo(() => {
    if (!activePartyKey) return null;
    return parties.find((p) => p.partyKey === activePartyKey) ?? null;
  }, [activePartyKey, parties]);

  const drawerRef = useDialogFocus<HTMLElement>({
    open: Boolean(activeParty),
    onClose: () => setActivePartyKey(null),
  });

  return (
    <div className="flex flex-col gap-3.5 sm:gap-5">
      <div className="flex items-center justify-between gap-2 sm:items-end">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
            Party Ledger
          </h1>
          <p className="mt-0.5 hidden text-sm text-[#4B5563] sm:block">
            Vendor-wise cheque summary. Select any party to view their complete cheque history.
          </p>
        </div>
        <div className="shrink-0 text-xs text-[#4B5563] tabular-nums sm:text-sm">
          {parties.length} {parties.length === 1 ? 'party' : 'parties'}
        </div>
      </div>

      {/* Search & Sort Controls */}
      <div className="flex flex-col gap-2.5 rounded-lg border border-[#CFD8E3] bg-[#F8FAFC] p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#4B5563]" />
          <input
            type="search"
            name="partySearch"
            aria-label="Search vendor or party name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vendor or payee…"
            className="h-10 w-full rounded-md border border-[#8492A6] bg-white pr-3 pl-9 text-base text-[#111827] placeholder:text-[#64748B] focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="party-sort-select" className="shrink-0 text-xs font-medium text-[#4B5563]">
            Sort by
          </label>
          <select
            id="party-sort-select"
            name="partySort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as PartySortKey)}
            className="h-10 flex-1 rounded-md border border-[#8492A6] bg-white px-2.5 text-base text-[#111827] focus:border-[#264182] focus:outline-none sm:h-9 sm:flex-none sm:text-sm"
          >
            <option value="pending">Pending exposure (High–Low)</option>
            <option value="issued">Total issued (High–Low)</option>
            <option value="bounced">Bounced count</option>
            <option value="recent">Last cheque date</option>
            <option value="name">Party name (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Party Summary Table (Desktop) & Cards (Mobile) */}
      {filteredParties.length === 0 ? (
        <div className="rounded-lg border border-[#E5E7EB] bg-white px-6 py-10 text-center">
          <p className="text-sm font-medium text-[#111827]">No matching parties</p>
          <p className="mt-1 text-sm text-[#4B5563]">
            Try another party name or record a new cheque.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#CFD8E3] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          {isDesktop ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#DCE3EC] bg-[#F1F5F9] text-xs font-medium text-[#4B5563]">
                  <th className="py-2.5 pr-4 pl-5 whitespace-nowrap">Payee / Party</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Total Issued</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Cleared</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Pending</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Bounced</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Last Cheque Date</th>
                  <th className="py-2.5 pr-5 pl-3 text-right whitespace-nowrap">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {filteredParties.map((party) => (
                  <tr
                    key={party.partyKey}
                    onClick={() => setActivePartyKey(party.partyKey)}
                    className="cursor-pointer hover:bg-[#F8F9FA]"
                  >
                    <td className="py-3.5 pr-4 pl-5">
                      <div className="font-semibold text-[#111827]">{party.payeeName}</div>
                      <div className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
                        {party.totalCount} {party.totalCount === 1 ? 'cheque' : 'cheques'} total
                        {party.cancelledCount > 0 ? ` · ${party.cancelledCount} cancelled` : ''}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right font-medium text-[#111827] tabular-nums whitespace-nowrap">
                      {formatINR(party.totalIssuedAmount)}
                    </td>

                    <td className="px-4 py-3.5 text-right tabular-nums whitespace-nowrap">
                      <div className="font-medium text-emerald-800">
                        {formatINR(party.clearedAmount)}
                      </div>
                      <div className="text-xs text-[#4B5563]">{party.clearedCount} cleared</div>
                    </td>

                    <td className="px-4 py-3.5 text-right tabular-nums whitespace-nowrap">
                      <div
                        className={`font-semibold ${
                          party.pendingAmount > 0 ? 'text-amber-800' : 'text-[#4B5563]'
                        }`}
                      >
                        {formatINR(party.pendingAmount)}
                      </div>
                      <div className="text-xs text-[#4B5563]">{party.pendingCount} pending</div>
                    </td>

                    <td className="px-4 py-3.5 text-right tabular-nums whitespace-nowrap">
                      {party.bouncedCount > 0 ? (
                        <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800 ring-1 ring-inset ring-rose-200">
                          {party.bouncedCount} · {formatINR(party.bouncedAmount)}
                        </span>
                      ) : (
                        <span className="text-xs text-[#4B5563]">0</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right text-[#111827] tabular-nums whitespace-nowrap">
                      {formatDateIN(party.lastChequeDate)}
                    </td>

                    <td className="py-3.5 pr-5 pl-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActivePartyKey(party.partyKey);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white py-1 pr-2 pl-2.5 text-xs font-medium text-[#264182] hover:bg-[#EEF2FA]"
                      >
                        <span>View</span>
                        <ChevronRight className="size-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          ) : (
          <ul role="list" className="divide-y divide-[#DCE3EC]">
            {filteredParties.map((party) => (
              <li key={party.partyKey} className="p-3.5 sm:p-4">
                <button
                  type="button"
                  onClick={() => setActivePartyKey(party.partyKey)}
                  className="w-full text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#111827]">{party.payeeName}</div>
                      <div className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
                        Last cheque {formatDateIN(party.lastChequeDate)} · {party.totalCount}{' '}
                        {party.totalCount === 1 ? 'cheque' : 'cheques'}
                      </div>
                    </div>
                    <ChevronRight className="mt-1 size-4 shrink-0 text-[#4B5563]" />
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-md bg-[#F8F9FA] p-3 text-xs ring-1 ring-inset ring-[#E5E7EB] tabular-nums sm:grid-cols-3">
                    <div className="col-span-2 min-w-0 sm:col-span-1">
                      <div className="text-[#4B5563]">Issued</div>
                      <div className="mt-0.5 truncate text-sm font-semibold text-[#111827] sm:text-xs">
                        {formatINR(party.totalIssuedAmount)}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[#4B5563]">Cleared</div>
                      <div className="mt-0.5 truncate text-sm font-semibold text-emerald-800 sm:text-xs">
                        {formatINR(party.clearedAmount)}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[#4B5563]">Pending</div>
                      <div className="mt-0.5 truncate text-sm font-semibold text-amber-800 sm:text-xs">
                        {formatINR(party.pendingAmount)}
                      </div>
                    </div>
                  </div>

                  {party.bouncedCount > 0 && (
                    <div className="mt-2">
                      <span className="inline-flex rounded-md bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800 ring-1 ring-inset ring-rose-200 tabular-nums">
                        {party.bouncedCount} bounced ({formatINR(party.bouncedAmount)})
                      </span>
                    </div>
                  )}
                </button>
              </li>
            ))}
          </ul>
          )}
        </div>
      )}

      {/* Party History Drawer */}
      {activeParty && (
        <div className="no-print fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[#111827]/30"
            aria-hidden="true"
            onClick={() => setActivePartyKey(null)}
          />

          <aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="party-drawer-title"
            tabIndex={-1}
            className="relative z-10 flex h-dvh w-full max-w-xl flex-col border-l border-[#CFD8E3] bg-white pb-[env(safe-area-inset-bottom)] outline-none"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <h2 id="party-drawer-title" className="truncate text-base font-semibold text-[#111827]">
                  {activeParty.payeeName}
                </h2>
                <p className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
                  {activeParty.totalCount}{' '}
                  {activeParty.totalCount === 1 ? 'cheque' : 'cheques'} recorded · Last cheque{' '}
                  {formatDateIN(activeParty.lastChequeDate)}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const name = activeParty.payeeName;
                    setActivePartyKey(null);
                    onNewChequeForParty(name);
                  }}
                  className="inline-flex h-9 items-center gap-1 rounded-md bg-[#264182] px-3 text-sm font-medium text-white hover:bg-[#1E3469] sm:h-8 sm:px-2.5 sm:text-xs"
                >
                  <Plus className="size-4 sm:size-3.5" />
                  <span>New Cheque</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActivePartyKey(null)}
                  aria-label="Close party history"
                  className="relative rounded-md p-2 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] sm:p-1.5"
                >
                  <span
                    className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
                    aria-hidden="true"
                  />
                  <X className="size-5" />
                </button>
              </div>
            </div>

            {/* Party Summary Bar */}
            <div className="grid grid-cols-2 gap-3 border-b border-[#E5E7EB] bg-[#F8F9FA] px-4 py-3 sm:grid-cols-4 sm:px-5">
              <div>
                <div className="text-xs text-[#4B5563]">Total Issued</div>
                <div className="mt-0.5 text-sm font-semibold text-[#111827] tabular-nums">
                  {formatINR(activeParty.totalIssuedAmount)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#4B5563]">Cleared</div>
                <div className="mt-0.5 text-sm font-semibold text-emerald-800 tabular-nums">
                  {formatINR(activeParty.clearedAmount)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#4B5563]">Pending</div>
                <div className="mt-0.5 text-sm font-semibold text-amber-800 tabular-nums">
                  {formatINR(activeParty.pendingAmount)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#4B5563]">Bounced</div>
                <div className="mt-0.5 text-sm font-semibold text-rose-800 tabular-nums">
                  {activeParty.bouncedCount} ({formatINR(activeParty.bouncedAmount)})
                </div>
              </div>
            </div>

            {/* Chronological Cheque List */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
              <ul role="list" className="divide-y divide-[#E5E7EB] rounded-md border border-[#E5E7EB]">
                {activeParty.cheques.map((cheque) => {
                  return (
                    <li
                      key={cheque.id}
                      onClick={() => {
                        setActivePartyKey(null);
                        onViewDetails(cheque);
                      }}
                      className="cursor-pointer px-3.5 py-3 transition-colors hover:bg-[#F8F9FA] sm:px-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActivePartyKey(null);
                                onViewDetails(cheque);
                              }}
                              className="font-semibold text-[#111827] tabular-nums hover:text-[#264182]"
                            >
                              #{cheque.chequeNumber}
                            </button>
                            <StatusPill status={cheque.status} />
                          </div>
                          <div className="mt-1 text-xs text-[#4B5563] tabular-nums">
                            Due {formatDateIN(cheque.chequeDate)}
                            {cheque.clearedDate
                              ? ` · Cleared ${formatDateIN(cheque.clearedDate)}`
                              : ''}
                          </div>
                        </div>

                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex shrink-0 flex-col items-end gap-1.5"
                        >
                          <span className="text-sm font-semibold text-[#111827] tabular-nums">
                            {formatINR(cheque.amount)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {(cheque.hasPhoto || cheque.photoDataUrl) && (
                              <button
                                type="button"
                                onClick={() => onViewPhoto(cheque)}
                                title="View Photo"
                                className="relative rounded-md border border-[#E5E7EB] p-1.5 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] sm:p-1"
                              >
                                <span
                                  className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,2.75rem)] -translate-1/2"
                                  aria-hidden="true"
                                />
                                <ImageIcon className="size-4 sm:size-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setActivePartyKey(null);
                                onEditCheque(cheque);
                              }}
                              title="Edit Cheque"
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E5E7EB] px-2.5 text-xs font-medium text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] sm:h-auto sm:px-2 sm:py-1"
                            >
                              <Pencil className="size-3" />
                              <span>Edit</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
