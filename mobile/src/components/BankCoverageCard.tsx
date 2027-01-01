import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Check, CheckCircle2, Landmark, Pencil, X } from 'lucide-react-native';
import { paiseToRupeesNumber, parseCurrencyToPaise } from '../../../shared/ledgerRules';
import { Palette } from '../constants/palette';
import type { BankCoverageSummary, CoverageMode } from '../types/cheque';
import {
  formatDateIN,
  formatDateTimeIN,
  formatINR,
  formatPaiseINR,
  formatShortDateIN,
} from '../utils/cashflow';
import { DatePickerField } from './DatePickerField';

interface BankCoverageCardProps {
  coverage: BankCoverageSummary;
  coverageMode: CoverageMode;
  onChangeCoverageMode: (mode: CoverageMode) => void;
  balanceConfirmedAt: string | null;
  todayISO: string;
  selectedDate: string;
  isComplete: boolean;
  onSelectDate: (dateISO: string) => void;
  onUpdateBalance: (balance: number) => Promise<{ ok: boolean; error?: string }>;
  onConfirmBalance: () => Promise<{ ok: boolean; error?: string }>;
}

export function BankCoverageCard({
  coverage,
  coverageMode,
  onChangeCoverageMode,
  balanceConfirmedAt,
  todayISO,
  selectedDate,
  isComplete,
  onSelectDate,
  onUpdateBalance,
  onConfirmBalance,
}: BankCoverageCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftValue, setDraftValue] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);

  const isToday = selectedDate === todayISO;
  const isPastDate = selectedDate < todayISO;
  const isFutureDate = selectedDate > todayISO;
  const dayLabel = isToday ? 'Today' : formatShortDateIN(selectedDate);
  const isThrough = coverageMode === 'throughDate';

  const obligationsPaise = isThrough ? coverage.throughDatePaise : coverage.chequesGivenPaise;
  const afterPaise = isThrough
    ? coverage.throughDateAfterBalancePaise
    : coverage.balanceAfterChequesPaise;
  const activeStatus = isThrough ? coverage.throughDateVarianceStatus : coverage.varianceStatus;

  const afterColor =
    activeStatus === 'exact'
      ? Palette.ink
      : activeStatus === 'surplus'
        ? Palette.emeraldText
        : Palette.roseText;

  const startEdit = () => {
    setDraftValue(String(coverage.currentBalance));
    setEditError(null);
    setIsEditing(true);
  };

  const commitEdit = async () => {
    const paise = parseCurrencyToPaise(draftValue, { allowZero: true });
    if (paise === null) {
      setEditError('Enter a valid balance between ₹0 and ₹99,999,999,999.99.');
      return;
    }
    setIsSaving(true);
    const res = await onUpdateBalance(paiseToRupeesNumber(paise));
    setIsSaving(false);
    if (res.ok) {
      setIsEditing(false);
      setEditError(null);
    } else {
      setEditError(res.error || 'Could not update balance.');
    }
  };

  const handleConfirm = async () => {
    setEditError(null);
    setIsConfirming(true);
    const res = await onConfirmBalance();
    setIsConfirming(false);
    if (!res.ok && res.error) {
      setEditError(res.error);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.iconBox}>
            <Landmark size={17} color={Palette.accent} />
          </View>
          <View style={styles.titleTextWrap}>
            <Text style={styles.title}>Bank Balance Coverage</Text>
            <Text style={styles.subtitle}>
              {isThrough
                ? `Cumulative through ${formatDateIN(selectedDate)}: all pending cheques due on or before ${dayLabel}. No inflows assumed.`
                : `Day + overdue: cheques scheduled on ${formatDateIN(selectedDate)} plus overdue cheques.`}
            </Text>
          </View>
        </View>

        <View style={styles.segmented}>
          <Pressable
            onPress={() => onChangeCoverageMode('dayPlusOverdue')}
            style={[styles.segmentBtn, !isThrough && styles.segmentBtnActive]}
          >
            <Text style={[styles.segmentText, !isThrough && styles.segmentTextActive]}>
              Day + overdue
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onChangeCoverageMode('throughDate')}
            style={[styles.segmentBtn, isThrough && styles.segmentBtnActive]}
          >
            <Text style={[styles.segmentText, isThrough && styles.segmentTextActive]}>
              Through date
            </Text>
          </Pressable>
        </View>

        <View style={styles.dateRow}>
          <Text style={styles.dateLabel}>Date</Text>
          <DatePickerField value={selectedDate} onChange={onSelectDate} compact />
          {!isToday && (
            <Pressable onPress={() => onSelectDate(todayISO)} style={styles.todayBtn}>
              <Text style={styles.todayBtnText}>Today</Text>
            </Pressable>
          )}
        </View>
      </View>

      {editError && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{editError}</Text>
        </View>
      )}

      {/* Bank Balance Block */}
      <View style={styles.balanceSection}>
        <Text style={styles.metricLabel}>Current Bank Balance</Text>

        {isEditing ? (
          <View style={styles.editRow}>
            <TextInput
              value={draftValue}
              onChangeText={setDraftValue}
              keyboardType="decimal-pad"
              autoFocus
              placeholder="0"
              placeholderTextColor={Palette.placeholder}
              style={styles.balanceInput}
            />
            <Pressable
              disabled={isSaving}
              onPress={() => void commitEdit()}
              style={styles.saveBtn}
            >
              <Check size={17} color={Palette.white} />
            </Pressable>
            <Pressable
              onPress={() => {
                setIsEditing(false);
                setEditError(null);
              }}
              style={styles.cancelBtn}
            >
              <X size={17} color={Palette.muted} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.balanceRow}>
            <Pressable onPress={startEdit} style={styles.balanceButton}>
              <Text style={styles.balanceAmount}>{formatINR(coverage.currentBalance)}</Text>
              <Pencil size={14} color={Palette.muted} />
            </Pressable>

            <Pressable
              disabled={isConfirming}
              onPress={() => void handleConfirm()}
              style={styles.confirmBtn}
            >
              <CheckCircle2 size={13} color={Palette.accent} />
              <Text style={styles.confirmBtnText}>
                {isConfirming ? 'Saving…' : 'Confirm'}
              </Text>
            </Pressable>
          </View>
        )}

        <View style={styles.metaRow}>
          <Text style={styles.metaText}>
            Confirmed:{' '}
            <Text style={styles.metaBold}>{formatDateTimeIN(balanceConfirmedAt)}</Text>
          </Text>
          {coverage.overdueCount > 0 ? (
            <Text style={styles.overdueWarn}>
              {formatINR(coverage.overdueAmount)} overdue ({coverage.overdueCount})
            </Text>
          ) : isComplete ? (
            <Text style={styles.metaText}>No overdue pending cheques</Text>
          ) : (
            <Text style={styles.metaText}>Full-ledger totals active</Text>
          )}
        </View>
      </View>

      {/* Two-Column Obligations vs Balance After */}
      <View style={styles.splitGrid}>
        <View style={[styles.splitCell, styles.splitCellLeft]}>
          <Text style={styles.metricLabel}>
            {isThrough
              ? `Through ${dayLabel} (${coverage.throughDateCount})`
              : `Given (${dayLabel} + Overdue)`}
          </Text>
          <Text style={styles.cellValue}>{formatPaiseINR(obligationsPaise)}</Text>
          <Text style={styles.cellCaption}>
            {isThrough
              ? `All pending cheques up to ${formatDateIN(selectedDate)}.`
              : isPastDate
                ? `${coverage.overdueCount} overdue`
                : coverage.overdueCount > 0
                  ? `${formatINR(coverage.scheduledForDayAmount)} day + ${formatINR(coverage.overdueAmount)} overdue`
                  : `${coverage.scheduledForDayCount} ${coverage.scheduledForDayCount === 1 ? 'cheque' : 'cheques'} on day`}
          </Text>
        </View>

        <View style={styles.splitCell}>
          <Text style={styles.metricLabel}>
            {isThrough ? `After (${dayLabel} cumul.)` : `Balance After (${dayLabel})`}
          </Text>
          <Text style={[styles.cellValue, { color: afterColor }]}>
            {formatPaiseINR(afterPaise)}
          </Text>
          <Text style={styles.cellCaption}>
            {isFutureDate && !isThrough ? (
              <>
                Through {dayLabel}:{' '}
                <Text
                  style={{
                    fontWeight: '600',
                    color:
                      coverage.throughDateVarianceStatus === 'shortfall'
                        ? Palette.roseText
                        : Palette.ink,
                  }}
                >
                  {formatPaiseINR(coverage.throughDateAfterBalancePaise)}
                </Text>{' '}
                (No inflows)
              </>
            ) : activeStatus === 'exact' ? (
              `Covered exactly for ${isToday ? 'today' : dayLabel}`
            ) : activeStatus === 'surplus' ? (
              isThrough
                ? `Surplus through ${dayLabel}`
                : `Surplus · covers ${isToday ? 'today' : dayLabel} & overdue`
            ) : isThrough ? (
              `Shortfall through ${dayLabel} · No inflows assumed`
            ) : (
              `Shortfall for ${isToday ? 'today' : dayLabel}`
            )}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Palette.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Palette.border,
    overflow: 'hidden',
  },
  header: {
    backgroundColor: Palette.surfaceTint,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
    padding: 14,
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Palette.accentSoft,
    borderWidth: 1,
    borderColor: Palette.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleTextWrap: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: Palette.ink,
  },
  subtitle: {
    fontSize: 12,
    color: Palette.muted,
    marginTop: 2,
    lineHeight: 17,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: Palette.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 6,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: Palette.accent,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.muted,
  },
  segmentTextActive: {
    color: Palette.white,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.muted,
  },
  todayBtn: {
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Palette.inputBorder,
    backgroundColor: Palette.surface,
    justifyContent: 'center',
  },
  todayBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.accent,
  },
  errorBanner: {
    backgroundColor: Palette.roseBg,
    borderBottomWidth: 1,
    borderBottomColor: Palette.roseBorder,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  errorText: {
    fontSize: 12,
    color: Palette.roseText,
  },
  balanceSection: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
    gap: 8,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: Palette.muted,
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  balanceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  balanceAmount: {
    fontSize: 22,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surfaceSubtle,
  },
  confirmBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.accent,
  },
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  balanceInput: {
    flex: 1,
    height: 40,
    borderWidth: 1.5,
    borderColor: Palette.accent,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 16,
    fontWeight: '600',
    color: Palette.ink,
    backgroundColor: Palette.surface,
    fontVariant: ['tabular-nums'],
  },
  saveBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: Palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Palette.inputBorder,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 6,
  },
  metaText: {
    fontSize: 11,
    color: Palette.muted,
    fontVariant: ['tabular-nums'],
  },
  metaBold: {
    fontWeight: '600',
    color: Palette.ink,
  },
  overdueWarn: {
    fontSize: 11,
    fontWeight: '600',
    color: Palette.roseText,
    fontVariant: ['tabular-nums'],
  },
  splitGrid: {
    flexDirection: 'row',
  },
  splitCell: {
    flex: 1,
    padding: 14,
  },
  splitCellLeft: {
    borderRightWidth: 1,
    borderRightColor: Palette.borderSubtle,
  },
  cellValue: {
    marginTop: 4,
    fontSize: 18,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  cellCaption: {
    marginTop: 4,
    fontSize: 11,
    color: Palette.muted,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
  },
});
