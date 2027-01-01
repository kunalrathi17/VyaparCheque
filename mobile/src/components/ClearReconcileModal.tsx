import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { CheckCircle2, X } from 'lucide-react-native';
import { parseCurrencyToPaise } from '../../../shared/ledgerRules';
import { Palette } from '../constants/palette';
import { useLedger, type BulkActionResult } from '../context/LedgerContext';
import type { ChequeRecord } from '../types/cheque';
import { formatPaiseINR, getTodayISO } from '../utils/cashflow';
import { DatePickerField } from './DatePickerField';

export function ClearReconcileModal() {
  const {
    clearTarget,
    closeClearTarget,
    bankBalance,
    markChequeCleared,
    markChequesClearedBulk,
  } = useLedger();

  const targetCheques = useMemo(() => clearTarget?.cheques ?? [], [clearTarget]);
  if (!clearTarget || targetCheques.length === 0) return null;

  const modalKey = targetCheques.map((c) => c.id).join(',');

  return (
    <ClearReconcileModalContent
      key={modalKey}
      targetCheques={targetCheques}
      onDone={clearTarget.onDone}
      onClose={closeClearTarget}
      bankBalance={bankBalance}
      markChequeCleared={markChequeCleared}
      markChequesClearedBulk={markChequesClearedBulk}
    />
  );
}

function ClearReconcileModalContent({
  targetCheques,
  onDone,
  onClose,
  bankBalance,
  markChequeCleared,
  markChequesClearedBulk,
}: {
  targetCheques: ChequeRecord[];
  onDone?: (result: BulkActionResult) => void;
  onClose: (cancelled?: boolean) => void;
  bankBalance: number;
  markChequeCleared: (
    cheque: ChequeRecord,
    options?: { clearedDate?: string; deductFromBalance?: boolean }
  ) => Promise<BulkActionResult>;
  markChequesClearedBulk: (
    items: ChequeRecord[],
    options?: { clearedDate?: string; deductFromBalance?: boolean }
  ) => Promise<BulkActionResult>;
}) {
  const [clearedDate, setClearedDate] = useState(getTodayISO);
  const [deductFromBalance, setDeductFromBalance] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const totalPaise = useMemo(() => {
    let sum = 0n;
    for (const c of targetCheques) {
      const p = parseCurrencyToPaise(c.amount, { allowZero: true });
      if (p !== null) sum += p;
    }
    return sum;
  }, [targetCheques]);

  const currentBalancePaise = useMemo(
    () => parseCurrencyToPaise(bankBalance, { allowZero: true }) ?? 0n,
    [bankBalance]
  );

  const projectedBalancePaise = currentBalancePaise - totalPaise;

  const handleConfirm = async () => {
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const result =
        targetCheques.length === 1
          ? await markChequeCleared(targetCheques[0], {
              clearedDate,
              deductFromBalance,
            })
          : await markChequesClearedBulk(targetCheques, {
              clearedDate,
              deductFromBalance,
            });

      onDone?.(result);
      if (result.ok || result.updatedIds.length > 0) {
        onClose(false);
        return;
      }
      setErrorMsg(result.error || 'Could not reconcile selected cheques.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => onClose(true)}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <CheckCircle2 size={18} color={Palette.emeraldText} />
              <Text style={styles.title}>
                Clear {targetCheques.length}{' '}
                {targetCheques.length === 1 ? 'Cheque' : 'Cheques'}
              </Text>
            </View>
            <Pressable onPress={() => onClose(true)} style={styles.closeBtn}>
              <X size={18} color={Palette.muted} />
            </Pressable>
          </View>

          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>Total Clearance Amount</Text>
            <Text style={styles.summaryValue}>{formatPaiseINR(totalPaise)}</Text>
            {targetCheques.length === 1 ? (
              <Text style={styles.summarySub}>
                #{targetCheques[0].chequeNumber} · {targetCheques[0].payeeName}
              </Text>
            ) : (
              <Text style={styles.summarySub}>
                {targetCheques.length} pending cheques selected
              </Text>
            )}
          </View>

          <DatePickerField
            label="Actual Cleared Date"
            value={clearedDate}
            onChange={setClearedDate}
          />

          <View style={styles.switchRow}>
            <View style={styles.switchTextWrap}>
              <Text style={styles.switchTitle}>Deduct from Bank Balance</Text>
              <Text style={styles.switchSub}>
                {deductFromBalance
                  ? `${formatPaiseINR(currentBalancePaise)} → ${formatPaiseINR(projectedBalancePaise)}`
                  : 'Keep recorded bank balance unchanged'}
              </Text>
            </View>
            <Switch
              value={deductFromBalance}
              onValueChange={setDeductFromBalance}
              trackColor={{ false: Palette.border, true: Palette.accent }}
              thumbColor={Palette.white}
            />
          </View>

          {errorMsg && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          <View style={styles.actions}>
            <Pressable onPress={() => onClose(true)} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleConfirm}
              disabled={submitting}
              style={[styles.confirmBtn, submitting && styles.disabled]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={Palette.white} />
              ) : (
                <Text style={styles.confirmBtnText}>Confirm Clearance</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: 16,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 16, fontWeight: '700', color: Palette.ink },
  closeBtn: { padding: 4 },
  summaryBox: {
    backgroundColor: Palette.emeraldBg,
    borderWidth: 1,
    borderColor: Palette.emeraldBorder,
    borderRadius: 12,
    padding: 12,
    gap: 3,
  },
  summaryLabel: { fontSize: 11, fontWeight: '600', color: Palette.emeraldText },
  summaryValue: {
    fontSize: 22,
    fontWeight: '700',
    color: Palette.emeraldText,
    fontVariant: ['tabular-nums'],
  },
  summarySub: { fontSize: 12, color: Palette.emeraldText },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    borderRadius: 12,
    padding: 12,
  },
  switchTextWrap: { flex: 1, gap: 2 },
  switchTitle: { fontSize: 13, fontWeight: '700', color: Palette.ink },
  switchSub: {
    fontSize: 12,
    color: Palette.muted,
    fontVariant: ['tabular-nums'],
  },
  errorBox: {
    backgroundColor: Palette.roseBg,
    borderWidth: 1,
    borderColor: Palette.roseBorder,
    borderRadius: 10,
    padding: 9,
  },
  errorText: { fontSize: 12, fontWeight: '600', color: Palette.roseText },
  actions: { flexDirection: 'row', gap: 10 },
  cancelBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: { fontSize: 13, fontWeight: '600', color: Palette.ink },
  confirmBtn: {
    flex: 1.5,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: Palette.emeraldText,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: { fontSize: 13, fontWeight: '700', color: Palette.white },
  disabled: { opacity: 0.6 },
});
