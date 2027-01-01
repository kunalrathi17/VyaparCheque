import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { X, XCircle } from 'lucide-react-native';
import { MAX_BOUNCE_REASON_LENGTH } from '../../../shared/ledgerRules';
import { Palette } from '../constants/palette';
import { useLedger } from '../context/LedgerContext';
import type { ChequeRecord } from '../types/cheque';
import { formatINR, getTodayISO } from '../utils/cashflow';
import { DatePickerField } from './DatePickerField';

const COMMON_BOUNCE_REASONS = [
  'Insufficient funds',
  'Signature differs',
  'Exceeds arrangement',
  'Payment stopped by drawer',
  'Cheque post-dated / stale',
];

export function BounceModal() {
  const { bounceTarget, setBounceTarget, markChequeBounced } = useLedger();

  if (!bounceTarget) return null;

  return (
    <BounceModalContent
      key={bounceTarget.id}
      cheque={bounceTarget}
      onClose={() => setBounceTarget(null)}
      onConfirm={markChequeBounced}
    />
  );
}

function BounceModalContent({
  cheque,
  onClose,
  onConfirm,
}: {
  cheque: ChequeRecord;
  onClose: () => void;
  onConfirm: (
    cheque: ChequeRecord,
    reason: string,
    date: string
  ) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [bounceDate, setBounceDate] = useState(getTodayISO);
  const [bounceReason, setBounceReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    const clean = bounceReason.trim();
    if (!clean) {
      setErrorMsg('Enter or select a bounce reason.');
      return;
    }
    if (clean.length > MAX_BOUNCE_REASON_LENGTH) {
      setErrorMsg(`Bounce reason must be ${MAX_BOUNCE_REASON_LENGTH} characters or less.`);
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await onConfirm(cheque, clean, bounceDate);
      if (res.ok) {
        onClose();
        return;
      }
      setErrorMsg(res.error || 'Could not record bounce.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <XCircle size={18} color={Palette.roseText} />
              <Text style={styles.title}>Mark Cheque Bounced</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={18} color={Palette.muted} />
            </Pressable>
          </View>

          <View style={styles.summaryBox}>
            <Text style={styles.summaryTitle}>
              #{cheque.chequeNumber} · {cheque.payeeName}
            </Text>
            <Text style={styles.summarySub}>{formatINR(cheque.amount)}</Text>
          </View>

          <DatePickerField
            label="Bounce Date"
            value={bounceDate}
            onChange={setBounceDate}
          />

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Bounce Reason *</Text>
            <TextInput
              value={bounceReason}
              onChangeText={setBounceReason}
              maxLength={MAX_BOUNCE_REASON_LENGTH}
              placeholder="e.g. Insufficient funds"
              placeholderTextColor={Palette.placeholder}
              style={styles.input}
            />
            <View style={styles.chipsWrap}>
              {COMMON_BOUNCE_REASONS.map((reason) => (
                <Pressable
                  key={reason}
                  onPress={() => setBounceReason(reason)}
                  style={styles.chip}
                >
                  <Text style={styles.chipText}>{reason}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {errorMsg && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={styles.cancelBtn}>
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
                <Text style={styles.confirmBtnText}>Record Bounce</Text>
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
    backgroundColor: Palette.roseBg,
    borderWidth: 1,
    borderColor: Palette.roseBorder,
    borderRadius: 12,
    padding: 12,
    gap: 3,
  },
  summaryTitle: { fontSize: 13, fontWeight: '700', color: Palette.roseText },
  summarySub: {
    fontSize: 16,
    fontWeight: '700',
    color: Palette.roseText,
    fontVariant: ['tabular-nums'],
  },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600', color: Palette.ink },
  input: {
    minHeight: 42,
    backgroundColor: Palette.white,
    borderWidth: 1,
    borderColor: Palette.inputBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    color: Palette.ink,
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  chip: {
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  chipText: { fontSize: 11, fontWeight: '600', color: Palette.muted },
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
    flex: 1.4,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: Palette.roseText,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: { fontSize: 13, fontWeight: '700', color: Palette.white },
  disabled: { opacity: 0.6 },
});
