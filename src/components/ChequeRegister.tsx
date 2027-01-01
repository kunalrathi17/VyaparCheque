import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  MAX_BULK_CHEQUE_IDS,
  getDateForBasis,
  isReversedDateRange,
} from '../../shared/ledgerRules.js';
import type { ActionResult, BulkActionResult } from '../hooks/useChequeLedger';
import { useChequeSelection } from '../hooks/useChequeSelection';
import { useMediaQuery } from '../hooks/useMediaQuery';
import type { ChequeFilterState, ChequeRecord, DateBasis } from '../types/cheque';
import {
  filterCheques,
  formatDateBasisLabel,
  formatDateIN,
  formatINR,
  generateChequesCSV,
  getTimingStatus,
  triggerDownload,
} from '../utils/cashflow';
import { ChequeRowActions } from './ChequeRowActions';
import { StatusPill, TimingPill } from './StatusPill';

interface ChequeRegisterProps {
  viewMode: 'pending' | 'cleared';
  cheques: ChequeRecord[];
  isComplete: boolean;
  isLoadingMore: boolean;
  totalActiveCount: number;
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
  onRequestBulkClear: (
    cheques: ChequeRecord[],
    onDone: (result: BulkActionResult) => void
  ) => void;
  onArchive: (cheque: ChequeRecord) => void;
  onLoadMore: () => Promise<ActionResult>;
  onLoadAllForExport: () => Promise<ChequeRecord[] | null>;
}

const UI_PAGE_SIZE = 100;

export function ChequeRegister({
  viewMode,
  cheques,
  isComplete,
  isLoadingMore,
  totalActiveCount,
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
  onRequestBulkClear,
  onArchive,
  onLoadMore,
  onLoadAllForExport,
}: ChequeRegisterProps) {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [sortBy, setSortBy] = useState<
    'chequeNumber' | 'chequeDateAsc' | 'chequeDateDesc' | 'amountDesc'
  >('chequeNumber');
  const [displayLimit, setDisplayLimit] = useState(UI_PAGE_SIZE);
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);
  const [isBulkBusy, setIsBulkBusy] = useState(false);

  const headerCheckboxRef = useRef<HTMLInputElement>(null);
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const isPendingView = viewMode === 'pending';

  const dateRangeReversed = isReversedDateRange(filters.dateFrom, filters.dateTo);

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

  const displayedCheques = useMemo(
    () => filteredCheques.slice(0, displayLimit),
    [filteredCheques, displayLimit]
  );

  const visibleIds = useMemo(() => filteredCheques.map((c) => c.id), [filteredCheques]);
  const {
    selectedIds,
    visibleSelectedIds,
    allSelected,
    someSelected,
    toggleOne,
    toggleAllVisible,
    clearSelection,
    retainOnlyIds,
  } = useChequeSelection(visibleIds);

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  const selectedCheques = useMemo(() => {
    const idSet = new Set(visibleSelectedIds);
    return filteredCheques.filter((c) => idSet.has(c.id));
  }, [filteredCheques, visibleSelectedIds]);

  const selectedPendingCheques = useMemo(
    () => selectedCheques.filter((c) => c.status === 'pending'),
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
    (filters.dateBasis !== 'chequeDate' ? 1 : 0) +
    (isPendingView && filters.overdueOnly ? 1 : 0);

  const hasActiveFilter = filters.search !== '' || extraFilterCount > 0;

  const handleToggleAll = () => {
    const result = toggleAllVisible();
    if (result.capped) {
      setSelectionNotice(
        `Selected first ${result.count} cheques (maximum ${MAX_BULK_CHEQUE_IDS} per batch).`
      );
    } else {
      setSelectionNotice(null);
    }
  };

  const handleBulkClear = () => {
    if (selectedPendingCheques.length === 0 || isBulkBusy) return;
    setSelectionNotice(null);
    setIsBulkBusy(true);
    onRequestBulkClear(selectedPendingCheques, (result) => {
      setIsBulkBusy(false);
      if (result.cancelled) {
        return;
      }
      if (result.ok) {
        clearSelection();
        setSelectionNotice(null);
      } else {
        // Preserve only failed / conflicted IDs so user can inspect and retry
        const keepIds = result.failedIds.length > 0 ? result.failedIds : selectedPendingCheques.map((c) => c.id);
        retainOnlyIds(keepIds);
        setSelectionNotice(
          result.error ||
            `${result.updatedIds.length} updated; ${keepIds.length} kept selected because they changed or failed.`
        );
      }
    });
  };

  const handleExportCsv = async (targetRows: ChequeRecord[]) => {
    let rowsToExport = targetRows;
    if (targetRows === filteredCheques && !isComplete) {
      const loadedAll = await onLoadAllForExport();
      if (!loadedAll) return;
      rowsToExport = filterCheques(
        loadedAll,
        {
          ...filters,
          status: viewMode,
          overdueOnly: isPendingView ? filters.overdueOnly : false,
        },
        todayISO
      );
    }

    if (rowsToExport.length === 0) return;
    const csv = generateChequesCSV(rowsToExport, {
      dateBasis: filters.dateBasis,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
      scopeLabel: `${isPendingView ? 'Pending' : 'Cleared'} register (${
        targetRows === selectedCheques ? 'Selected rows' : 'Filtered rows'
      })`,
    });
    triggerDownload(
      `vyaparcheque-${viewMode}-${todayISO}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const scopePillText = `${formatDateBasisLabel(filters.dateBasis)}${
    filters.dateFrom || filters.dateTo
      ? ` · ${filters.dateFrom ? formatDateIN(filters.dateFrom) : 'Start'} – ${
          filters.dateTo ? formatDateIN(filters.dateTo) : 'Latest'
        }`
      : ''
  }`;

  return (
    <div className="flex flex-col gap-3.5 sm:gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 sm:items-end">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
              {isPendingView ? 'Pending Cheques' : 'Cleared Cheques'}
            </h1>
            {(filters.dateFrom || filters.dateTo || filters.dateBasis !== 'chequeDate') && (
              <span className="rounded-md border border-[#C7D2FE] bg-[#EEF2FA] px-2 py-0.5 text-xs font-medium text-[#264182] tabular-nums">
                {scopePillText}
              </span>
            )}
          </div>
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
            disabled={filteredCheques.length === 0 || isLoadingMore}
            onClick={() => void handleExportCsv(filteredCheques)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#8492A6] bg-white px-3 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-45"
          >
            <Download className="size-4 text-[#4B5563]" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenNew}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#8492A6] bg-white py-1.5 pr-3 pl-2.5 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA]"
          >
            <Plus className="size-4 text-[#264182]" />
            <span>Fast Entry</span>
          </button>
        </div>
      </div>

      {!isComplete && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <span>
            Loaded <span className="font-semibold">{cheques.length}</span> of{' '}
            <span className="font-semibold">{totalActiveCount}</span> cheques. Filters apply to loaded records until remaining pages load.
          </span>
          <button
            type="button"
            disabled={isLoadingMore}
            onClick={() => void onLoadMore()}
            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 font-semibold text-[#264182] hover:bg-[#EEF2FA] disabled:opacity-50"
          >
            {isLoadingMore ? (
              <>
                <Loader2 className="size-3 animate-spin" />
                <span>Loading…</span>
              </>
            ) : (
              <span>Load remaining {totalActiveCount - cheques.length}</span>
            )}
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <section
        aria-label="Cheque filters"
        className="rounded-lg border border-[#CFD8E3] bg-[#F8FAFC] p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-4"
      >
        <div className="flex items-center gap-2 md:grid md:grid-cols-12 md:gap-3">
          {/* Search input */}
          <div className="relative min-w-0 flex-1 md:col-span-5 md:self-end">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#4B5563]" />
            <input
              id="register-search"
              name="search"
              type="search"
              aria-label="Search by cheque number, payee, or note"
              value={filters.search}
              onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
              placeholder="Search #, payee, note…"
              className="h-10 w-full rounded-md border border-[#8492A6] bg-white pr-3 pl-9 text-base text-[#111827] placeholder:text-[#64748B] focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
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
                : 'border-[#8492A6] bg-white text-[#4B5563] hover:bg-[#F8F9FA]'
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

          {/* Desktop Date Basis + Range */}
          <div className="hidden md:col-span-2 md:block">
            <label htmlFor="desktop-date-basis" className="mb-1 block text-[11px] font-medium text-[#4B5563]">
              Date Basis
            </label>
            <select
              id="desktop-date-basis"
              value={filters.dateBasis}
              onChange={(e) =>
                onChangeFilters({ ...filters, dateBasis: e.target.value as DateBasis })
              }
              className="h-9 w-full rounded-md border border-[#8492A6] bg-white px-2 text-sm text-[#111827] focus:border-[#264182] focus:outline-none"
            >
              <option value="chequeDate">Cheque Date</option>
              <option value="issueDate">Issue Date</option>
              <option value="clearedDate">Cleared Date</option>
            </select>
          </div>

          <div className="hidden grid-cols-2 gap-2 md:col-span-5 md:grid">
            <div>
              <label htmlFor="register-date-from" className="mb-1 block text-[11px] font-medium text-[#4B5563]">
                From ({formatDateBasisLabel(filters.dateBasis)})
              </label>
              <input
                id="register-date-from"
                type="date"
                name="dateFrom"
                value={filters.dateFrom}
                onChange={(e) => onChangeFilters({ ...filters, dateFrom: e.target.value })}
                className="h-9 w-full rounded-md border border-[#8492A6] bg-white px-2.5 text-sm text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="register-date-to" className="mb-1 block text-[11px] font-medium text-[#4B5563]">
                To ({formatDateBasisLabel(filters.dateBasis)})
              </label>
              <input
                id="register-date-to"
                type="date"
                name="dateTo"
                value={filters.dateTo}
                onChange={(e) => onChangeFilters({ ...filters, dateTo: e.target.value })}
                className="h-9 w-full rounded-md border border-[#8492A6] bg-white px-2.5 text-sm text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Mobile Expandable Filter Controls */}
        {mobileFiltersOpen && (
          <div className="mt-3 space-y-3 border-t border-[#E5E7EB] pt-3 md:hidden">
            <div>
              <label htmlFor="mobile-date-basis" className="mb-1 block text-xs font-medium text-[#4B5563]">
                Filter dates by
              </label>
              <select
                id="mobile-date-basis"
                value={filters.dateBasis}
                onChange={(e) =>
                  onChangeFilters({ ...filters, dateBasis: e.target.value as DateBasis })
                }
                className="h-10 w-full rounded-md border border-[#8492A6] bg-white px-2.5 text-base text-[#111827] focus:border-[#264182] focus:outline-none"
              >
                <option value="chequeDate">Cheque Date (Due)</option>
                <option value="issueDate">Issue Date</option>
                <option value="clearedDate">Cleared Date</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="mobile-date-from" className="mb-1 block text-xs font-medium text-[#4B5563]">
                  From date
                </label>
                <input
                  id="mobile-date-from"
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) => onChangeFilters({ ...filters, dateFrom: e.target.value })}
                  className="h-10 w-full rounded-md border border-[#8492A6] bg-white px-2.5 text-base text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="mobile-date-to" className="mb-1 block text-xs font-medium text-[#4B5563]">
                  To date
                </label>
                <input
                  id="mobile-date-to"
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) => onChangeFilters({ ...filters, dateTo: e.target.value })}
                  className="h-10 w-full rounded-md border border-[#8492A6] bg-white px-2.5 text-base text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none"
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
                      : 'bg-[#F8F9FA] text-[#4B5563] ring-1 ring-inset ring-[#8492A6]'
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
                className="h-10 flex-1 rounded-md border border-[#8492A6] bg-white px-2.5 text-base text-[#111827] focus:border-[#264182] focus:outline-none"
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
              <span className="rounded bg-[#EEF2FA] px-2 py-0.5 font-medium text-[#264182]">
                {formatDateBasisLabel(filters.dateBasis)}
              </span>
              {filters.overdueOnly && isPendingView && (
                <span className="rounded bg-rose-50 px-2 py-0.5 font-medium text-rose-800 ring-1 ring-inset ring-rose-200">
                  Overdue only
                </span>
              )}
              {(filters.dateFrom || filters.dateTo) && (
                <span className="rounded bg-[#F8F9FA] px-2 py-0.5 font-medium text-[#111827] ring-1 ring-inset ring-[#CFD8E3] tabular-nums">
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

        {/* Reversed Date Range Validation */}
        {dateRangeReversed && (
          <div
            role="alert"
            className="mt-3 flex items-center justify-between gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            <span className="flex items-center gap-1.5">
              <AlertCircle className="size-4 shrink-0" />
              <span>
                Start date ({formatDateIN(filters.dateFrom)}) cannot be after end date ({formatDateIN(filters.dateTo)}).
              </span>
            </span>
            <button
              type="button"
              onClick={() => onChangeFilters({ ...filters, dateFrom: '', dateTo: '' })}
              className="font-semibold text-rose-900 underline"
            >
              Clear dates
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
                    : 'bg-[#F8F9FA] text-[#4B5563] ring-1 ring-inset ring-[#8492A6] hover:text-[#111827]'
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
                className="h-7 rounded-md border border-[#8492A6] bg-white px-2 text-xs text-[#111827] focus:border-[#264182] focus:outline-none"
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
          className="space-y-2 rounded-lg border border-[#C7D2FE] bg-[#EEF2FA] px-4 py-3 sm:py-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-[#111827] tabular-nums">
              <span className="font-semibold">{visibleSelectedIds.length}</span> selected (
              <span className="font-semibold">{formatINR(selectedTotalAmount)}</span>)
              {filteredCheques.length > MAX_BULK_CHEQUE_IDS && (
                <span className="ml-2 text-xs text-[#4B5563]">
                  (Max {MAX_BULK_CHEQUE_IDS} per batch)
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isPendingView && (
                <button
                  type="button"
                  disabled={selectedPendingCheques.length === 0 || isBulkBusy}
                  onClick={handleBulkClear}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#264182] px-3 text-sm font-medium text-white hover:bg-[#1E3469] disabled:cursor-not-allowed disabled:opacity-45 sm:h-8 sm:text-xs"
                >
                  <CheckCircle2 className="size-4 sm:size-3.5" />
                  <span>
                    {isBulkBusy
                      ? 'Updating…'
                      : `Mark Cleared${selectedPendingCheques.length > 0 ? ` (${selectedPendingCheques.length})` : ''}`}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={isBulkBusy}
                onClick={() => void handleExportCsv(selectedCheques)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#8492A6] bg-white px-3 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-50 sm:h-8 sm:text-xs"
              >
                <Download className="size-4 text-[#4B5563] sm:size-3.5" />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                disabled={isBulkBusy}
                onClick={() => {
                  clearSelection();
                  setSelectionNotice(null);
                }}
                className="h-9 rounded-md px-2.5 text-sm font-medium text-[#4B5563] hover:text-[#111827] sm:h-8 sm:px-2 sm:text-xs"
              >
                Deselect
              </button>
            </div>
          </div>

          {selectionNotice && (
            <div role="status" className="text-xs font-medium text-amber-900">
              {selectionNotice}
            </div>
          )}
        </div>
      )}

      {/* Register Table (Desktop only in DOM) OR Card List (Mobile only in DOM) */}
      {filteredCheques.length === 0 ? (
        <div className="rounded-lg border border-[#CFD8E3] bg-white px-6 py-10 text-center">
          <p className="text-sm font-medium text-[#111827]">
            {dateRangeReversed
              ? 'Invalid date range'
              : hasActiveFilter
                ? `No matching ${isPendingView ? 'pending' : 'cleared'} cheques found`
                : isPendingView
                  ? 'No cheques recorded yet'
                  : 'No cleared cheques yet'}
          </p>
          <p className="mt-1 text-sm text-[#4B5563]">
            {dateRangeReversed
              ? 'Set Date From earlier than or equal to Date To.'
              : hasActiveFilter
                ? 'Try clearing or widening your search and filter criteria.'
                : isPendingView
                  ? 'Record your first cheque to start tracking cashflow.'
                  : 'Cheques marked as cleared will appear here.'}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {hasActiveFilter || dateRangeReversed ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="h-9 rounded-md border border-[#8492A6] bg-white px-3 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA]"
              >
                Reset filters
              </button>
            ) : isPendingView ? (
              <button
                type="button"
                onClick={onOpenNew}
                className="h-9 rounded-md bg-[#264182] px-3.5 text-sm font-medium text-white hover:bg-[#1E3469]"
              >
                Record your first cheque
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#CFD8E3] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          {isDesktop ? (
            <div className="overflow-x-auto">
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
                          onChange={handleToggleAll}
                          className="col-start-1 row-start-1 appearance-none rounded-sm border border-[#8492A6] bg-white checked:border-[#264182] checked:bg-[#264182] indeterminate:border-[#264182] indeterminate:bg-[#264182] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182]"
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
                    <th className="px-2 py-2.5 whitespace-nowrap">
                      {formatDateBasisLabel(filters.dateBasis)}
                    </th>
                    <th className="px-2 py-2.5 whitespace-nowrap">Payee</th>
                    <th className="px-2 py-2.5 text-right whitespace-nowrap">Amount</th>
                    <th className="px-2 py-2.5 whitespace-nowrap">
                      {isPendingView ? 'Status & Timing' : 'Status & Cleared Date'}
                    </th>
                    <th className="py-2.5 pr-3 pl-2 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#E5E7EB]">
                  {displayedCheques.map((cheque) => {
                    const timing = getTimingStatus(cheque, todayISO);
                    const isSelected = selectedIds.has(cheque.id);
                    const basisDate = getDateForBasis(cheque, filters.dateBasis);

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
                              className="col-start-1 row-start-1 appearance-none rounded-sm border border-[#8492A6] bg-white checked:border-[#264182] checked:bg-[#264182] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182]"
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
                          {basisDate ? (
                            formatDateIN(basisDate)
                          ) : (
                            <span className="text-xs font-medium text-[#4B5563]">Unknown</span>
                          )}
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
                              <span className="text-xs text-[#4B5563] tabular-nums">
                                {cheque.clearedDate
                                  ? `Cleared ${formatDateIN(cheque.clearedDate)}`
                                  : 'Cleared date: Unknown'}
                              </span>
                            )}
                          </div>
                        </td>

                        <td
                          onClick={(e) => e.stopPropagation()}
                          className="py-3 pr-3 pl-2 text-right align-top whitespace-nowrap"
                        >
                          <ChequeRowActions
                            cheque={cheque}
                            variant="table"
                            onMarkCleared={onMarkCleared}
                            onMarkBounced={onMarkBounced}
                            onViewPhoto={onViewPhoto}
                            onEdit={onEdit}
                            onDuplicate={onDuplicate}
                            onArchive={onArchive}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <ul role="list" className="divide-y divide-[#DCE3EC]">
              {displayedCheques.map((cheque) => {
                const timing = getTimingStatus(cheque, todayISO);
                const isSelected = selectedIds.has(cheque.id);
                const basisDate = getDateForBasis(cheque, filters.dateBasis);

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
                            className="col-start-1 row-start-1 appearance-none rounded-sm border border-[#8492A6] bg-white checked:border-[#264182] checked:bg-[#264182]"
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
                              #{cheque.chequeNumber} ·{' '}
                              {basisDate ? formatDateIN(basisDate) : 'Unknown date'}
                            </span>
                            {cheque.status === 'pending' ? (
                              <TimingPill category={timing.category} label={timing.label} />
                            ) : (
                              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200">
                                {cheque.clearedDate
                                  ? `Cleared ${formatDateIN(cheque.clearedDate)}`
                                  : 'Cleared date: Unknown'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 text-right text-base font-semibold text-[#111827] tabular-nums">
                        {formatINR(cheque.amount)}
                      </div>
                    </div>

                    <ChequeRowActions
                      cheque={cheque}
                      variant="card"
                      onMarkCleared={onMarkCleared}
                      onMarkBounced={onMarkBounced}
                      onViewPhoto={onViewPhoto}
                      onEdit={onEdit}
                      onDuplicate={onDuplicate}
                      onArchive={onArchive}
                    />
                  </li>
                );
              })}
            </ul>
          )}

          {filteredCheques.length > displayedCheques.length && (
            <div className="border-t border-[#DCE3EC] bg-[#F8FAFC] px-4 py-3 text-center">
              <button
                type="button"
                onClick={() => setDisplayLimit((prev) => prev + UI_PAGE_SIZE)}
                className="h-9 rounded-md border border-[#8492A6] bg-white px-4 text-xs font-medium text-[#264182] hover:bg-[#EEF2FA]"
              >
                Show next {Math.min(UI_PAGE_SIZE, filteredCheques.length - displayedCheques.length)} of{' '}
                {filteredCheques.length - displayedCheques.length} loaded cheques
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
