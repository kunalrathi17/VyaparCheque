import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  Plus,
  Search,
  SlidersHorizontal,
  X,
  XCircle,
} from 'lucide-react-native';
import {
  DATE_BASIS_OPTIONS,
  MAX_BULK_CHEQUE_IDS,
  isReversedDateRange,
} from '../../../shared/ledgerRules';
import { Palette } from '../constants/palette';
import { DEFAULT_MOBILE_FILTERS, useLedger } from '../context/LedgerContext';
import { useChequeSelection } from '../hooks/useChequeSelection';
import type { ChequeFilterState, ChequeRecord, DateBasis } from '../types/cheque';
import {
  filterCheques,
  formatDateBasisLabel,
  formatDateIN,
  formatINR,
  generateChequesCSV,
  getTimingStatus,
  getTodayISO,
} from '../utils/cashflow';
import { shareCsvFile } from '../utils/nativeExports';
import { DatePickerField } from './DatePickerField';
import { LedgerErrorView, LedgerLoadingView } from './LedgerStateView';
import { StatusPill, TimingPill } from './StatusPill';

type SortOption = 'chequeNumber' | 'chequeDateAsc' | 'chequeDateDesc' | 'amountDesc';

const SORT_LABELS: Record<SortOption, string> = {
  chequeNumber: 'Cheque #',
  chequeDateAsc: 'Date (Earliest)',
  chequeDateDesc: 'Date (Latest)',
  amountDesc: 'Amount (High → Low)',
};

const UI_PAGE_SIZE = 80;

export function ChequeRegisterScreen({ viewMode }: { viewMode: 'pending' | 'cleared' }) {
  const {
    isLoading,
    isFailed,
    loadErrorMessage,
    cheques,
    isComplete,
    isLoadingMore,
    totalActiveCount,
    pendingFilters,
    clearedFilters,
    setPendingFilters,
    setClearedFilters,
    openCreateDrawer,
    setDetailTarget,
    requestClearReconcile,
    setBounceTarget,
    loadMoreCheques,
    loadAllChequesForExport,
    showToast,
  } = useLedger();

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('chequeNumber');
  const [displayLimit, setDisplayLimit] = useState(UI_PAGE_SIZE);
  const [exporting, setExporting] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const todayISO = getTodayISO();
  const isPendingView = viewMode === 'pending';
  const filters = isPendingView ? pendingFilters : clearedFilters;
  const setFilters = isPendingView ? setPendingFilters : setClearedFilters;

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

  const {
    selectedIds,
    selectedSet,
    selectedCount,
    limitNotice,
    dismissLimitNotice,
    toggleSelection,
    selectAllUpToLimit,
    clearSelection,
    retainIds,
  } = useChequeSelection(filteredCheques);

  if (isLoading) {
    return (
      <LedgerLoadingView
        label={isPendingView ? 'Loading pending cheques...' : 'Loading cleared cheques...'}
      />
    );
  }
  if (isFailed) {
    return <LedgerErrorView message={loadErrorMessage || 'Could not reach server.'} />;
  }

  const totalAmount = filteredCheques.reduce((sum, c) => sum + c.amount, 0);
  const hasActiveFilters =
    Boolean(filters.search.trim()) ||
    Boolean(filters.dateFrom) ||
    Boolean(filters.dateTo) ||
    filters.overdueOnly ||
    filters.dateBasis !== 'chequeDate';

  const handleBulkClear = () => {
    const selectedItems = filteredCheques.filter((c) => selectedSet.has(c.id));
    if (selectedItems.length === 0) return;

    setBulkBusy(true);
    requestClearReconcile(selectedItems, (res) => {
      setBulkBusy(false);
      if (res.cancelled) return;
      if (res.failedIds.length > 0) {
        retainIds(res.failedIds);
      } else {
        clearSelection();
      }
    });
  };

  const handleExportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      let sourceCheques = cheques;
      if (!isComplete) {
        const all = await loadAllChequesForExport();
        if (all) sourceCheques = all;
      }
      const rows = filterCheques(
        sourceCheques,
        {
          ...filters,
          status: viewMode,
          overdueOnly: isPendingView ? filters.overdueOnly : false,
        },
        todayISO
      );
      const csv = generateChequesCSV(rows, {
        dateBasis: filters.dateBasis,
        dateFrom: filters.dateFrom,
        dateTo: filters.dateTo,
        scopeLabel: isPendingView ? 'Pending Cheques' : 'Cleared Cheques',
      });
      await shareCsvFile(
        `vyaparcheque-${viewMode}-${todayISO}.csv`,
        csv
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const renderChequeItem = ({ item }: { item: ChequeRecord }) => {
    const timing = getTimingStatus(item, todayISO);
    const isSelected = selectedSet.has(item.id);

    return (
      <Pressable
        onPress={() => setDetailTarget(item)}
        style={({ pressed }) => [
          styles.rowCard,
          isSelected && styles.rowCardSelected,
          pressed && styles.rowCardPressed,
        ]}
      >
        <View style={styles.rowTop}>
          <View style={styles.rowLeft}>
            {isPendingView && (
              <Pressable
                onPress={() => toggleSelection(item.id)}
                hitSlop={8}
                style={[styles.checkbox, isSelected && styles.checkboxActive]}
              >
                {isSelected && <Check size={13} color={Palette.white} />}
              </Pressable>
            )}
            <View style={styles.rowTitleWrap}>
              <View style={styles.chequeNoRow}>
                <Text style={styles.chequeNo}>#{item.chequeNumber}</Text>
                {item.hasPhoto && <ImageIcon size={13} color={Palette.accent} />}
                {isPendingView ? (
                  <TimingPill category={timing.category} label={timing.label} />
                ) : (
                  <StatusPill status={item.status} />
                )}
              </View>
              <Text style={styles.payee} numberOfLines={1}>
                {item.payeeName}
              </Text>
            </View>
          </View>
          <Text style={styles.amount}>{formatINR(item.amount)}</Text>
        </View>

        <View style={styles.rowMeta}>
          <Text style={styles.metaText}>
            Issued {formatDateIN(item.issueDate)} ·{' '}
            {isPendingView
              ? `Due ${formatDateIN(item.chequeDate)}`
              : item.clearedDate
                ? `Cleared ${formatDateIN(item.clearedDate)}`
                : `Due ${formatDateIN(item.chequeDate)}`}
          </Text>
          {item.notes ? (
            <Text style={styles.notesText} numberOfLines={1}>
              {item.notes}
            </Text>
          ) : null}
        </View>

        {isPendingView && (
          <View style={styles.quickActionRow}>
            <Pressable
              onPress={() => requestClearReconcile([item])}
              style={styles.quickClearBtn}
            >
              <CheckCircle2 size={14} color={Palette.emeraldText} />
              <Text style={styles.quickClearText}>Mark Cleared</Text>
            </Pressable>
            <Pressable
              onPress={() => setBounceTarget(item)}
              style={styles.quickBounceBtn}
            >
              <XCircle size={14} color={Palette.roseText} />
              <Text style={styles.quickBounceText}>Bounced</Text>
            </Pressable>
          </View>
        )}
      </Pressable>
    );
  };

  const ListHeader = (
    <View style={styles.headerBlock}>
      <View style={styles.summaryStrip}>
        <View>
          <Text style={styles.summaryTitle}>
            {isPendingView ? 'Pending Register' : 'Cleared Register'}
          </Text>
          <Text style={styles.summarySub}>
            {filteredCheques.length}{' '}
            {filteredCheques.length === 1 ? 'cheque' : 'cheques'} · {formatINR(totalAmount)}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setFiltersOpen((prev) => !prev)}
            style={[styles.iconBtn, hasActiveFilters && styles.iconBtnActive]}
          >
            <SlidersHorizontal
              size={16}
              color={hasActiveFilters ? Palette.accent : Palette.muted}
            />
          </Pressable>
          <Pressable
            onPress={handleExportCsv}
            disabled={exporting || filteredCheques.length === 0}
            style={[
              styles.iconBtn,
              (exporting || filteredCheques.length === 0) && styles.disabled,
            ]}
          >
            {exporting ? (
              <ActivityIndicator size="small" color={Palette.accent} />
            ) : (
              <Download size={16} color={Palette.accent} />
            )}
          </Pressable>
        </View>
      </View>

      <View style={styles.searchRow}>
        <Search size={16} color={Palette.placeholder} />
        <TextInput
          value={filters.search}
          onChangeText={(text) => setFilters({ ...filters, search: text })}
          placeholder="Search cheque #, payee, or notes..."
          placeholderTextColor={Palette.placeholder}
          style={styles.searchInput}
        />
        {filters.search.length > 0 && (
          <Pressable onPress={() => setFilters({ ...filters, search: '' })}>
            <X size={16} color={Palette.muted} />
          </Pressable>
        )}
      </View>

      {isPendingView && (
        <View style={styles.chipRow}>
          <Pressable
            onPress={() => setFilters({ ...filters, overdueOnly: !filters.overdueOnly })}
            style={[styles.toggleChip, filters.overdueOnly && styles.toggleChipWarn]}
          >
            <Text
              style={[
                styles.toggleChipText,
                filters.overdueOnly && styles.toggleChipWarnText,
              ]}
            >
              Overdue Only
            </Text>
          </Pressable>

          {filteredCheques.length > 0 && (
            <Pressable
              onPress={() =>
                selectedCount > 0
                  ? clearSelection()
                  : selectAllUpToLimit(filteredCheques)
              }
              style={styles.toggleChip}
            >
              <Text style={styles.toggleChipText}>
                {selectedCount > 0
                  ? `Clear Selection (${selectedCount})`
                  : `Select All (up to ${Math.min(filteredCheques.length, MAX_BULK_CHEQUE_IDS)})`}
              </Text>
            </Pressable>
          )}
        </View>
      )}

      {filtersOpen && (
        <View style={styles.filtersCard}>
          <Text style={styles.filterGroupTitle}>Date Filter Basis</Text>
          <View style={styles.chipRow}>
            {DATE_BASIS_OPTIONS.filter((opt) =>
              isPendingView ? opt !== 'clearedDate' : true
            ).map((opt: DateBasis) => {
              const active = filters.dateBasis === opt;
              return (
                <Pressable
                  key={opt}
                  onPress={() => setFilters({ ...filters, dateBasis: opt })}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                >
                  <Text
                    style={[styles.filterPillText, active && styles.filterPillTextActive]}
                  >
                    {formatDateBasisLabel(opt)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.dateRow}>
            <View style={styles.dateCol}>
              <DatePickerField
                label="From Date"
                value={filters.dateFrom}
                onChange={(val) => setFilters({ ...filters, dateFrom: val })}
                allowClear
                compact
              />
            </View>
            <View style={styles.dateCol}>
              <DatePickerField
                label="To Date"
                value={filters.dateTo}
                onChange={(val) => setFilters({ ...filters, dateTo: val })}
                allowClear
                compact
              />
            </View>
          </View>

          {dateRangeReversed && (
            <View style={styles.warnBox}>
              <AlertCircle size={15} color={Palette.roseText} />
              <Text style={styles.warnText}>
                From Date cannot be later than To Date.
              </Text>
            </View>
          )}

          <Text style={styles.filterGroupTitle}>Sort Order</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sortRow}
          >
            {(Object.keys(SORT_LABELS) as SortOption[]).map((opt) => {
              const active = sortBy === opt;
              return (
                <Pressable
                  key={opt}
                  onPress={() => setSortBy(opt)}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                >
                  <Text
                    style={[styles.filterPillText, active && styles.filterPillTextActive]}
                  >
                    {SORT_LABELS[opt]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {hasActiveFilters && (
            <Pressable
              onPress={() =>
                setFilters({
                  ...DEFAULT_MOBILE_FILTERS,
                  dateBasis: isPendingView ? 'chequeDate' : 'clearedDate',
                })
              }
              style={styles.resetFiltersBtn}
            >
              <Text style={styles.resetFiltersText}>Reset All Filters</Text>
            </Pressable>
          )}
        </View>
      )}

      {limitNotice && (
        <View style={styles.noticeBar}>
          <Text style={styles.noticeText}>{limitNotice}</Text>
          <Pressable onPress={dismissLimitNotice}>
            <X size={14} color={Palette.amberText} />
          </Pressable>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={displayedCheques}
        keyExtractor={(item) => item.id}
        renderItem={renderChequeItem}
        ListHeaderComponent={ListHeader}
        contentContainerStyle={[
          styles.listContent,
          selectedCount > 0 && { paddingBottom: 92 },
        ]}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              {isPendingView ? 'No pending cheques found' : 'No cleared cheques found'}
            </Text>
            <Text style={styles.emptySub}>
              {hasActiveFilters
                ? 'Try clearing or widening your search/date filters.'
                : isPendingView
                  ? 'Tap + Record below to issue a new cheque.'
                  : 'Cheques marked cleared will appear here.'}
            </Text>
            {isPendingView && !hasActiveFilters && (
              <Pressable onPress={() => openCreateDrawer()} style={styles.emptyBtn}>
                <Plus size={15} color={Palette.white} />
                <Text style={styles.emptyBtnText}>Record Cheque</Text>
              </Pressable>
            )}
          </View>
        }
        ListFooterComponent={
          <View style={styles.footerBlock}>
            {filteredCheques.length > displayedCheques.length && (
              <Pressable
                onPress={() => setDisplayLimit((prev) => prev + UI_PAGE_SIZE)}
                style={styles.loadMoreBtn}
              >
                <Text style={styles.loadMoreText}>
                  Show next {Math.min(UI_PAGE_SIZE, filteredCheques.length - displayedCheques.length)} items
                </Text>
              </Pressable>
            )}
            {!isComplete && (
              <Pressable
                onPress={() => void loadMoreCheques()}
                disabled={isLoadingMore}
                style={styles.serverMoreBtn}
              >
                <Text style={styles.serverMoreText}>
                  {isLoadingMore
                    ? 'Loading older cheques...'
                    : `Load more from server (${cheques.length}/${totalActiveCount} loaded)`}
                </Text>
              </Pressable>
            )}
          </View>
        }
      />

      {isPendingView && selectedCount > 0 && (
        <View style={styles.bulkBar}>
          <View>
            <Text style={styles.bulkCount}>
              {selectedIds.length} selected (max {MAX_BULK_CHEQUE_IDS})
            </Text>
            <Text style={styles.bulkAmount}>
              {formatINR(
                filteredCheques
                  .filter((c) => selectedSet.has(c.id))
                  .reduce((sum, c) => sum + c.amount, 0)
              )}
            </Text>
          </View>
          <Pressable
            onPress={handleBulkClear}
            disabled={bulkBusy}
            style={styles.bulkClearBtn}
          >
            <CheckCircle2 size={16} color={Palette.white} />
            <Text style={styles.bulkClearText}>
              {bulkBusy ? 'Reconciling...' : 'Clear Selected'}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Palette.canvas },
  listContent: { padding: 14, gap: 10, paddingBottom: 28 },
  headerBlock: { gap: 10, marginBottom: 4 },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  summaryTitle: { fontSize: 16, fontWeight: '700', color: Palette.ink },
  summarySub: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.muted,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: {
    borderColor: Palette.accent,
    backgroundColor: Palette.accentSoft,
  },
  disabled: { opacity: 0.45 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  searchInput: { flex: 1, fontSize: 14, color: Palette.ink, paddingVertical: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggleChip: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  toggleChipWarn: {
    backgroundColor: Palette.roseBg,
    borderColor: Palette.roseBorder,
  },
  toggleChipText: { fontSize: 12, fontWeight: '600', color: Palette.muted },
  toggleChipWarnText: { color: Palette.roseText },
  filtersCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  filterGroupTitle: { fontSize: 11, fontWeight: '700', color: Palette.muted },
  filterPill: {
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  filterPillActive: {
    backgroundColor: Palette.accent,
    borderColor: Palette.accent,
  },
  filterPillText: { fontSize: 12, fontWeight: '600', color: Palette.muted },
  filterPillTextActive: { color: Palette.white },
  dateRow: { flexDirection: 'row', gap: 10 },
  dateCol: { flex: 1 },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Palette.roseBg,
    borderWidth: 1,
    borderColor: Palette.roseBorder,
    borderRadius: 9,
    padding: 9,
  },
  warnText: { fontSize: 12, fontWeight: '600', color: Palette.roseText },
  sortRow: { gap: 8 },
  resetFiltersBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  resetFiltersText: { fontSize: 12, fontWeight: '600', color: Palette.ink },
  noticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: Palette.amberBg,
    borderWidth: 1,
    borderColor: Palette.amberBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  noticeText: { fontSize: 12, fontWeight: '600', color: Palette.amberText, flex: 1 },
  rowCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 14,
    padding: 13,
    gap: 8,
  },
  rowCardSelected: {
    borderColor: Palette.accent,
    backgroundColor: Palette.surfaceTint,
  },
  rowCardPressed: { opacity: 0.92 },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  rowLeft: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, flex: 1 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Palette.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    backgroundColor: Palette.white,
  },
  checkboxActive: {
    backgroundColor: Palette.accent,
    borderColor: Palette.accent,
  },
  rowTitleWrap: { flex: 1, gap: 4 },
  chequeNoRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  chequeNo: {
    fontSize: 13,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  payee: { fontSize: 14, fontWeight: '700', color: Palette.ink },
  amount: {
    fontSize: 15,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  rowMeta: { gap: 2 },
  metaText: {
    fontSize: 12,
    color: Palette.muted,
    fontVariant: ['tabular-nums'],
  },
  notesText: { fontSize: 12, color: Palette.placeholder },
  quickActionRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSubtle,
  },
  quickClearBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: Palette.emeraldBg,
    borderWidth: 1,
    borderColor: Palette.emeraldBorder,
  },
  quickClearText: { fontSize: 12, fontWeight: '700', color: Palette.emeraldText },
  quickBounceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: Palette.roseBg,
    borderWidth: 1,
    borderColor: Palette.roseBorder,
  },
  quickBounceText: { fontSize: 12, fontWeight: '700', color: Palette.roseText },
  emptyCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: Palette.ink },
  emptySub: { fontSize: 12, color: Palette.muted, textAlign: 'center' },
  emptyBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Palette.accent,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  emptyBtnText: { fontSize: 13, fontWeight: '700', color: Palette.white },
  footerBlock: { gap: 8, marginTop: 6 },
  loadMoreBtn: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  loadMoreText: { fontSize: 13, fontWeight: '600', color: Palette.ink },
  serverMoreBtn: {
    backgroundColor: Palette.accentSoft,
    borderWidth: 1,
    borderColor: Palette.accentBorder,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  serverMoreText: { fontSize: 12, fontWeight: '700', color: Palette.accent },
  bulkBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 12,
    backgroundColor: Palette.ink,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#0F172A',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  bulkCount: { fontSize: 12, fontWeight: '600', color: '#CBD5E1' },
  bulkAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: Palette.white,
    fontVariant: ['tabular-nums'],
  },
  bulkClearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Palette.emeraldText,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  bulkClearText: { fontSize: 13, fontWeight: '700', color: Palette.white },
});
