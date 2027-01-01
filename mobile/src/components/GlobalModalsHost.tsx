import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { Palette } from '../constants/palette';
import { useLedger } from '../context/LedgerContext';
import { AccountProfileModal } from './AccountProfileModal';
import { BounceModal } from './BounceModal';
import { ChequeDetailModal } from './ChequeDetailModal';
import { ChequeFormModal } from './ChequeFormModal';
import { ClearReconcileModal } from './ClearReconcileModal';
import { ConfirmArchiveModal } from './ConfirmArchiveModal';
import { OpeningBalanceModal } from './OpeningBalanceModal';

export function GlobalModalsHost() {
  const { toast, dismissToast } = useLedger();
  const insets = useSafeAreaInsets();

  return (
    <>
      <ChequeFormModal />
      <ChequeDetailModal />
      <ClearReconcileModal />
      <BounceModal />
      <ConfirmArchiveModal />
      <OpeningBalanceModal />
      <AccountProfileModal />

      {toast && (
        <View
          pointerEvents="box-none"
          style={[styles.toastAnchor, { bottom: Math.max(76, insets.bottom + 64) }]}
        >
          <View
            style={[
              styles.toastCard,
              toast.kind === 'error'
                ? styles.toastError
                : toast.kind === 'info'
                  ? styles.toastInfo
                  : styles.toastSuccess,
            ]}
          >
            <Text style={styles.toastText} numberOfLines={2}>
              {toast.message}
            </Text>
            <Pressable onPress={dismissToast} style={styles.toastClose}>
              <X size={15} color={Palette.white} />
            </Pressable>
          </View>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  toastAnchor: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 99,
    alignItems: 'center',
  },
  toastCard: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    shadowColor: '#0F172A',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  toastSuccess: { backgroundColor: '#065F46' },
  toastError: { backgroundColor: '#9F1239' },
  toastInfo: { backgroundColor: '#1E293B' },
  toastText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Palette.white,
  },
  toastClose: { padding: 2 },
});
