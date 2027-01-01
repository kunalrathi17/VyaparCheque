import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Archive,
  Ban,
  CheckCircle2,
  Copy,
  History,
  Image as ImageIcon,
  Pencil,
  X,
  XCircle,
} from 'lucide-react-native';
import { Palette } from '../constants/palette';
import { useLedger } from '../context/LedgerContext';
import type { ChequeRecord } from '../types/cheque';
import {
  formatDateIN,
  formatDateTimeIN,
  formatINR,
  getTimingStatus,
  getTodayISO,
} from '../utils/cashflow';
import { StatusPill, TimingPill } from './StatusPill';

export function ChequeDetailModal() {
  const { detailTarget, setDetailTarget, cheques } = useLedger();

  const liveCheque = detailTarget
    ? cheques.find((c) => c.id === detailTarget.id) ?? detailTarget
    : null;

  if (!liveCheque) return null;

  return (
    <ChequeDetailModalContent
      key={liveCheque.id}
      liveCheque={liveCheque}
      onClose={() => setDetailTarget(null)}
    />
  );
}

function ChequeDetailModalContent({
  liveCheque,
  onClose,
}: {
  liveCheque: ChequeRecord;
  onClose: () => void;
}) {
  const {
    eventsByChequeId,
    loadChequeDetail,
    openEditDrawer,
    openDuplicateDrawer,
    requestClearReconcile,
    setBounceTarget,
    markChequeCancelled,
    setArchiveTarget,
  } = useLedger();

  const [loadingDetail, setLoadingDetail] = useState(true);
  const [photoZoomOpen, setPhotoZoomOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const chequeId = liveCheque.id;

  useEffect(() => {
    let active = true;
    void loadChequeDetail(chequeId).finally(() => {
      if (active) setLoadingDetail(false);
    });
    return () => {
      active = false;
    };
  }, [chequeId, loadChequeDetail]);

  const todayISO = getTodayISO();
  const timing = getTimingStatus(liveCheque, todayISO);
  const events = eventsByChequeId[liveCheque.id] ?? [];

  const handleCancelCheque = async () => {
    setCancelling(true);
    try {
      await markChequeCancelled(liveCheque);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.headerNumber}>Cheque #{liveCheque.chequeNumber}</Text>
            <Text style={styles.headerPayee} numberOfLines={1}>
              {liveCheque.payeeName}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityLabel="Close detail"
          >
            <X size={20} color={Palette.ink} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.heroCard}>
            <View style={styles.pillRow}>
              <StatusPill status={liveCheque.status} />
              {liveCheque.status === 'pending' && (
                <TimingPill category={timing.category} label={timing.label} />
              )}
            </View>
            <Text style={styles.heroAmount}>{formatINR(liveCheque.amount)}</Text>
            <Text style={styles.heroSub}>
              Payee: {liveCheque.payeeName} · Cheque Date {formatDateIN(liveCheque.chequeDate)}
            </Text>
          </View>

          <View style={styles.detailCard}>
            <Text style={styles.sectionTitle}>Cheque Schedule &amp; Settlement</Text>
            <DetailRow label="Cheque Number" value={`#${liveCheque.chequeNumber}`} mono />
            <DetailRow label="Issue Date" value={formatDateIN(liveCheque.issueDate)} />
            <DetailRow label="Cheque Date" value={formatDateIN(liveCheque.chequeDate)} />
            {liveCheque.clearedDate && (
              <DetailRow label="Cleared Date" value={formatDateIN(liveCheque.clearedDate)} />
            )}
            {liveCheque.bounceDate && (
              <DetailRow label="Bounce Date" value={formatDateIN(liveCheque.bounceDate)} />
            )}
            {liveCheque.bounceReason && (
              <DetailRow label="Bounce Reason" value={liveCheque.bounceReason} />
            )}
            <DetailRow
              label="Notes / Reference"
              value={liveCheque.notes || 'No remarks added'}
            />
            <DetailRow label="Last Updated" value={formatDateTimeIN(liveCheque.updatedAt)} />
          </View>

          {(liveCheque.hasPhoto || liveCheque.photoDataUrl || loadingDetail) && (
            <View style={styles.detailCard}>
              <View style={styles.sectionHeaderRow}>
                <ImageIcon size={16} color={Palette.accent} />
                <Text style={styles.sectionTitle}>Cheque Leaf Photo</Text>
              </View>
              {loadingDetail && !liveCheque.photoDataUrl ? (
                <View style={styles.centerBox}>
                  <ActivityIndicator size="small" color={Palette.accent} />
                  <Text style={styles.mutedText}>Loading cheque photo...</Text>
                </View>
              ) : liveCheque.photoDataUrl ? (
                <Pressable onPress={() => setPhotoZoomOpen(true)}>
                  <Image
                    source={{ uri: liveCheque.photoDataUrl }}
                    style={styles.photoThumb}
                    resizeMode="cover"
                  />
                  <Text style={styles.tapHint}>Tap image to inspect full size</Text>
                </Pressable>
              ) : (
                <Text style={styles.mutedText}>No photo stored on server.</Text>
              )}
            </View>
          )}

          <View style={styles.detailCard}>
            <View style={styles.sectionHeaderRow}>
              <History size={16} color={Palette.accent} />
              <Text style={styles.sectionTitle}>Audit History</Text>
            </View>
            {loadingDetail && events.length === 0 ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="small" color={Palette.accent} />
                <Text style={styles.mutedText}>Loading history...</Text>
              </View>
            ) : events.length === 0 ? (
              <Text style={styles.mutedText}>No audit events recorded yet.</Text>
            ) : (
              <View style={styles.eventsList}>
                {events.map((ev) => (
                  <View key={ev.id} style={styles.eventItem}>
                    <View style={styles.eventTop}>
                      <Text style={styles.eventAction}>
                        {ev.action.charAt(0).toUpperCase() + ev.action.slice(1)}
                      </Text>
                      <Text style={styles.eventDate}>{formatDateTimeIN(ev.createdAt)}</Text>
                    </View>
                    {ev.reason ? (
                      <Text style={styles.eventReason}>{ev.reason}</Text>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
          </View>

          {liveCheque.status === 'pending' && (
            <View style={styles.actionCard}>
              <Text style={styles.sectionTitle}>Settlement Actions</Text>
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => requestClearReconcile([liveCheque])}
                  style={[styles.primaryActionBtn, styles.clearBtn]}
                >
                  <CheckCircle2 size={16} color={Palette.white} />
                  <Text style={styles.primaryActionText}>Mark Cleared</Text>
                </Pressable>
                <Pressable
                  onPress={() => setBounceTarget(liveCheque)}
                  style={[styles.outlineActionBtn, styles.bounceBtn]}
                >
                  <XCircle size={16} color={Palette.roseText} />
                  <Text style={styles.bounceText}>Bounced</Text>
                </Pressable>
                <Pressable
                  onPress={handleCancelCheque}
                  disabled={cancelling}
                  style={styles.outlineActionBtn}
                >
                  <Ban size={15} color={Palette.muted} />
                  <Text style={styles.cancelText}>
                    {cancelling ? 'Cancelling...' : 'Cancel'}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          <View style={styles.actionCard}>
            <Text style={styles.sectionTitle}>Record Management</Text>
            <View style={styles.actionRow}>
              <Pressable
                onPress={() => {
                  onClose();
                  openEditDrawer(liveCheque);
                }}
                style={styles.outlineActionBtn}
              >
                <Pencil size={15} color={Palette.accent} />
                <Text style={styles.editText}>Edit</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  onClose();
                  openDuplicateDrawer(liveCheque);
                }}
                style={styles.outlineActionBtn}
              >
                <Copy size={15} color={Palette.ink} />
                <Text style={styles.neutralText}>Duplicate</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  onClose();
                  setArchiveTarget(liveCheque);
                }}
                style={[styles.outlineActionBtn, styles.bounceBtn]}
              >
                <Archive size={15} color={Palette.roseText} />
                <Text style={styles.bounceText}>Archive</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>

        {liveCheque.photoDataUrl && (
          <Modal
            visible={photoZoomOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setPhotoZoomOpen(false)}
          >
            <View style={styles.zoomOverlay}>
              <Pressable
                onPress={() => setPhotoZoomOpen(false)}
                style={styles.zoomCloseBtn}
              >
                <X size={22} color={Palette.white} />
              </Pressable>
              <Image
                source={{ uri: liveCheque.photoDataUrl }}
                style={styles.zoomImage}
                resizeMode="contain"
              />
            </View>
          </Modal>
        )}
      </SafeAreaView>
    </Modal>
  );
}

function DetailRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, mono && styles.mono]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Palette.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
  },
  headerTextWrap: { flex: 1 },
  headerNumber: {
    fontSize: 17,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  headerPayee: { fontSize: 13, color: Palette.muted, marginTop: 2 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
  },
  scrollContent: { padding: 14, gap: 12, paddingBottom: 32 },
  heroCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  pillRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  heroAmount: {
    fontSize: 28,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  heroSub: { fontSize: 13, color: Palette.muted },
  detailCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: Palette.ink },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 14,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSubtle,
  },
  detailLabel: { fontSize: 12, fontWeight: '600', color: Palette.muted, flexShrink: 0 },
  detailValue: {
    fontSize: 13,
    fontWeight: '500',
    color: Palette.ink,
    flex: 1,
    textAlign: 'right',
  },
  mono: { fontVariant: ['tabular-nums'], fontWeight: '700' },
  centerBox: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  mutedText: { fontSize: 12, color: Palette.muted },
  photoThumb: {
    width: '100%',
    height: 190,
    borderRadius: 10,
    backgroundColor: Palette.surfaceSubtle,
  },
  tapHint: {
    fontSize: 11,
    color: Palette.accent,
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
  eventsList: { gap: 8 },
  eventItem: {
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    borderRadius: 10,
    padding: 10,
    gap: 4,
  },
  eventTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  eventAction: { fontSize: 12, fontWeight: '700', color: Palette.ink },
  eventDate: { fontSize: 11, color: Palette.muted, fontVariant: ['tabular-nums'] },
  eventReason: { fontSize: 12, color: Palette.muted },
  actionCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    flexGrow: 1,
  },
  clearBtn: { backgroundColor: Palette.emeraldText },
  primaryActionText: { fontSize: 13, fontWeight: '700', color: Palette.white },
  outlineActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.white,
    flexGrow: 1,
  },
  bounceBtn: { borderColor: Palette.roseBorder, backgroundColor: Palette.roseBg },
  bounceText: { fontSize: 13, fontWeight: '700', color: Palette.roseText },
  cancelText: { fontSize: 13, fontWeight: '600', color: Palette.muted },
  editText: { fontSize: 13, fontWeight: '700', color: Palette.accent },
  neutralText: { fontSize: 13, fontWeight: '600', color: Palette.ink },
  zoomOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  zoomCloseBtn: {
    position: 'absolute',
    top: 48,
    right: 20,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  zoomImage: { width: '100%', height: '82%' },
});
