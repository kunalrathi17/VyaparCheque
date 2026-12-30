import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { BankAccount, ChequeFilterState, ChequeRecord, ChequeStatus } from '../types/cheque';
import {
  filterCheques,
  formatDateIN,
  formatINR,
  generateChequesCSV,
  getChequeValidityInfo,
  getTimingStatus,
  triggerDownload,
} from '../utils/cashflow';
import { ExpiryWarningPill, StatusPill, TimingPill } from './StatusPill';

interface ChequeRegisterProps {
  bankAccounts: BankAccount[];
  accountsMap: Map<string, BankAccount>;
  cheques: ChequeRecord[];
  todayISO: string;
  filters: ChequeFilterState;
  onChangeFilters: (next: ChequeFilterState) => void;
  onResetFilters: () => void;
  onOpenNew: () => void;
  onEdit: (cheque: ChequeRecord) => void;
  onDuplicate: (cheque: ChequeRecord) => void;
  onViewPhoto: (cheque: ChequeRecord) => void;
  onMarkCleared: (cheque: ChequeRecord) => void;
  onMarkBounced: (cheque: ChequeRecord) => void;
  onMarkClearedBulk: (ids: string[]) => Promise<void>;
  onDelete: (cheque: ChequeRecord) => Promise<void>;
}

export function ChequeRegister({
  bankAccounts,
  accountsMap,
  cheques,
  todayISO,
  filters,
  onChangeFilters,
  onResetFilters,
  onOpenNew,
  onEdit,
  onDuplicate,
  onViewPhoto,
  onMarkCleared,
  onMarkBounced,
  onMarkClearedBulk,
  onDelete,
}: ChequeRegisterProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const headerCheckboxRef = useRef<HTMLInputElement>(null);

  const filteredCheques = useMemo(() => {
    return filterCheques(cheques, filters, accountsMap, todayISO)
      .slice()
      .sort((a, b) => b.chequeDate.localeCompare(a.chequeDate) || b.chequeNumber.localeCompare(a.chequeNumber));
  }, [accountsMap, cheques, filters, todayISO]);

  // Keep selectedIds pruned to visible filtered rows so bulk actions stay exact
  const visibleSelectedIds = useMemo(() => {
    const visibleSet = new Set(filteredCheques.map((c) => c.id));
    return Array.from(selectedIds).filter((id) => visibleSet.has(id));
  }, [filteredCheques, selectedIds]);

  const allSelected =
    filteredCheques.length > 0 && visibleSelectedIds.length === filteredCheques.length;
  const someSelected =
    visibleSelectedIds.length > 0 && visibleSelectedIds.length < filteredCheques.length;

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  const selectedCheques = useMemo(() => {
    const idSet = new Set(visibleSelectedIds);
    return filteredCheques.filter((c) => idSet.has(c.id));
  }, [filteredCheques, visibleSelectedIds]);

  const selectedPendingIds = useMemo(
    () => selectedCheques.filter((c) => c.status === 'pending').map((c) => c.id),
    [selectedCheques]
  );

  const selectedTotalAmount = useMemo(
    () => selectedCheques.reduce((sum, c) => sum + c.amount, 0),
    [selectedCheques]
  );

  const filteredTotalAmount = useMemo(
    () => filteredCheques.reduce((sum, c) => sum + c.amount, 0),
    [filteredCheques]
  );

  const hasActiveFilter =
    filters.search !== '' ||
    filters.status !== 'all' ||
    filters.bankAccountId !== 'all' ||
    filters.dateFrom !== '' ||
    filters.dateTo !== '' ||
    filters.expiringSoonOnly ||
    filters.overdueOnly;

  const toggleAllVisible = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredCheques.map((c) => c.id)));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleBulkClear = async () => {
    if (selectedPendingIds.length === 0) return;
    await onMarkClearedBulk(selectedPendingIds);
    setSelectedIds(new Set());
  };

  const handleExportSelectedCsv = () => {
    if (selectedCheques.length === 0) return;
    const csv = generateChequesCSV(selectedCheques, accountsMap);
    triggerDownload(`vyaparcheque-selected-${todayISO}.csv`, csv, 'text/csv;charset=utf-8');
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
            Cheque Register
          </h1>
          <p className="mt-0.5 text-sm text-[#4B5563]">
            Search, filter, update status, and manage cheque leaf records.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenNew}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white py-1.5 pr-3 pl-2.5 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA]"
          >
            <Plus className="size-4 text-[#264182]" />
            <span>Fast Entry</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <section
        aria-label="Cheque filters"
        className="rounded-lg border border-[#E5E7EB] bg-white p-4"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          {/* Search input */}
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#4B5563]" />
            <input
              id="register-search"
              name="search"
              type="search"
              aria-label="Search by cheque number, payee, bank, or note"
              value={filters.search}
              onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
              placeholder="Search cheque #, payee, bank, or note…"
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-white pr-3 pl-9 text-base text-[#111827] placeholder:text-[#6B7280] focus:border-[#264182] focus:outline-none sm:text-sm"
            />
          </div>

          {/* Status Select */}
          <div className="md:col-span-2">
            <select
              aria-label="Filter by status"
              name="statusFilter"
              value={filters.status}
              onChange={(e) =>
                onChangeFilters({
                  ...filters,
                  status: e.target.value as ChequeStatus | 'all',
                })
              }
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-base text-[#111827] focus:border-[#264182] focus:outline-none sm:text-sm"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="cleared">Cleared</option>
              <option value="bounced">Bounced</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {/* Bank Select */}
          <div className="md:col-span-2">
            <select
              aria-label="Filter by bank account"
              name="bankFilter"
              value={filters.bankAccountId}
              onChange={(e) =>
                onChangeFilters({ ...filters, bankAccountId: e.target.value })
              }
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-base text-[#111827] focus:border-[#264182] focus:outline-none sm:text-sm"
            >
              <option value="all">All banks</option>
              {bankAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>

          {/* Date Range */}
          <div className="grid grid-cols-2 gap-2 md:col-span-4">
            <input
              type="date"
              name="dateFrom"
              aria-label="Cheque date from"
              value={filters.dateFrom}
              onChange={(e) => onChangeFilters({ ...filters, dateFrom: e.target.value })}
              title="Cheque date from"
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-sm text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none"
            />
            <input
              type="date"
              name="dateTo"
              aria-label="Cheque date to"
              value={filters.dateTo}
              onChange={(e) => onChangeFilters({ ...filters, dateTo: e.target.value })}
              title="Cheque date to"
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-sm text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none"
            />
          </div>
        </div>

        {/* Filter chips + summary */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={filters.expiringSoonOnly}
              onClick={() =>
                onChangeFilters({ ...filters, expiringSoonOnly: !filters.expiringSoonOnly })
              }
              className={`rounded-md px-2.5 py-1 text-xs font-medium select-none transition-colors ${
                filters.expiringSoonOnly
                  ? 'bg-orange-50 text-orange-800 ring-1 ring-inset ring-orange-300'
                  : 'bg-[#F8F9FA] text-[#4B5563] ring-1 ring-inset ring-[#E5E7EB] hover:text-[#111827]'
              }`}
            >
              Expiring soon (75–90+ days)
            </button>

            <button
              type="button"
              aria-pressed={filters.overdueOnly}
              onClick={() =>
                onChangeFilters({ ...filters, overdueOnly: !filters.overdueOnly })
              }
              className={`rounded-md px-2.5 py-1 text-xs font-medium select-none transition-colors ${
                filters.overdueOnly
                  ? 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-300'
                  : 'bg-[#F8F9FA] text-[#4B5563] ring-1 ring-inset ring-[#E5E7EB] hover:text-[#111827]'
              }`}
            >
              Overdue pending only
            </button>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#264182] hover:bg-[#EEF2FA]"
              >
                <X className="size-3.5" />
                <span>Clear filters</span>
              </button>
            )}
          </div>

          <div className="text-xs text-[#4B5563] tabular-nums">
            Showing <span className="font-semibold text-[#111827]">{filteredCheques.length}</span>{' '}
            {filteredCheques.length === 1 ? 'cheque' : 'cheques'} ·{' '}
            <span className="font-semibold text-[#111827]">{formatINR(filteredTotalAmount)}</span>
          </div>
        </div>
      </section>

      {/* Bulk Action Bar */}
      {visibleSelectedIds.length > 0 && (
        <div
          role="region"
          aria-label="Bulk selection actions"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#C7D2FE] bg-[#EEF2FA] px-4 py-2.5"
        >
          <div className="text-sm text-[#111827] tabular-nums">
            <span className="font-semibold">{visibleSelectedIds.length}</span> selected (
            <span className="font-semibold">{formatINR(selectedTotalAmount)}</span>)
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={selectedPendingIds.length === 0}
              onClick={() => void handleBulkClear()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#264182] px-3 text-xs font-medium text-white hover:bg-[#1E3469] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <CheckCircle2 className="size-3.5" />
              <span>
                Mark Cleared{selectedPendingIds.length > 0 ? ` (${selectedPendingIds.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportSelectedCsv}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#111827] hover:bg-[#F8F9FA]"
            >
              <Download className="size-3.5 text-[#4B5563]" />
              <span>Export Selected CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="h-8 rounded-md px-2 text-xs font-medium text-[#4B5563] hover:text-[#111827]"
            >
              Deselect
            </button>
          </div>
        </div>
      )}

      {/* Register Table (Desktop) & Card List (Mobile) */}
      {filteredCheques.length === 0 ? (
        <div className="rounded-lg border border-[#E5E7EB] bg-white px-6 py-10 text-center">
          <p className="text-sm font-medium text-[#111827]">No matching cheques found</p>
          <p className="mt-1 text-sm text-[#4B5563]">
            {hasActiveFilter
              ? 'Try clearing or widening your search and filter criteria.'
              : 'Record your first cheque to start tracking cashflow.'}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {hasActiveFilter ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="h-9 rounded-md border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA]"
              >
                Reset filters
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenNew}
                className="h-9 rounded-md bg-[#264182] px-3.5 text-sm font-medium text-white hover:bg-[#1E3469]"
              >
                Record Cheque
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#E5E7EB] bg-white">
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F8F9FA] text-xs font-medium text-[#4B5563]">
                  <th className="w-8 py-2.5 pr-1.5 pl-3">
                    <span className="group inline-grid size-4 grid-cols-1 align-middle">
                      <input
                        ref={headerCheckboxRef}
                        type="checkbox"
                        aria-label="Select all visible cheques"
                        checked={allSelected}
                        onChange={toggleAllVisible}
                        className="col-start-1 row-start-1 appearance-none rounded-sm border border-[#D1D5DB] bg-white checked:border-[#264182] checked:bg-[#264182] indeterminate:border-[#264182] indeterminate:bg-[#264182] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182]"
                      />
                      <svg
                        viewBox="0 0 14 14"
                        fill="none"
                        className="pointer-events-none col-start-1 row-start-1 size-7/8 self-center justify-self-center stroke-white"
                      >
                        <path
                          d="M3 8L6 11L11 3.5"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="group-not-has-checked:opacity-0"
                        />
                        <path
                          d="M3 7H11"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="group-not-has-indeterminate:opacity-0"
                        />
                      </svg>
                    </span>
                  </th>
                  <th className="px-2 py-2.5 whitespace-nowrap">Cheque #</th>
                  <th className="px-2 py-2.5 whitespace-nowrap">Cheque Date</th>
                  <th className="px-2 py-2.5 whitespace-nowrap">Payee &amp; Note</th>
                  <th className="px-2 py-2.5 whitespace-nowrap">Bank</th>
                  <th className="px-2 py-2.5 text-right whitespace-nowrap">Amount</th>
                  <th className="px-2 py-2.5 whitespace-nowrap">Status &amp; Timing</th>
                  <th className="py-2.5 pr-3 pl-2 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#E5E7EB]">
                {filteredCheques.map((cheque) => {
                  const bank = accountsMap.get(cheque.bankAccountId);
                  const timing = getTimingStatus(cheque, todayISO);
                  const validity = getChequeValidityInfo(cheque, todayISO);
                  const isSelected = selectedIds.has(cheque.id);
                  const isConfirmingDelete = confirmDeleteId === cheque.id;

                  return (
                    <tr
                      key={cheque.id}
                      className={isSelected ? 'bg-[#EEF2FA]/55' : 'hover:bg-[#F8F9FA]/70'}
                    >
                      <td className="py-3 pr-1.5 pl-3 align-top">
                        <span className="group inline-grid size-4 grid-cols-1 align-middle">
                          <input
                            type="checkbox"
                            aria-label={`Select cheque #${cheque.chequeNumber}`}
                            checked={isSelected}
                            onChange={() => toggleOne(cheque.id)}
                            className="col-start-1 row-start-1 appearance-none rounded-sm border border-[#D1D5DB] bg-white checked:border-[#264182] checked:bg-[#264182] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182]"
                          />
                          <svg
                            viewBox="0 0 14 14"
                            fill="none"
                            className="pointer-events-none col-start-1 row-start-1 size-7/8 self-center justify-self-center stroke-white"
                          >
                            <path
                              d="M3 8L6 11L11 3.5"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="group-not-has-checked:opacity-0"
                            />
                          </svg>
                        </span>
                      </td>

                      <td className="px-2 py-3 align-top font-medium text-[#111827] tabular-nums whitespace-nowrap">
                        <div>#{cheque.chequeNumber}</div>
                        {cheque.photoDataUrl && (
                          <button
                            type="button"
                            onClick={() => onViewPhoto(cheque)}
                            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#264182] hover:underline"
                          >
                            <ImageIcon className="size-3" />
                            <span>Leaf photo</span>
                          </button>
                        )}
                      </td>

                      <td className="px-2 py-3 align-top tabular-nums whitespace-nowrap">
                        <div className="font-medium text-[#111827]">
                          {formatDateIN(cheque.chequeDate)}
                        </div>
                        <div className="mt-0.5 text-xs text-[#4B5563]">
                          Issued {formatDateIN(cheque.issueDate)}
                        </div>
                      </td>

                      <td className="max-w-[165px] xl:max-w-[240px] px-2 py-3 align-top">
                        <div className="truncate font-medium text-[#111827]" title={cheque.payeeName}>
                          {cheque.payeeName}
                        </div>
                        {cheque.notes && (
                          <div className="mt-0.5 truncate text-xs text-[#4B5563]" title={cheque.notes}>
                            {cheque.notes}
                          </div>
                        )}
                        {cheque.status === 'bounced' && cheque.bounceReason && (
                          <div className="mt-1 text-xs text-rose-700">
                            Return: {cheque.bounceReason}
                            {cheque.bounceDate ? ` (${formatDateIN(cheque.bounceDate)})` : ''}
                          </div>
                        )}
                      </td>

                      <td className="px-2 py-3 align-top text-xs text-[#4B5563] whitespace-nowrap">
                        <div className="font-medium text-[#111827]">
                          {bank?.name ?? cheque.bankAccountId}
                        </div>
                        <div className="mt-0.5 tabular-nums">{bank?.accountMask}</div>
                      </td>

                      <td className="px-2 py-3 text-right align-top font-semibold text-[#111827] tabular-nums whitespace-nowrap">
                        {formatINR(cheque.amount)}
                      </td>

                      <td className="px-2 py-3 align-top">
                        <div className="flex flex-col items-start gap-1">
                          <StatusPill status={cheque.status} />
                          {cheque.status === 'pending' && (
                            <TimingPill category={timing.category} label={timing.label} />
                          )}
                          {cheque.status === 'pending' &&
                            (validity.state === 'expiring_soon' || validity.state === 'expired') && (
                              <ExpiryWarningPill label={validity.label} />
                            )}
                        </div>
                      </td>

                      <td className="py-3 pr-3 pl-2 text-right align-top whitespace-nowrap">
                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                void onDelete(cheque);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-md bg-rose-700 px-2 py-1 text-xs font-medium text-white hover:bg-rose-800"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md border border-[#E5E7EB] bg-white px-2 py-1 text-xs font-medium text-[#4B5563]"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1">
                            {cheque.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onMarkCleared(cheque)}
                                  title="Mark Cleared"
                                  aria-label={`Mark cheque #${cheque.chequeNumber} cleared`}
                                  className="rounded-md border border-emerald-200 bg-emerald-50 p-1 text-emerald-800 hover:bg-emerald-100"
                                >
                                  <CheckCircle2 className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onMarkBounced(cheque)}
                                  title="Mark Bounced"
                                  aria-label={`Mark cheque #${cheque.chequeNumber} bounced`}
                                  className="rounded-md border border-rose-200 bg-rose-50 p-1 text-rose-800 hover:bg-rose-100"
                                >
                                  <XCircle className="size-3.5" />
                                </button>
                              </>
                            )}
                            {cheque.photoDataUrl && (
                              <button
                                type="button"
                                onClick={() => onViewPhoto(cheque)}
                                title="View Cheque Photo"
                                aria-label={`View photo for cheque #${cheque.chequeNumber}`}
                                className="rounded-md border border-[#E5E7EB] bg-white p-1 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
                              >
                                <ImageIcon className="size-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onEdit(cheque)}
                              title="Edit Cheque"
                              aria-label={`Edit cheque #${cheque.chequeNumber}`}
                              className="rounded-md border border-[#E5E7EB] bg-white p-1 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicate(cheque)}
                              title="Duplicate Cheque"
                              aria-label={`Duplicate cheque #${cheque.chequeNumber}`}
                              className="rounded-md border border-[#E5E7EB] bg-white p-1 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
                            >
                              <Copy className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(cheque.id)}
                              title="Delete Cheque"
                              aria-label={`Delete cheque #${cheque.chequeNumber}`}
                              className="rounded-md border border-[#E5E7EB] bg-white p-1 text-[#4B5563] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-800"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile / Tablet Card List */}
          <ul role="list" className="divide-y divide-[#E5E7EB] lg:hidden">
            {filteredCheques.map((cheque) => {
              const bank = accountsMap.get(cheque.bankAccountId);
              const timing = getTimingStatus(cheque, todayISO);
              const validity = getChequeValidityInfo(cheque, todayISO);
              const isSelected = selectedIds.has(cheque.id);
              const isConfirmingDelete = confirmDeleteId === cheque.id;

              return (
                <li
                  key={cheque.id}
                  className={`p-4 ${isSelected ? 'bg-[#EEF2FA]/50' : 'bg-white'}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span className="group mt-1 inline-grid size-5 shrink-0 grid-cols-1">
                        <input
                          type="checkbox"
                          aria-label={`Select cheque #${cheque.chequeNumber}`}
                          checked={isSelected}
                          onChange={() => toggleOne(cheque.id)}
                          className="col-start-1 row-start-1 appearance-none rounded-sm border border-[#D1D5DB] bg-white checked:border-[#264182] checked:bg-[#264182]"
                        />
                        <svg
                          viewBox="0 0 14 14"
                          fill="none"
                          className="pointer-events-none col-start-1 row-start-1 size-7/8 self-center justify-self-center stroke-white"
                        >
                          <path
                            d="M3 8L6 11L11 3.5"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="group-not-has-checked:opacity-0"
                          />
                        </svg>
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#111827]">{cheque.payeeName}</div>
                        <div className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
                          #{cheque.chequeNumber} · {bank?.name ?? cheque.bankAccountId} · Due{' '}
                          {formatDateIN(cheque.chequeDate)}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-semibold text-[#111827] tabular-nums">
                      {formatINR(cheque.amount)}
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <StatusPill status={cheque.status} />
                    {cheque.status === 'pending' && (
                      <TimingPill category={timing.category} label={timing.label} />
                    )}
                    {cheque.status === 'pending' &&
                      (validity.state === 'expiring_soon' || validity.state === 'expired') && (
                        <ExpiryWarningPill label={validity.label} />
                      )}
                  </div>

                  {cheque.notes && (
                    <p className="mt-2 text-xs text-[#4B5563]">{cheque.notes}</p>
                  )}
                  {cheque.status === 'bounced' && cheque.bounceReason && (
                    <p className="mt-1 text-xs text-rose-700">
                      Bounce reason: {cheque.bounceReason}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {cheque.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onMarkCleared(cheque)}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-800"
                          >
                            <CheckCircle2 className="size-3.5" />
                            <span>Clear</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onMarkBounced(cheque)}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-800"
                          >
                            <XCircle className="size-3.5" />
                            <span>Bounce</span>
                          </button>
                        </>
                      )}
                      {cheque.photoDataUrl && (
                        <button
                          type="button"
                          onClick={() => onViewPhoto(cheque)}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#111827]"
                        >
                          <ImageIcon className="size-3.5 text-[#4B5563]" />
                          <span>Photo</span>
                        </button>
                      )}
                    </div>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            void onDelete(cheque);
                            setConfirmDeleteId(null);
                          }}
                          className="h-8 rounded-md bg-rose-700 px-2.5 text-xs font-medium text-white"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-8 rounded-md border border-[#E5E7EB] px-2.5 text-xs font-medium text-[#4B5563]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(cheque)}
                          aria-label={`Edit cheque #${cheque.chequeNumber}`}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E5E7EB] px-2.5 text-xs font-medium text-[#4B5563]"
                        >
                          <Pencil className="size-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicate(cheque)}
                          aria-label={`Duplicate cheque #${cheque.chequeNumber}`}
                          className="inline-flex h-8 items-center justify-center rounded-md border border-[#E5E7EB] px-2 text-[#4B5563]"
                        >
                          <Copy className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(cheque.id)}
                          aria-label={`Delete cheque #${cheque.chequeNumber}`}
                          className="inline-flex h-8 items-center justify-center rounded-md border border-[#E5E7EB] px-2 text-[#4B5563]"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
