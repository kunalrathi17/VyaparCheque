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
import { Archive, X } from 'lucide-react-native';
import { MAX_VOID_REASON_LENGTH } from '../../../shared/ledgerRules';
import { Palette } from '../constants/palette';
import { useLedger } from '../context/LedgerContext';
import type { ChequeRecord } from '../types/cheque';
import { formatINR } from '../utils/cashflow';

export function ConfirmArchiveModal() {
  const { archiveTarget, setArchiveTarget, archiveCheque } = useLedger();

  if (!archiveTarget) return null;

  return (
    <ConfirmArchiveModalContent
      key={archiveTarget.id}
      cheque={archiveTarget}
      onClose={() => setArchiveTarget(null)}
      onArchive={archiveCheque}
    />
  );
}

function ConfirmArchiveModalContent({
  cheque,
  onClose,
  onArchive,
}: {
  cheque: ChequeRecord;
  onClose: () => void;
  onArchive: (cheque: ChequeRecord, reason?: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await onArchive(cheque, reason.trim() || 'Voided by user');
      if (res.ok) {
        onClose();
        return;
      }
      setErrorMsg(res.error || 'Could not archive cheque.');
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
              <Archive size={18} color={Palette.roseText} />
              <Text style={styles.title}>Archive / Void Cheque</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={18} color={Palette.muted} />
            </Pressable>
          </View>

          <Text style={styles.description}>
            Cheque #{cheque.chequeNumber} ({cheque.payeeName} ·{' '}
            {formatINR(cheque.amount)}) will be removed from active cashflow totals while
            keeping its entry in server audit history.
          </Text>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Reason (Optional)</Text>
            <TextInput
              value={reason}
              onChangeText={setReason}
              maxLength={MAX_VOID_REASON_LENGTH}
              placeholder="e.g. Duplicate entry or spoilt leaf"
              placeholderTextColor={Palette.placeholder}
              style={styles.input}
            />
          </View>

          {errorMsg && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>Keep Cheque</Text>
            </Pressable>
            <Pressable
              onPress={handleConfirm}
              disabled={submitting}
              style={[styles.confirmBtn, submitting && styles.disabled]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={Palette.white} />
              ) : (
                <Text style={styles.confirmBtnText}>Archive Cheque</Text>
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
  description: { fontSize: 13, lineHeight: 19, color: Palette.muted },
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
    flex: 1.2,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: Palette.roseText,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: { fontSize: 13, fontWeight: '700', color: Palette.white },
  disabled: { opacity: 0.6 },
});
