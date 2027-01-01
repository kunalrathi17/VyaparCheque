import { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { AlertCircle, Clock3, CheckCircle2, Layers, XCircle } from 'lucide-react-native';
import { Palette } from '../../constants/palette';
import { DEFAULT_MOBILE_FILTERS, useLedger } from '../../context/LedgerContext';
import {
  computeBankCoverage,
  computeKpiSummary,
  formatINR,
  formatLocalDateISO,
  getTodayISO,
  parseISODateParts,
} from '../../utils/cashflow';
import { BankCoverageCard } from '../../components/BankCoverageCard';
import { DailyPayoutStrip } from '../../components/DailyPayoutStrip';
import { LedgerErrorView, LedgerLoadingView } from '../../components/LedgerStateView';
import { NeedsActionList } from '../../components/NeedsActionList';
import type { CoverageMode } from '../../types/cheque';

export default function OverviewScreen() {
  const router = useRouter();
  const {
    isLoading,
    isFailed,
    loadErrorMessage,
    isComplete,
    isLoadingMore,
    totalActiveCount,
    cheques,
    serverSummary,
    bankBalance,
    balanceConfirmedAt,
    retryLoad,
    refreshSummaryForDate,
    loadMoreCheques,
    updateBankBalance,
    confirmBankBalance,
    openCreateDrawer,
    setDetailTarget,
    requestClearReconcile,
    setBounceTarget,
    markChequeCancelled,
    setPendingFilters,
    setClearedFilters,
  } = useLedger();

  const todayISO = getTodayISO();
  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [coverageMode, setCoverageMode] = useState<CoverageMode>('dayPlusOverdue');
  const [refreshing, setRefreshing] = useState(false);

  const coverage = useMemo(
    () =>
      computeBankCoverage(
        bankBalance,
        cheques,
        todayISO,
        selectedDate,
        serverSummary
      ),
    [bankBalance, cheques, todayISO, selectedDate, serverSummary]
  );

  const kpi = useMemo(
    () => computeKpiSummary(cheques, todayISO, serverSummary),
    [cheques, todayISO, serverSummary]
  );

  const overdueCheques = useMemo(
    () =>
      cheques
        .filter((c) => c.status === 'pending' && c.chequeDate < todayISO)
        .slice()
        .sort((a, b) => a.chequeDate.localeCompare(b.chequeDate)),
    [cheques, todayISO]
  );

  if (isLoading) {
    return <LedgerLoadingView label="Loading cashflow overview..." />;
  }
  if (isFailed) {
    return <LedgerErrorView message={loadErrorMessage || 'Could not reach server.'} />;
  }

  const handleSelectDate = (dateISO: string) => {
    setSelectedDate(dateISO);
    void refreshSummaryForDate(dateISO);
  };

  const handlePullRefresh = async () => {
    setRefreshing(true);
    try {
      await retryLoad(selectedDate);
    } finally {
      setRefreshing(false);
    }
  };

  const openClearedThisMonth = () => {
    const parts = parseISODateParts(todayISO);
    if (parts) {
      const monthStart = `${parts.year}-${String(parts.month).padStart(2, '0')}-01`;
      const monthEnd = formatLocalDateISO(new Date(parts.year, parts.month, 0));
      setClearedFilters({
        ...DEFAULT_MOBILE_FILTERS,
        dateBasis: 'clearedDate',
        dateFrom: monthStart,
        dateTo: monthEnd,
      });
    }
    router.push('/(tabs)/cleared');
  };

  const openPendingOverdue = () => {
    setPendingFilters({
      ...DEFAULT_MOBILE_FILTERS,
      overdueOnly: true,
    });
    router.push('/(tabs)/pending');
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void handlePullRefresh()}
          tintColor={Palette.accent}
          colors={[Palette.accent]}
        />
      }
    >
      {!isComplete && (
        <View style={styles.partialBanner}>
          <Text style={styles.partialText}>
            Loaded {cheques.length} of {totalActiveCount} cheques. Summary cards use full server
            totals.
          </Text>
          <Pressable
            onPress={() => void loadMoreCheques()}
            disabled={isLoadingMore}
            style={styles.partialBtn}
          >
            <Text style={styles.partialBtnText}>
              {isLoadingMore ? 'Loading...' : 'Load Remaining'}
            </Text>
          </Pressable>
        </View>
      )}

      <BankCoverageCard
        coverage={coverage}
        coverageMode={coverageMode}
        onChangeCoverageMode={setCoverageMode}
        balanceConfirmedAt={balanceConfirmedAt}
        todayISO={todayISO}
        selectedDate={selectedDate}
        isComplete={isComplete}
        onSelectDate={handleSelectDate}
        onUpdateBalance={(val) => updateBankBalance(val)}
        onConfirmBalance={() => confirmBankBalance()}
      />

      <NeedsActionList
        overdueCheques={overdueCheques}
        overdueSummaryCount={kpi.overdueCount}
        overdueSummaryAmount={kpi.overdueAmount}
        isComplete={isComplete}
        totalActiveCount={totalActiveCount}
        loadedCount={cheques.length}
        isLoadingMore={isLoadingMore}
        onLoadMore={() => void loadMoreCheques()}
        todayISO={todayISO}
        onMarkCleared={(c) => requestClearReconcile([c])}
        onMarkBounced={(c) => setBounceTarget(c)}
        onMarkCancelled={(c) => void markChequeCancelled(c)}
        onViewDetails={(c) => setDetailTarget(c)}
      />

      <View style={styles.kpiSection}>
        <Text style={styles.kpiSectionTitle}>Cashflow Snapshot</Text>
        <View style={styles.kpiGrid}>
          <Pressable
            onPress={() => {
              setPendingFilters({
                ...DEFAULT_MOBILE_FILTERS,
                dateBasis: 'chequeDate',
                dateFrom: todayISO,
                dateTo: todayISO,
              });
              router.push('/(tabs)/pending');
            }}
            style={styles.kpiCard}
          >
            <View style={styles.kpiHead}>
              <Clock3 size={14} color={Palette.accent} />
              <Text style={styles.kpiLabel}>Due Today</Text>
            </View>
            <Text style={styles.kpiValue}>{formatINR(kpi.dueTodayAmount)}</Text>
            <Text style={styles.kpiSub}>
              {kpi.dueTodayCount} {kpi.dueTodayCount === 1 ? 'cheque' : 'cheques'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setPendingFilters(DEFAULT_MOBILE_FILTERS);
              router.push('/(tabs)/pending');
            }}
            style={styles.kpiCard}
          >
            <View style={styles.kpiHead}>
              <Layers size={14} color={Palette.accent} />
              <Text style={styles.kpiLabel}>Total Pending</Text>
            </View>
            <Text style={styles.kpiValue}>{formatINR(kpi.pendingAmount)}</Text>
            <Text style={styles.kpiSub}>
              {kpi.pendingCount} {kpi.pendingCount === 1 ? 'cheque' : 'cheques'}
            </Text>
          </Pressable>

          <Pressable
            onPress={openPendingOverdue}
            style={[styles.kpiCard, kpi.overdueCount > 0 && styles.kpiCardWarn]}
          >
            <View style={styles.kpiHead}>
              <AlertCircle
                size={14}
                color={kpi.overdueCount > 0 ? Palette.amberText : Palette.muted}
              />
              <Text style={styles.kpiLabel}>Overdue Pending</Text>
            </View>
            <Text
              style={[
                styles.kpiValue,
                kpi.overdueCount > 0 && { color: Palette.amberText },
              ]}
            >
              {formatINR(kpi.overdueAmount)}
            </Text>
            <Text style={styles.kpiSub}>
              {kpi.overdueCount} {kpi.overdueCount === 1 ? 'cheque' : 'cheques'}
            </Text>
          </Pressable>

          <Pressable
            onPress={openClearedThisMonth}
            style={[styles.kpiCard, styles.kpiCardEmerald]}
          >
            <View style={styles.kpiHead}>
              <CheckCircle2 size={14} color={Palette.emeraldText} />
              <Text style={styles.kpiLabel}>Cleared This Month</Text>
            </View>
            <Text style={[styles.kpiValue, { color: Palette.emeraldText }]}>
              {formatINR(kpi.clearedThisMonthAmount)}
            </Text>
            <Text style={styles.kpiSub}>
              {kpi.clearedThisMonthCount}{' '}
              {kpi.clearedThisMonthCount === 1 ? 'cheque' : 'cheques'} settled
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/(tabs)/reports')}
            style={[styles.kpiCard, kpi.bouncedCount > 0 && styles.kpiCardRose, styles.kpiCardFull]}
          >
            <View style={styles.kpiRowWide}>
              <View>
                <View style={styles.kpiHead}>
                  <XCircle
                    size={14}
                    color={kpi.bouncedCount > 0 ? Palette.roseText : Palette.muted}
                  />
                  <Text style={styles.kpiLabel}>Bounced Alerts</Text>
                </View>
                <Text style={styles.kpiSub}>
                  {kpi.bouncedCount} {kpi.bouncedCount === 1 ? 'cheque' : 'cheques'} returned
                </Text>
              </View>
              <Text
                style={[
                  styles.kpiValue,
                  kpi.bouncedCount > 0 && { color: Palette.roseText },
                ]}
              >
                {formatINR(kpi.bouncedAmount)}
              </Text>
            </View>
          </Pressable>
        </View>
      </View>

      <DailyPayoutStrip
        cheques={cheques}
        serverSummary={serverSummary}
        todayISO={todayISO}
        selectedDate={selectedDate}
        onSelectDate={handleSelectDate}
        onMarkCleared={(c) => requestClearReconcile([c])}
        onViewDetails={(c) => setDetailTarget(c)}
        onScheduleForDate={(dateISO) => openCreateDrawer({ defaultDate: dateISO })}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Palette.canvas },
  content: { padding: 14, gap: 14, paddingBottom: 32 },
  partialBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: Palette.accentSoft,
    borderWidth: 1,
    borderColor: Palette.accentBorder,
    borderRadius: 12,
    padding: 11,
  },
  partialText: { flex: 1, fontSize: 12, color: Palette.accent, fontWeight: '500' },
  partialBtn: {
    backgroundColor: Palette.accent,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  partialBtnText: { fontSize: 11, fontWeight: '700', color: Palette.white },
  kpiSection: { gap: 8 },
  kpiSectionTitle: { fontSize: 14, fontWeight: '700', color: Palette.ink },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 14,
    padding: 12,
    gap: 5,
  },
  kpiCardFull: { width: '100%' },
  kpiCardWarn: {
    borderColor: Palette.amberBorder,
    backgroundColor: Palette.amberBg,
  },
  kpiCardEmerald: {
    borderColor: Palette.emeraldBorder,
    backgroundColor: Palette.surface,
  },
  kpiCardRose: {
    borderColor: Palette.roseBorder,
    backgroundColor: Palette.roseBg,
  },
  kpiHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  kpiLabel: { fontSize: 12, fontWeight: '600', color: Palette.muted },
  kpiValue: {
    fontSize: 18,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  kpiSub: { fontSize: 11, color: Palette.muted },
  kpiRowWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
