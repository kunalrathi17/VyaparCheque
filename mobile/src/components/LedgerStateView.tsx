import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, RefreshCw } from 'lucide-react-native';
import { Palette } from '../constants/palette';
import { useLedger } from '../context/LedgerContext';

export function LedgerLoadingView({ label = 'Loading your ledger...' }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={Palette.accent} />
      <Text style={styles.loadingTitle}>{label}</Text>
      <Text style={styles.sub}>Syncing securely from VyaparCheque server</Text>
    </View>
  );
}

export function LedgerErrorView({ message }: { message: string }) {
  const { retryLoad } = useLedger();

  return (
    <View style={styles.center}>
      <View style={styles.errorIcon}>
        <AlertCircle size={24} color={Palette.roseText} />
      </View>
      <Text style={styles.errorTitle}>Could not load ledger</Text>
      <Text style={styles.errorSub}>{message}</Text>
      <Pressable onPress={() => void retryLoad()} style={styles.retryBtn}>
        <RefreshCw size={15} color={Palette.white} />
        <Text style={styles.retryText}>Retry Loading</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: Palette.canvas,
    gap: 10,
  },
  loadingTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Palette.ink,
    marginTop: 6,
  },
  sub: { fontSize: 12, color: Palette.muted, textAlign: 'center' },
  errorIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: Palette.roseBg,
    borderWidth: 1,
    borderColor: Palette.roseBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorTitle: { fontSize: 16, fontWeight: '700', color: Palette.ink },
  errorSub: {
    fontSize: 13,
    color: Palette.muted,
    textAlign: 'center',
    lineHeight: 19,
  },
  retryBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Palette.accent,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  retryText: { fontSize: 13, fontWeight: '700', color: Palette.white },
});
