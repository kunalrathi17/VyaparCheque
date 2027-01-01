import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarDays, CheckCircle2, Plus } from 'lucide-react-native';
import { Palette } from '../constants/palette';
import type { ChequeRecord, LedgerSummary } from '../types/cheque';
import {
  computeDailyPayoutWindow,
  formatDateIN,
  formatINR,
  formatShortDateIN,
  formatWeekdayShort,
  getPayoutSlotForDate,
} from '../utils/cashflow';
import { StatusPill } from './StatusPill';

interface DailyPayoutStripProps {
  cheques: ChequeRecord[];
  serverSummary: LedgerSummary | null;
  todayISO: string;
  selectedDate: string;
  onSelectDate: (dateISO: string) => void;
  onMarkCleared: (cheque: ChequeRecord) => void;
  onViewDetails: (cheque: ChequeRecord) => void;
  onScheduleForDate: (dateISO: string) => void;
}

export function DailyPayoutStrip({
  cheques,
  serverSummary,
  todayISO,
  selectedDate,
  onSelectDate,
  onMarkCleared,
  onViewDetails,
  onScheduleForDate,
}: DailyPayoutStripProps) {
  const windowSlots = useMemo(
    () => computeDailyPayoutWindow(cheques, todayISO, 14, serverSummary),
    [cheques, todayISO, serverSummary]
  );

  const selectedSlot = useMemo(
    () => getPayoutSlotForDate(cheques, selectedDate),
    [cheques, selectedDate]
  );

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.iconBox}>
            <CalendarDays size={16} color="#0369A1" />
          </View>
          <View style={styles.titleWrap}>
            <Text style={styles.title}>Daily Payout Strip</Text>
            <Text style={styles.subtitle}>14-day view · synced with Bank Balance Coverage</Text>
          </View>
        </View>
      </View>

      <View style={styles.stripBg}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={windowSlots}
          keyExtractor={(item) => item.date}
          contentContainerStyle={styles.stripContent}
          renderItem={({ item }) => {
            const isSelected = item.date === selectedDate;
            const isToday = item.date === todayISO;
            return (
              <Pressable
                onPress={() => onSelectDate(item.date)}
                style={[styles.dayCard, isSelected && styles.dayCardSelected]}
              >
                <View style={styles.dayTop}>
                  <Text style={[styles.weekday, isSelected && styles.weekdaySelected]}>
                    {isToday ? 'Today' : formatWeekdayShort(item.date)}
                  </Text>
                  {item.pendingCount > 0 && (
                    <View style={styles.countBadge}>
                      <Text style={styles.countText}>{item.pendingCount}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.shortDate}>{formatShortDateIN(item.date)}</Text>
                <Text
                  numberOfLines={1}
                  style={[styles.slotAmount, item.pendingAmount === 0 && styles.slotAmountZero]}
                >
                  {item.pendingAmount > 0 ? formatINR(item.pendingAmount) : '₹0 due'}
                </Text>
              </Pressable>
            );
          }}
        />
      </View>

      <View style={styles.detailSection}>
        <View style={styles.detailHeader}>
          <View>
            <Text style={styles.detailTitle}>
              {selectedDate === todayISO
                ? `Today (${formatDateIN(selectedDate)})`
                : formatDateIN(selectedDate)}
            </Text>
            <Text style={styles.detailSub}>
              Pending required: <Text style={styles.detailBold}>{formatINR(selectedSlot.pendingAmount)}</Text>
            </Text>
          </View>

          <Pressable
            onPress={() => onScheduleForDate(selectedDate)}
            style={styles.addDateBtn}
          >
            <Plus size={14} color={Palette.accent} />
            <Text style={styles.addDateText}>Add for date</Text>
          </Pressable>
        </View>

        {selectedSlot.cheques.length === 0 ? (
          <Text style={styles.emptyText}>No cheques scheduled for clearance on this date.</Text>
        ) : (
          <View style={styles.list}>
            {selectedSlot.cheques.map((cheque) => (
              <Pressable
                key={cheque.id}
                onPress={() => onViewDetails(cheque)}
                style={styles.chequeRow}
              >
                <View style={styles.chequeInfo}>
                  <Text style={styles.payeeText} numberOfLines={1}>
                    {cheque.payeeName}
                  </Text>
                  <View style={styles.chequeMeta}>
                    <Text style={styles.chequeNum}>#{cheque.chequeNumber}</Text>
                    <StatusPill status={cheque.status} />
                  </View>
                </View>
                <View style={styles.chequeRight}>
                  <Text style={styles.chequeAmt}>{formatINR(cheque.amount)}</Text>
                  {cheque.status === 'pending' && (
                    <Pressable
                      onPress={() => onMarkCleared(cheque)}
                      style={styles.clearQuickBtn}
                    >
                      <CheckCircle2 size={13} color={Palette.emeraldText} />
                      <Text style={styles.clearQuickText}>Clear</Text>
                    </Pressable>
                  )}
                </View>
              </Pressable>
            ))}
          </View>
        )}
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
    backgroundColor: '#F4F8FC',
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
    padding: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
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
    marginTop: 1,
  },
  stripBg: {
    backgroundColor: '#EEF3F8',
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
    paddingVertical: 10,
  },
  stripContent: {
    paddingHorizontal: 14,
    gap: 8,
  },
  dayCard: {
    width: 108,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surface,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  dayCardSelected: {
    borderColor: Palette.accent,
    backgroundColor: Palette.accentSoft,
  },
  dayTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weekday: {
    fontSize: 11,
    color: Palette.muted,
    fontWeight: '500',
  },
  weekdaySelected: {
    color: Palette.accent,
    fontWeight: '700',
  },
  countBadge: {
    backgroundColor: Palette.amberBg,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  countText: {
    fontSize: 10,
    fontWeight: '700',
    color: Palette.amberText,
    fontVariant: ['tabular-nums'],
  },
  shortDate: {
    marginTop: 3,
    fontSize: 14,
    fontWeight: '600',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  slotAmount: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '600',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  slotAmountZero: {
    color: Palette.placeholder,
    fontWeight: '500',
  },
  detailSection: {
    padding: 14,
    gap: 10,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  detailTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  detailSub: {
    fontSize: 12,
    color: Palette.muted,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  detailBold: {
    fontWeight: '600',
    color: Palette.ink,
  },
  addDateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: Palette.inputBorder,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: Palette.surface,
  },
  addDateText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.accent,
  },
  emptyText: {
    fontSize: 13,
    color: Palette.muted,
    paddingVertical: 8,
  },
  list: {
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    borderRadius: 8,
    overflow: 'hidden',
  },
  chequeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
    gap: 10,
  },
  chequeInfo: {
    flex: 1,
    gap: 4,
  },
  payeeText: {
    fontSize: 14,
    fontWeight: '600',
    color: Palette.ink,
  },
  chequeMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chequeNum: {
    fontSize: 12,
    color: Palette.muted,
    fontVariant: ['tabular-nums'],
  },
  chequeRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  chequeAmt: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  clearQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Palette.emeraldBg,
    borderWidth: 1,
    borderColor: Palette.emeraldBorder,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  clearQuickText: {
    fontSize: 11,
    fontWeight: '600',
    color: Palette.emeraldText,
  },
});
