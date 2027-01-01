import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, Ban, CheckCircle2, XCircle } from 'lucide-react-native';
import { Palette } from '../constants/palette';
import type { ChequeRecord } from '../types/cheque';
import { formatDateIN, formatINR, getTimingStatus } from '../utils/cashflow';
import { TimingPill } from './StatusPill';

interface NeedsActionListProps {
  overdueCheques: ChequeRecord[];
  overdueSummaryCount?: number;
  overdueSummaryAmount?: number;
  isComplete: boolean;
  totalActiveCount: number;
  loadedCount: number;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  todayISO: string;
  onMarkCleared: (cheque: ChequeRecord) => void;
  onMarkBounced: (cheque: ChequeRecord) => void;
  onMarkCancelled: (cheque: ChequeRecord) => void;
  onViewDetails: (cheque: ChequeRecord) => void;
}

export function NeedsActionList({
  overdueCheques,
  overdueSummaryCount,
  overdueSummaryAmount,
  isComplete,
  totalActiveCount,
  loadedCount,
  isLoadingMore,
  onLoadMore,
  todayISO,
  onMarkCleared,
  onMarkBounced,
  onMarkCancelled,
  onViewDetails,
}: NeedsActionListProps) {
  const displayCount = overdueSummaryCount ?? overdueCheques.length;
  const displayTotal =
    overdueSummaryAmount ?? overdueCheques.reduce((sum, c) => sum + c.amount, 0);
  const hasOverdue = displayCount > 0;

  return (
    <View style={[styles.card, hasOverdue && styles.cardOverdue]}>
      <View style={[styles.header, hasOverdue && styles.headerOverdue]}>
        <View style={styles.titleRow}>
          <View style={[styles.iconBox, hasOverdue && styles.iconBoxOverdue]}>
            <AlertCircle size={16} color={hasOverdue ? Palette.amberText : Palette.emeraldText} />
          </View>
          <View style={styles.titleWrap}>
            <Text style={styles.title}>Overdue Pending</Text>
            <Text style={styles.countText}>
              {displayCount} {displayCount === 1 ? 'cheque' : 'cheques'} · {formatINR(displayTotal)}
            </Text>
          </View>
        </View>
      </View>

      {overdueCheques.length === 0 ? (
        !isComplete ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>
              {displayCount > 0
                ? `${displayCount} overdue ${displayCount === 1 ? 'cheque is' : 'cheques are'} in older pages.`
                : `Showing latest ${loadedCount} of ${totalActiveCount} cheques.`}
            </Text>
            <Text style={styles.emptySub}>
              Load remaining ledger rows before treating past-due items as reconciled.
            </Text>
            <Pressable
              disabled={isLoadingMore}
              onPress={onLoadMore}
              style={styles.loadMoreBtn}
            >
              <Text style={styles.loadMoreText}>
                {isLoadingMore ? 'Loading remaining…' : 'Load remaining cheques'}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.emptyBox}>
            <Text style={styles.emptySub}>
              No overdue pending cheques. All past-due entries are reconciled.
            </Text>
          </View>
        )
      ) : (
        <View style={styles.list}>
          {overdueCheques.map((cheque, idx) => {
            const timing = getTimingStatus(cheque, todayISO);
            return (
              <View
                key={cheque.id}
                style={[styles.row, idx < overdueCheques.length - 1 && styles.rowBorder]}
              >
                <Pressable onPress={() => onViewDetails(cheque)} style={styles.rowTop}>
                  <View style={styles.rowLeft}>
                    <Text style={styles.payee} numberOfLines={1}>
                      {cheque.payeeName}
                    </Text>
                    <View style={styles.metaLine}>
                      <Text style={styles.meta}>
                        #{cheque.chequeNumber} · {formatDateIN(cheque.chequeDate)}
                      </Text>
                      <TimingPill category={timing.category} label={timing.label} />
                    </View>
                  </View>
                  <Text style={styles.amount}>{formatINR(cheque.amount)}</Text>
                </Pressable>

                <View style={styles.actionsRow}>
                  <Pressable
                    onPress={() => onMarkCleared(cheque)}
                    style={[styles.actionBtn, styles.clearBtn]}
                  >
                    <CheckCircle2 size={14} color={Palette.emeraldText} />
                    <Text style={styles.clearBtnText}>Clear</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => onMarkBounced(cheque)}
                    style={[styles.actionBtn, styles.bounceBtn]}
                  >
                    <XCircle size={14} color={Palette.roseText} />
                    <Text style={styles.bounceBtnText}>Bounce</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => onMarkCancelled(cheque)}
                    style={[styles.actionBtn, styles.cancelBtn]}
                  >
                    <Ban size={14} color={Palette.muted} />
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      )}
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
  cardOverdue: {
    borderColor: '#E7D0A8',
  },
  header: {
    backgroundColor: '#F5F8FA',
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
    padding: 14,
  },
  headerOverdue: {
    backgroundColor: '#FFFBEB',
    borderBottomColor: Palette.amberBorder,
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
    backgroundColor: Palette.emeraldBg,
    borderWidth: 1,
    borderColor: Palette.emeraldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxOverdue: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
  },
  titleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: Palette.ink,
  },
  countText: {
    fontSize: 12,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  emptyBox: {
    padding: 18,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: Palette.ink,
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 12,
    color: Palette.muted,
    textAlign: 'center',
  },
  loadMoreBtn: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: Palette.inputBorder,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Palette.surface,
  },
  loadMoreText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.accent,
  },
  list: {},
  row: {
    padding: 14,
    gap: 10,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  rowLeft: {
    flex: 1,
    gap: 4,
  },
  payee: {
    fontSize: 15,
    fontWeight: '600',
    color: Palette.ink,
  },
  metaLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  meta: {
    fontSize: 12,
    color: Palette.muted,
    fontVariant: ['tabular-nums'],
  },
  amount: {
    fontSize: 16,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    height: 36,
    borderRadius: 7,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  clearBtn: {
    backgroundColor: Palette.emeraldBg,
    borderColor: Palette.emeraldBorder,
  },
  clearBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.emeraldText,
  },
  bounceBtn: {
    backgroundColor: Palette.roseBg,
    borderColor: Palette.roseBorder,
  },
  bounceBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.roseText,
  },
  cancelBtn: {
    backgroundColor: Palette.surface,
    borderColor: Palette.border,
  },
  cancelBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.muted,
  },
});
