import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { ChequeFilterState, ChequeRecord } from '../types/cheque';
import {
  filterCheques,
  formatDateIN,
  formatINR,
  generateChequesCSV,
  getTimingStatus,
  triggerDownload,
} from '../utils/cashflow';
import { StatusPill, TimingPill } from './StatusPill';

interface ChequeRegisterProps {
  viewMode: 'pending' | 'cleared';
  cheques: ChequeRecord[];
  todayISO: string;
  filters: ChequeFilterState;
  onChangeFilters: (next: ChequeFilterState) => void;
  onResetFilters: () => void;
  onOpenNew: () => void;
  onEdit: (cheque: ChequeRecord) => void;
  onDuplicate: (cheque: ChequeRecord) => void;
  onViewPhoto: (cheque: ChequeRecord) => void;
  onViewDetails: (cheque: ChequeRecord) => void;
  onMarkCleared: (cheque: ChequeRecord) => void;
  onMarkBounced: (cheque: ChequeRecord) => void;
  onMarkClearedBulk: (ids: string[]) => Promise<void>;
  onDelete: (cheque: ChequeRecord) => Promise<void>;
}

export function ChequeRegister({
  viewMode,
  cheques,
  todayISO,
  filters,
  onChangeFilters,
  onResetFilters,
  onOpenNew,
  onEdit,
  onDuplicate,
  onViewPhoto,
  onViewDetails,
  onMarkCleared,
  onMarkBounced,
  onMarkClearedBulk,
  onDelete,
}: ChequeRegisterProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [sortBy, setSortBy] = useState<
    'chequeNumber' | 'chequeDateAsc' | 'chequeDateDesc' | 'amountDesc'
  >('chequeNumber');
  const headerCheckboxRef = useRef<HTMLInputElement>(null);

  const isPendingView = viewMode === 'pending';

  const filteredCheques = useMemo(() => {
    const scopedFilters: ChequeFilterState = {
      ...filters,
      status: viewMode,
      overdueOnly: isPendingView ? filters.overdueOnly : false,
    };
    return filterCheques(cheques, scopedFilters, todayISO)
      .slice()
      .sort((a, b) => {
        if (sortBy === 'chequeDateAsc') {
          const cmp = a.chequeDate.localeCompare(b.chequeDate);
          if (cmp !== 0) return cmp;
        } else if (sortBy === 'chequeDateDesc') {
          const cmp = b.chequeDate.localeCompare(a.chequeDate);
          if (cmp !== 0) return cmp;
        } else if (sortBy === 'amountDesc') {
          const diff = b.amount - a.amount;
          if (diff !== 0) return diff;
        }
        const numDiff = Number(a.chequeNumber) - Number(b.chequeNumber);
        if (Number.isFinite(numDiff) && numDiff !== 0) return numDiff;
        const cmp = a.chequeNumber.localeCompare(b.chequeNumber, undefined, { numeric: true });
        if (cmp !== 0) return cmp;
        return a.chequeDate.localeCompare(b.chequeDate);
      });
  }, [cheques, filters, isPendingView, sortBy, todayISO, viewMode]);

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

  const extraFilterCount =
    (filters.dateFrom !== '' ? 1 : 0) +
    (filters.dateTo !== '' ? 1 : 0) +
    (isPendingView && filters.overdueOnly ? 1 : 0);

  const hasActiveFilter = filters.search !== '' || extraFilterCount > 0;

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
    const csv = generateChequesCSV(selectedCheques);
    triggerDownload(
      `vyaparcheque-${viewMode}-${todayISO}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  return (
    <div className="flex flex-col gap-3.5 sm:gap-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 sm:items-end">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
            {isPendingView ? 'Pending Cheques' : 'Cleared Cheques'}
          </h1>
          <p className="mt-0.5 hidden text-sm text-[#4B5563] sm:block">
            {isPendingView
              ? 'Search, filter, and mark pending cheques cleared or bounced.'
              : 'View cleared cheques, clearance dates, and cheque leaf records.'}
          </p>
        </div>

        <div className="shrink-0 text-right text-xs text-[#4B5563] tabular-nums sm:hidden">
          <span className="font-semibold text-[#111827]">{filteredCheques.length}</span>{' '}
          {filteredCheques.length === 1 ? 'cheque' : 'cheques'} ·{' '}
          <span className="font-semibold text-[#111827]">{formatINR(filteredTotalAmount)}</span>
        </div>

        <div className="hidden items-center gap-2 sm:flex">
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
        className="rounded-lg border border-[#CFD8E3] bg-[#F8FAFC] p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-4"
      >
        <div className="flex items-center gap-2 md:grid md:grid-cols-12 md:gap-3">
          {/* Search input */}
          <div className="relative min-w-0 flex-1 md:col-span-6 md:self-end">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#4B5563]" />
            <input
              id="register-search"
              name="search"
              type="search"
              aria-label="Search by cheque number, payee, or note"
              value={filters.search}
              onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
              placeholder="Search #, payee, note…"
              className="h-10 w-full rounded-md border border-[#E5E7EB] bg-white pr-3 pl-9 text-base text-[#111827] placeholder:text-[#6B7280] focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
            />
          </div>

          {/* Mobile Filters Toggle */}
          <button
            type="button"
            aria-expanded={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            className={`relative inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors md:hidden ${
              mobileFiltersOpen || extraFilterCount > 0
                ? 'border-[#C7D2FE] bg-[#EEF2FA] text-[#264182]'
                : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F8F9FA]'
            }`}
          >
            <SlidersHorizontal className="size-4" />
            <span>Filters</span>
            {extraFilterCount > 0 && (
              <span className="inline-flex size-4 items-center justify-center rounded-full bg-[#264182] text-[10px] font-semibold text-white tabular-nums">
                {extraFilterCount}
              </span>
            )}
          </button>

          {/* Date Range (Desktop always visible) */}
          <div className="hidden grid-cols-2 gap-2 md:col-span-6 md:grid">
            <input
              id="register-date-from"
              type="date"
              name="dateFrom"
              aria-label="Cheque date from"
              value={filters.dateFrom}
              onChange={(e) => onChangeFilters({ ...filters, dateFrom: e.target.value })}
              title="Cheque date from"
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-sm text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none"
            />
            <input
              id="register-date-to"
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

        {/* Mobile Expandable Filter Controls */}
        {mobileFiltersOpen && (
          <div className="mt-3 space-y-3 border-t border-[#E5E7EB] pt-3 md:hidden">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="mobile-date-from"
                  className="mb-1 block text-xs font-medium text-[#4B5563]"
                >
                  From date
                </label>
                <input
                  id="mobile-date-from"
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) => onChangeFilters({ ...filters, dateFrom: e.target.value })}
                  className="h-10 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-base text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="mobile-date-to"
                  className="mb-1 block text-xs font-medium text-[#4B5563]"
                >
                  To date
                </label>
                <input
                  id="mobile-date-to"
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) => onChangeFilters({ ...filters, dateTo: e.target.value })}
                  className="h-10 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-base text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {isPendingView && (
                <button
                  type="button"
                  aria-pressed={filters.overdueOnly}
                  onClick={() =>
                    onChangeFilters({ ...filters, overdueOnly: !filters.overdueOnly })
                  }
                  className={`rounded-md px-3 py-1.5 text-sm font-medium select-none transition-colors ${
                    filters.overdueOnly
                      ? 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-300'
                      : 'bg-[#F8F9FA] text-[#4B5563] ring-1 ring-inset ring-[#E5E7EB]'
                  }`}
                >
                  Overdue pending only
                </button>
              )}

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm font-medium text-[#264182] hover:bg-[#EEF2FA]"
                >
                  <X className="size-4" />
                  <span>Clear filters</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="mobile-register-sort" className="shrink-0 text-xs font-medium text-[#4B5563]">
                Sort by
              </label>
              <select
                id="mobile-register-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="h-10 flex-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-base text-[#111827] focus:border-[#264182] focus:outline-none"
              >
                <option value="chequeNumber">Cheque # (Asc)</option>
                <option value="chequeDateAsc">Cheque Date (Earliest)</option>
                <option value="chequeDateDesc">Cheque Date (Latest)</option>
                <option value="amountDesc">Amount (High–Low)</option>
              </select>
            </div>
          </div>
        )}

        {/* Active Filter Summary Strip (Mobile when collapsed + filter applied) */}
        {!mobileFiltersOpen && hasActiveFilter && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2.5 md:hidden">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#4B5563]">
              {filters.overdueOnly && isPendingView && (
                <span className="rounded bg-rose-50 px-2 py-0.5 font-medium text-rose-800 ring-1 ring-inset ring-rose-200">
                  Overdue only
                </span>
              )}
              {(filters.dateFrom || filters.dateTo) && (
                <span className="rounded bg-[#F8F9FA] px-2 py-0.5 font-medium text-[#111827] ring-1 ring-inset ring-[#E5E7EB] tabular-nums">
                  {filters.dateFrom ? formatDateIN(filters.dateFrom) : 'Start'} –{' '}
                  {filters.dateTo ? formatDateIN(filters.dateTo) : 'Latest'}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#264182]"
            >
              <X className="size-3.5" />
              <span>Clear</span>
            </button>
          </div>
        )}

        {/* Desktop Filter chips + summary */}
        <div className="mt-3 hidden flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 md:flex">
          <div className="flex flex-wrap items-center gap-2">
            {isPendingView && (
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
            )}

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

          <div className="flex items-center gap-3 text-xs text-[#4B5563] tabular-nums">
            <div className="flex items-center gap-1.5">
              <label htmlFor="desktop-register-sort" className="font-medium text-[#4B5563]">
                Sort
              </label>
              <select
                id="desktop-register-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="h-7 rounded-md border border-[#E5E7EB] bg-white px-2 text-xs text-[#111827] focus:border-[#264182] focus:outline-none"
              >
                <option value="chequeNumber">Cheque # (Asc)</option>
                <option value="chequeDateAsc">Due Date (Earliest)</option>
                <option value="chequeDateDesc">Due Date (Latest)</option>
                <option value="amountDesc">Amount (High–Low)</option>
              </select>
            </div>
            <span>
              Showing <span className="font-semibold text-[#111827]">{filteredCheques.length}</span>{' '}
              {filteredCheques.length === 1 ? 'cheque' : 'cheques'} ·{' '}
              <span className="font-semibold text-[#111827]">{formatINR(filteredTotalAmount)}</span>
            </span>
          </div>
        </div>
      </section>

      {/* Bulk Action Bar */}
      {visibleSelectedIds.length > 0 && (
        <div
          role="region"
          aria-label="Bulk selection actions"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#C7D2FE] bg-[#EEF2FA] px-4 py-3 sm:py-2.5"
        >
          <div className="text-sm text-[#111827] tabular-nums">
            <span className="font-semibold">{visibleSelectedIds.length}</span> selected (
            <span className="font-semibold">{formatINR(selectedTotalAmount)}</span>)
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isPendingView && (
              <button
                type="button"
                disabled={selectedPendingIds.length === 0}
                onClick={() => void handleBulkClear()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#264182] px-3 text-sm font-medium text-white hover:bg-[#1E3469] disabled:cursor-not-allowed disabled:opacity-45 sm:h-8 sm:text-xs"
              >
                <CheckCircle2 className="size-4 sm:size-3.5" />
                <span>
                  Mark Cleared{selectedPendingIds.length > 0 ? ` (${selectedPendingIds.length})` : ''}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportSelectedCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA] sm:h-8 sm:text-xs"
            >
              <Download className="size-4 text-[#4B5563] sm:size-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="h-9 rounded-md px-2.5 text-sm font-medium text-[#4B5563] hover:text-[#111827] sm:h-8 sm:px-2 sm:text-xs"
            >
              Deselect
            </button>
          </div>
        </div>
      )}

      {/* Register Table (Desktop) & Card List (Mobile) */}
      {filteredCheques.length === 0 ? (
        <div className="rounded-lg border border-[#E5E7EB] bg-white px-6 py-10 text-center">
          <p className="text-sm font-medium text-[#111827]">
            {hasActiveFilter
              ? `No matching ${isPendingView ? 'pending' : 'cleared'} cheques found`
              : isPendingView
                ? 'No pending cheques'
                : 'No cleared cheques yet'}
          </p>
          <p className="mt-1 text-sm text-[#4B5563]">
            {hasActiveFilter
              ? 'Try clearing or widening your search and filter criteria.'
              : isPendingView
                ? 'Record your first cheque to start tracking cashflow.'
                : 'Cheques marked as cleared will appear here.'}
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
            ) : isPendingView ? (
              <button
                type="button"
                onClick={onOpenNew}
                className="h-9 rounded-md bg-[#264182] px-3.5 text-sm font-medium text-white hover:bg-[#1E3469]"
              >
                Record Cheque
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#CFD8E3] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#DCE3EC] bg-[#F1F5F9] text-xs font-medium text-[#4B5563]">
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
                  <th className="px-2 py-2.5 whitespace-nowrap">Payee</th>
                  <th className="px-2 py-2.5 text-right whitespace-nowrap">Amount</th>
                  <th className="px-2 py-2.5 whitespace-nowrap">
                    {isPendingView ? 'Status & Timing' : 'Status & Cleared Date'}
                  </th>
                  <th className="py-2.5 pr-3 pl-2 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#E5E7EB]">
                {filteredCheques.map((cheque) => {
                  const timing = getTimingStatus(cheque, todayISO);
                  const isSelected = selectedIds.has(cheque.id);
                  const isConfirmingDelete = confirmDeleteId === cheque.id;

                  return (
                    <tr
                      key={cheque.id}
                      onClick={() => onViewDetails(cheque)}
                      className={`cursor-pointer ${isSelected ? 'bg-[#EEF2FA]/55' : 'hover:bg-[#F8F9FA]/70'}`}
                    >
                      <td
                        onClick={(e) => e.stopPropagation()}
                        className="py-3 pr-1.5 pl-3 align-top"
                      >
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
                        {(cheque.hasPhoto || cheque.photoDataUrl) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onViewPhoto(cheque);
                            }}
                            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#264182] hover:underline"
                          >
                            <ImageIcon className="size-3" />
                            <span>Leaf photo</span>
                          </button>
                        )}
                      </td>

                      <td className="px-2 py-3 align-top font-medium text-[#111827] tabular-nums whitespace-nowrap">
                        {formatDateIN(cheque.chequeDate)}
                      </td>

                      <td className="max-w-[200px] xl:max-w-[260px] px-2 py-3 align-top">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onViewDetails(cheque);
                          }}
                          title={cheque.payeeName}
                          className="max-w-full truncate text-left font-medium text-[#111827] hover:text-[#264182] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182]"
                        >
                          {cheque.payeeName}
                        </button>
                      </td>

                      <td className="px-2 py-3 text-right align-top font-semibold text-[#111827] tabular-nums whitespace-nowrap">
                        {formatINR(cheque.amount)}
                      </td>

                      <td className="px-2 py-3 align-top">
                        <div className="flex flex-col items-start gap-1">
                          <StatusPill status={cheque.status} />
                          {cheque.status === 'pending' ? (
                            <TimingPill category={timing.category} label={timing.label} />
                          ) : (
                            cheque.clearedDate && (
                              <span className="text-xs text-[#4B5563] tabular-nums">
                                Cleared {formatDateIN(cheque.clearedDate)}
                              </span>
                            )
                          )}
                        </div>
                      </td>

                      <td
                        onClick={(e) => e.stopPropagation()}
                        className="py-3 pr-3 pl-2 text-right align-top whitespace-nowrap"
                      >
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
                            {(cheque.hasPhoto || cheque.photoDataUrl) && (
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
          <ul role="list" className="divide-y divide-[#DCE3EC] lg:hidden">
            {filteredCheques.map((cheque) => {
              const timing = getTimingStatus(cheque, todayISO);
              const isSelected = selectedIds.has(cheque.id);
              const isConfirmingDelete = confirmDeleteId === cheque.id;

              return (
                <li
                  key={cheque.id}
                  onClick={() => onViewDetails(cheque)}
                  className={`cursor-pointer px-3.5 py-3 transition-colors sm:px-4 ${isSelected ? 'bg-[#EEF2FA]/50' : 'bg-white hover:bg-[#F8F9FA]'}`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        onClick={(e) => e.stopPropagation()}
                        className="group relative mt-0.5 inline-grid size-5 shrink-0 grid-cols-1"
                      >
                        <input
                          type="checkbox"
                          aria-label={`Select cheque #${cheque.chequeNumber}`}
                          checked={isSelected}
                          onChange={() => toggleOne(cheque.id)}
                          className="col-start-1 row-start-1 appearance-none rounded-sm border border-[#D1D5DB] bg-white checked:border-[#264182] checked:bg-[#264182]"
                        />
                        <span
                          className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,2.75rem)] -translate-1/2"
                          aria-hidden="true"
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
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onViewDetails(cheque);
                          }}
                          className="max-w-full truncate text-left font-semibold text-[#111827] hover:text-[#264182] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182]"
                        >
                          {cheque.payeeName}
                        </button>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#4B5563] tabular-nums">
                          <span>
                            #{cheque.chequeNumber} · {formatDateIN(cheque.chequeDate)}
                          </span>
                          {cheque.status === 'pending' ? (
                            <TimingPill category={timing.category} label={timing.label} />
                          ) : (
                            cheque.clearedDate && (
                              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200">
                                Cleared {formatDateIN(cheque.clearedDate)}
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right text-base font-semibold text-[#111827] tabular-nums">
                      {formatINR(cheque.amount)}
                    </div>
                  </div>

                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2.5"
                  >
                    <div className="flex items-center gap-1.5">
                      {cheque.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onMarkCleared(cheque)}
                            className="inline-flex h-9 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-800"
                          >
                            <CheckCircle2 className="size-3.5" />
                            <span>Clear</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onMarkBounced(cheque)}
                            className="inline-flex h-9 items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-800"
                          >
                            <XCircle className="size-3.5" />
                            <span>Bounce</span>
                          </button>
                        </>
                      )}
                      {(cheque.hasPhoto || cheque.photoDataUrl) && (
                        <button
                          type="button"
                          onClick={() => onViewPhoto(cheque)}
                          aria-label={`View photo for cheque #${cheque.chequeNumber}`}
                          className="relative inline-flex h-9 items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#111827]"
                        >
                          <span
                            className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,2.75rem)] -translate-1/2"
                            aria-hidden="true"
                          />
                          <ImageIcon className="size-3.5 text-[#4B5563]" />
                          <span className="hidden sm:inline">Photo</span>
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
                          className="h-9 rounded-md bg-rose-700 px-2.5 text-xs font-medium text-white"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-9 rounded-md border border-[#E5E7EB] px-2.5 text-xs font-medium text-[#4B5563]"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEdit(cheque)}
                          aria-label={`Edit cheque #${cheque.chequeNumber}`}
                          className="relative inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-md border border-[#E5E7EB] px-2 text-xs font-medium text-[#4B5563] sm:px-2.5"
                        >
                          <span
                            className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,2.75rem)] -translate-1/2"
                            aria-hidden="true"
                          />
                          <Pencil className="size-3.5" />
                          <span className="hidden sm:inline">Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicate(cheque)}
                          aria-label={`Duplicate cheque #${cheque.chequeNumber}`}
                          className="relative inline-flex size-9 items-center justify-center rounded-md border border-[#E5E7EB] text-[#4B5563]"
                        >
                          <span
                            className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,2.75rem)] -translate-1/2"
                            aria-hidden="true"
                          />
                          <Copy className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(cheque.id)}
                          aria-label={`Delete cheque #${cheque.chequeNumber}`}
                          className="relative inline-flex size-9 items-center justify-center rounded-md border border-[#E5E7EB] text-[#4B5563]"
                        >
                          <span
                            className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,2.75rem)] -translate-1/2"
                            aria-hidden="true"
                          />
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
