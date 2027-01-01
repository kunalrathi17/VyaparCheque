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
import { CheckCircle2, Landmark, X } from 'lucide-react-native';
import {
  MAX_CURRENCY_AMOUNT,
  paiseToRupeesNumber,
  parseCurrencyToPaise,
} from '../../../shared/ledgerRules';
import { Palette } from '../constants/palette';
import { useLedger } from '../context/LedgerContext';
import { formatDateIN, formatINR, getTodayISO } from '../utils/cashflow';

export function OpeningBalanceModal() {
  const {
    shouldPromptOpeningBalance,
    bankBalance,
    updateBankBalance,
    confirmBankBalance,
    dismissOpeningBalancePrompt,
    profileModalOpen,
    drawerTarget,
    detailTarget,
    clearTarget,
    bounceTarget,
    archiveTarget,
  } = useLedger();

  const visible =
    shouldPromptOpeningBalance &&
    !profileModalOpen &&
    !drawerTarget &&
    !detailTarget &&
    !clearTarget &&
    !bounceTarget &&
    !archiveTarget;

  if (!visible) return null;

  const todayISO = getTodayISO();

  return (
    <OpeningBalanceModalContent
      key={`${todayISO}:${bankBalance}`}
      todayISO={todayISO}
      bankBalance={bankBalance}
      onUpdateBalance={updateBankBalance}
      onConfirmBalance={confirmBankBalance}
      onDismiss={() => dismissOpeningBalancePrompt(todayISO)}
    />
  );
}

function OpeningBalanceModalContent({
  todayISO,
  bankBalance,
  onUpdateBalance,
  onConfirmBalance,
  onDismiss,
}: {
  todayISO: string;
  bankBalance: number;
  onUpdateBalance: (balance: number, promptDate?: string) => Promise<{ ok: boolean; error?: string }>;
  onConfirmBalance: (promptDate?: string) => Promise<{ ok: boolean; error?: string }>;
  onDismiss: () => void;
}) {
  const [draft, setDraft] = useState(String(bankBalance));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSaveNewBalance = async () => {
    const paise = parseCurrencyToPaise(draft, { allowZero: true });
    if (paise === null) {
      setErrorMsg(`Enter a valid balance between ₹0 and ${formatINR(MAX_CURRENCY_AMOUNT)}.`);
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await onUpdateBalance(paiseToRupeesNumber(paise), todayISO);
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not update opening balance.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleKeepSame = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await onConfirmBalance(todayISO);
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not confirm opening balance.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Landmark size={18} color={Palette.accent} />
              <Text style={styles.title}>Daily Opening Bank Balance</Text>
            </View>
            <Pressable onPress={onDismiss} style={styles.closeBtn}>
              <X size={18} color={Palette.muted} />
            </Pressable>
          </View>

          <Text style={styles.subtitle}>
            As of {formatDateIN(todayISO)} · Confirm or update your available bank balance so today&apos;s
            coverage matches your actual account.
          </Text>

          <View style={styles.currentBox}>
            <Text style={styles.currentLabel}>Currently Recorded</Text>
            <Text style={styles.currentValue}>{formatINR(bankBalance)}</Text>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Today&apos;s Opening Balance (₹)</Text>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={Palette.placeholder}
              style={styles.input}
            />
          </View>

          {errorMsg && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          <Pressable
            onPress={handleSaveNewBalance}
            disabled={busy}
            style={[styles.primaryBtn, busy && styles.disabled]}
          >
            {busy ? (
              <ActivityIndicator size="small" color={Palette.white} />
            ) : (
              <Text style={styles.primaryBtnText}>Update &amp; Confirm Balance</Text>
            )}
          </Pressable>

          <View style={styles.secondaryRow}>
            <Pressable
              onPress={handleKeepSame}
              disabled={busy}
              style={styles.confirmSameBtn}
            >
              <CheckCircle2 size={14} color={Palette.accent} />
              <Text style={styles.confirmSameText}>Keep {formatINR(bankBalance)}</Text>
            </Pressable>
            <Pressable onPress={onDismiss} disabled={busy} style={styles.laterBtn}>
              <Text style={styles.laterText}>Later</Text>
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
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: 16,
    gap: 13,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  title: { fontSize: 16, fontWeight: '700', color: Palette.ink },
  closeBtn: { padding: 4 },
  subtitle: { fontSize: 12, lineHeight: 18, color: Palette.muted },
  currentBox: {
    backgroundColor: Palette.accentSoft,
    borderWidth: 1,
    borderColor: Palette.accentBorder,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  currentLabel: { fontSize: 12, fontWeight: '600', color: Palette.accent },
  currentValue: {
    fontSize: 17,
    fontWeight: '700',
    color: Palette.accent,
    fontVariant: ['tabular-nums'],
  },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600', color: Palette.ink },
  input: {
    minHeight: 44,
    backgroundColor: Palette.white,
    borderWidth: 1,
    borderColor: Palette.inputBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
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
  primaryBtn: {
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: Palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700', color: Palette.white },
  secondaryRow: { flexDirection: 'row', gap: 8 },
  confirmSameBtn: {
    flex: 2,
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Palette.accentBorder,
    backgroundColor: Palette.accentSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  confirmSameText: { fontSize: 12, fontWeight: '700', color: Palette.accent },
  laterBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  laterText: { fontSize: 12, fontWeight: '600', color: Palette.muted },
  disabled: { opacity: 0.6 },
});
