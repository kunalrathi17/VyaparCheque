import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  AlertCircle,
  Download,
  FileText,
  Printer,
} from 'lucide-react-native';
import {
  CHEQUE_STATUSES,
  DATE_BASIS_OPTIONS,
  isReversedDateRange,
  paiseToRupeesNumber,
  parseCurrencyToPaise,
} from '../../../../shared/ledgerRules';
import { Palette } from '../../constants/palette';
import { useLedger } from '../../context/LedgerContext';
import type { ChequeRecord, ChequeStatus, DateBasis } from '../../types/cheque';
import {
  computeMonthlyReport,
  filterCheques,
  formatDateBasisLabel,
  formatDateIN,
  formatINR,
  generateChequesCSV,
  getTodayISO,
} from '../../utils/cashflow';
import { printChequeStatement, shareCsvFile } from '../../utils/nativeExports';
import { DatePickerField } from '../../components/DatePickerField';
import { LedgerErrorView, LedgerLoadingView } from '../../components/LedgerStateView';
import { StatusPill } from '../../components/StatusPill';

function computeTotals(rows: ChequeRecord[]) {
  let issued = 0n;
  let cleared = 0n;
  let pending = 0n;
  let bounced = 0n;
  let cancelled = 0n;

  for (const c of rows) {
    const p = parseCurrencyToPaise(c.amount, { allowZero: true }) ?? 0n;
    if (c.status !== 'cancelled') issued += p;
    if (c.status === 'cleared') cleared += p;
    else if (c.status === 'pending') pending += p;
    else if (c.status === 'bounced') bounced += p;
    else if (c.status === 'cancelled') cancelled += p;
  }

  return {
    count: rows.length,
    issued: paiseToRupeesNumber(issued),
    cleared: paiseToRupeesNumber(cleared),
    pending: paiseToRupeesNumber(pending),
    bounced: paiseToRupeesNumber(bounced),
    cancelled: paiseToRupeesNumber(cancelled),
  };
}

export default function ReportsTabScreen() {
  const {
    isLoading,
    isFailed,
    loadErrorMessage,
    isComplete,
    totalActiveCount,
    cheques,
    reportStatus,
    reportDateBasis,
    setReportStatus,
    setReportDateBasis,
    loadAllChequesForExport,
    setDetailTarget,
    showToast,
  } = useLedger();

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [exportingCsv, setExportingCsv] = useState(false);
  const [printingPdf, setPrintingPdf] = useState(false);

  const todayISO = getTodayISO();
  const dateRangeReversed = isReversedDateRange(dateFrom, dateTo);

  const filteredCheques = useMemo(
    () =>
      filterCheques(
        cheques,
        {
          search: '',
          status: reportStatus,
          dateBasis: reportDateBasis,
          dateFrom,
          dateTo,
          overdueOnly: false,
        },
        todayISO
      ),
    [cheques, dateFrom, dateTo, reportDateBasis, reportStatus, todayISO]
  );

  const monthlyRows = useMemo(
    () => computeMonthlyReport(filteredCheques, reportDateBasis),
    [filteredCheques, reportDateBasis]
  );

  const totals = useMemo(() => computeTotals(filteredCheques), [filteredCheques]);

  if (isLoading) {
    return <LedgerLoadingView label="Loading reports..." />;
  }
  if (isFailed) {
    return <LedgerErrorView message={loadErrorMessage || 'Could not reach server.'} />;
  }

  const scopeLabel =
    reportStatus === 'all'
      ? 'All Statuses'
      : `${reportStatus.charAt(0).toUpperCase()}${reportStatus.slice(1)} Cheques`;

  const prepareCompleteRows = async (): Promise<{
    rows: ChequeRecord[];
    monthly: ReturnType<typeof computeMonthlyReport>;
    totalsData: ReturnType<typeof computeTotals>;
  }> => {
    let source = cheques;
    if (!isComplete) {
      const all = await loadAllChequesForExport();
      if (all) source = all;
    }
    const rows = filterCheques(
      source,
      {
        search: '',
        status: reportStatus,
        dateBasis: reportDateBasis,
        dateFrom,
        dateTo,
        overdueOnly: false,
      },
      todayISO
    );
    return {
      rows,
      monthly: computeMonthlyReport(rows, reportDateBasis),
      totalsData: computeTotals(rows),
    };
  };

  const handleExportCsv = async () => {
    if (exportingCsv || printingPdf || dateRangeReversed) return;
    setExportingCsv(true);
    try {
      const { rows } = await prepareCompleteRows();
      const csv = generateChequesCSV(rows, {
        includeMonthlySummary: true,
        dateBasis: reportDateBasis,
        dateFrom,
        dateTo,
        scopeLabel,
      });
      await shareCsvFile(`vyaparcheque-report-${todayISO}.csv`, csv);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not export CSV.', 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  const handlePrintPdf = async () => {
    if (printingPdf || exportingCsv || dateRangeReversed) return;
    setPrintingPdf(true);
    try {
      const { rows, monthly, totalsData } = await prepareCompleteRows();
      await printChequeStatement({
        cheques: rows,
        monthlyRows: monthly,
        scopeLabel,
        dateBasis: reportDateBasis,
        todayISO,
        totals: totalsData,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not prepare PDF statement.', 'error');
    } finally {
      setPrintingPdf(false);
    }
  };

  const hasFilters = Boolean(dateFrom || dateTo || reportStatus !== 'all');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <FileText size={18} color={Palette.accent} />
        <Text style={styles.title}>Reports &amp; Export</Text>
      </View>

      {!isComplete && (
        <View style={styles.partialNote}>
          <Text style={styles.partialNoteText}>
            Showing {cheques.length} of {totalActiveCount} cheques in preview. Exporting CSV or
            PDF automatically fetches remaining server records.
          </Text>
        </View>
      )}

      <View style={styles.filterCard}>
        <Text style={styles.sectionLabel}>Status Scope</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {(['all', ...CHEQUE_STATUSES] as (ChequeStatus | 'all')[]).map((st) => {
            const active = reportStatus === st;
            return (
              <Pressable
                key={st}
                onPress={() => setReportStatus(st)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {st === 'all' ? 'All' : st.charAt(0).toUpperCase() + st.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={styles.sectionLabel}>Group &amp; Filter Date By</Text>
        <View style={styles.chipsRowWrap}>
          {DATE_BASIS_OPTIONS.map((basis: DateBasis) => {
            const active = reportDateBasis === basis;
            return (
              <Pressable
                key={basis}
                onPress={() => setReportDateBasis(basis)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {formatDateBasisLabel(basis)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.dateRow}>
          <View style={styles.dateCol}>
            <DatePickerField
              label="From Date"
              value={dateFrom}
              onChange={setDateFrom}
              allowClear
              compact
            />
          </View>
          <View style={styles.dateCol}>
            <DatePickerField
              label="To Date"
              value={dateTo}
              onChange={setDateTo}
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

        {hasFilters && (
          <Pressable
            onPress={() => {
              setReportStatus('all');
              setDateFrom('');
              setDateTo('');
            }}
            style={styles.resetBtn}
          >
            <Text style={styles.resetBtnText}>Clear Report Filters</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.exportRow}>
        <Pressable
          onPress={handleExportCsv}
          disabled={exportingCsv || printingPdf || dateRangeReversed || filteredCheques.length === 0}
          style={[
            styles.exportBtn,
            (exportingCsv || dateRangeReversed || filteredCheques.length === 0) &&
              styles.disabled,
          ]}
        >
          {exportingCsv ? (
            <ActivityIndicator size="small" color={Palette.accent} />
          ) : (
            <Download size={16} color={Palette.accent} />
          )}
          <Text style={styles.exportBtnText}>Export CSV</Text>
        </Pressable>

        <Pressable
          onPress={handlePrintPdf}
          disabled={printingPdf || exportingCsv || dateRangeReversed || filteredCheques.length === 0}
          style={[
            styles.pdfBtn,
            (printingPdf || dateRangeReversed || filteredCheques.length === 0) &&
              styles.disabled,
          ]}
        >
          {printingPdf ? (
            <ActivityIndicator size="small" color={Palette.white} />
          ) : (
            <Printer size={16} color={Palette.white} />
          )}
          <Text style={styles.pdfBtnText}>Print / Share PDF</Text>
        </Pressable>
      </View>

      <View style={styles.totalsCard}>
        <Text style={styles.cardHeading}>Statement Totals ({totals.count} cheques)</Text>
        <View style={styles.totalsGrid}>
          <TotalCell label="Total Issued" value={formatINR(totals.issued)} />
          <TotalCell
            label="Cleared"
            value={formatINR(totals.cleared)}
            color={Palette.emeraldText}
          />
          <TotalCell
            label="Pending"
            value={formatINR(totals.pending)}
            color={Palette.amberText}
          />
          <TotalCell
            label="Bounced"
            value={formatINR(totals.bounced)}
            color={Palette.roseText}
          />
        </View>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.cardHeading}>
          Monthly Breakdown ({formatDateBasisLabel(reportDateBasis)})
        </Text>
        {monthlyRows.length === 0 ? (
          <Text style={styles.emptyMuted}>No cheques match the selected report filters.</Text>
        ) : (
          monthlyRows.map((row) => (
            <View key={row.monthKey} style={styles.monthRow}>
              <View style={styles.monthHead}>
                <Text style={styles.monthName}>{row.monthLabel}</Text>
                <Text style={styles.monthCount}>{row.totalCount} cheques</Text>
              </View>
              <View style={styles.monthMetrics}>
                <Text style={styles.monthStat}>
                  Issued: <Text style={styles.bold}>{formatINR(row.totalIssuedAmount)}</Text>
                </Text>
                <Text style={styles.monthStat}>
                  Cleared: <Text style={styles.bold}>{formatINR(row.clearedAmount)}</Text>
                </Text>
                <Text style={styles.monthStat}>
                  Pending: <Text style={styles.bold}>{formatINR(row.pendingAmount)}</Text>
                </Text>
                {row.bouncedAmount > 0 && (
                  <Text style={[styles.monthStat, { color: Palette.roseText }]}>
                    Bounced: {formatINR(row.bouncedAmount)}
                  </Text>
                )}
              </View>
            </View>
          ))
        )}
      </View>

      {filteredCheques.length > 0 && (
        <View style={styles.sectionCard}>
          <Text style={styles.cardHeading}>
            Itemized Preview (first {Math.min(25, filteredCheques.length)} of{' '}
            {filteredCheques.length})
          </Text>
          {filteredCheques.slice(0, 25).map((c) => (
            <Pressable
              key={c.id}
              onPress={() => setDetailTarget(c)}
              style={styles.previewRow}
            >
              <View style={styles.previewLeft}>
                <View style={styles.previewTop}>
                  <Text style={styles.previewNo}>#{c.chequeNumber}</Text>
                  <StatusPill status={c.status} />
                </View>
                <Text style={styles.previewPayee} numberOfLines={1}>
                  {c.payeeName}
                </Text>
                <Text style={styles.previewDate}>Due {formatDateIN(c.chequeDate)}</Text>
              </View>
              <Text style={styles.previewAmount}>{formatINR(c.amount)}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function TotalCell({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <View style={styles.totalCell}>
      <Text style={styles.totalLabel}>{label}</Text>
      <Text style={[styles.totalValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Palette.canvas },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 16, fontWeight: '700', color: Palette.ink },
  partialNote: {
    backgroundColor: Palette.accentSoft,
    borderWidth: 1,
    borderColor: Palette.accentBorder,
    borderRadius: 11,
    padding: 10,
  },
  partialNoteText: { fontSize: 12, color: Palette.accent, lineHeight: 17 },
  filterCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 14,
    padding: 13,
    gap: 10,
  },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: Palette.muted },
  chipsRow: { gap: 7 },
  chipsRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: {
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  chipActive: {
    backgroundColor: Palette.accent,
    borderColor: Palette.accent,
  },
  chipText: { fontSize: 12, fontWeight: '600', color: Palette.muted },
  chipTextActive: { color: Palette.white },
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
  resetBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  resetBtnText: { fontSize: 12, fontWeight: '600', color: Palette.ink },
  exportRow: { flexDirection: 'row', gap: 10 },
  exportBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: Palette.accentBorder,
    backgroundColor: Palette.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  exportBtnText: { fontSize: 13, fontWeight: '700', color: Palette.accent },
  pdfBtn: {
    flex: 1.2,
    minHeight: 44,
    borderRadius: 11,
    backgroundColor: Palette.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  pdfBtnText: { fontSize: 13, fontWeight: '700', color: Palette.white },
  disabled: { opacity: 0.45 },
  totalsCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 14,
    padding: 13,
    gap: 10,
  },
  cardHeading: { fontSize: 14, fontWeight: '700', color: Palette.ink },
  totalsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  totalCell: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    borderRadius: 10,
    padding: 10,
    gap: 3,
  },
  totalLabel: { fontSize: 11, fontWeight: '600', color: Palette.muted },
  totalValue: {
    fontSize: 15,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  sectionCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 14,
    padding: 13,
    gap: 10,
  },
  emptyMuted: { fontSize: 12, color: Palette.muted },
  monthRow: {
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  monthHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  monthName: { fontSize: 13, fontWeight: '700', color: Palette.ink },
  monthCount: { fontSize: 11, fontWeight: '600', color: Palette.muted },
  monthMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  monthStat: { fontSize: 12, color: Palette.muted },
  bold: { fontWeight: '700', color: Palette.ink, fontVariant: ['tabular-nums'] },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSubtle,
  },
  previewLeft: { flex: 1, gap: 3 },
  previewTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  previewNo: {
    fontSize: 12,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  previewPayee: { fontSize: 13, fontWeight: '600', color: Palette.ink },
  previewDate: { fontSize: 11, color: Palette.muted },
  previewAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
});
