import { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Plus, Search, Users, X } from 'lucide-react-native';
import { Palette } from '../../constants/palette';
import { useLedger } from '../../context/LedgerContext';
import type { PartySummary } from '../../types/cheque';
import {
  computePartyLedgers,
  formatDateIN,
  formatINR,
} from '../../utils/cashflow';
import { LedgerErrorView, LedgerLoadingView } from '../../components/LedgerStateView';
import { StatusPill } from '../../components/StatusPill';

export default function PartiesTabScreen() {
  const {
    isLoading,
    isFailed,
    loadErrorMessage,
    isComplete,
    isLoadingMore,
    totalActiveCount,
    cheques,
    loadMoreCheques,
    openCreateDrawer,
    setDetailTarget,
  } = useLedger();

  const [search, setSearch] = useState('');
  const [selectedPartyKey, setSelectedPartyKey] = useState<string | null>(null);

  const parties = useMemo(() => computePartyLedgers(cheques), [cheques]);

  const filteredParties = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return parties;
    return parties.filter((p) => p.payeeName.toLowerCase().includes(q));
  }, [parties, search]);

  const activeParty: PartySummary | null = useMemo(
    () =>
      selectedPartyKey
        ? parties.find((p) => p.partyKey === selectedPartyKey) ?? null
        : null,
    [parties, selectedPartyKey]
  );

  if (isLoading) {
    return <LedgerLoadingView label="Loading party ledger..." />;
  }
  if (isFailed) {
    return <LedgerErrorView message={loadErrorMessage || 'Could not reach server.'} />;
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={filteredParties}
        keyExtractor={(item) => item.partyKey}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <View style={styles.titleRow}>
              <Users size={18} color={Palette.accent} />
              <Text style={styles.title}>Party Ledger ({filteredParties.length})</Text>
            </View>
            <Text style={styles.subtitle}>
              Vendor exposure, pending commitments, and cheque history grouped by party.
            </Text>

            {!isComplete && (
              <View style={styles.partialBanner}>
                <Text style={styles.partialText}>
                  Showing {cheques.length} of {totalActiveCount} loaded cheques.
                </Text>
                <Pressable
                  onPress={() => void loadMoreCheques()}
                  disabled={isLoadingMore}
                  style={styles.partialBtn}
                >
                  <Text style={styles.partialBtnText}>
                    {isLoadingMore ? 'Loading...' : 'Load Remaining'}
                  </Text>
                </Pressable>
              </View>
            )}

            <View style={styles.searchRow}>
              <Search size={16} color={Palette.placeholder} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Filter vendors or parties..."
                placeholderTextColor={Palette.placeholder}
                style={styles.searchInput}
              />
              {search.length > 0 && (
                <Pressable onPress={() => setSearch('')}>
                  <X size={16} color={Palette.muted} />
                </Pressable>
              )}
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => setSelectedPartyKey(item.partyKey)}
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
          >
            <View style={styles.cardTop}>
              <View style={styles.partyInfo}>
                <Text style={styles.partyName} numberOfLines={1}>
                  {item.payeeName}
                </Text>
                <Text style={styles.partyMeta}>
                  {item.totalCount} {item.totalCount === 1 ? 'cheque' : 'cheques'} · Last due{' '}
                  {formatDateIN(item.lastChequeDate)}
                </Text>
              </View>
              <View style={styles.pendingWrap}>
                <Text style={styles.pendingLabel}>Pending</Text>
                <Text
                  style={[
                    styles.pendingVal,
                    item.pendingAmount > 0 && { color: Palette.amberText },
                  ]}
                >
                  {formatINR(item.pendingAmount)}
                </Text>
              </View>
            </View>

            <View style={styles.metricsRow}>
              <Text style={styles.metricText}>
                Issued: <Text style={styles.metricBold}>{formatINR(item.totalIssuedAmount)}</Text>
              </Text>
              <Text style={styles.metricText}>
                Cleared: <Text style={styles.metricBold}>{formatINR(item.clearedAmount)}</Text>
              </Text>
              {item.bouncedCount > 0 && (
                <Text style={[styles.metricText, { color: Palette.roseText }]}>
                  Bounced: {item.bouncedCount}
                </Text>
              )}
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No parties found</Text>
            <Text style={styles.emptySub}>
              {search
                ? 'Try a different party name.'
                : 'Parties appear automatically as you record cheques.'}
            </Text>
          </View>
        }
      />

      {activeParty && (
        <Modal
          visible
          animationType="slide"
          onRequestClose={() => setSelectedPartyKey(null)}
        >
          <SafeAreaView style={styles.modalSafe} edges={['top', 'bottom']}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleWrap}>
                <Text style={styles.modalTitle} numberOfLines={1}>
                  {activeParty.payeeName}
                </Text>
                <Text style={styles.modalSub}>
                  {activeParty.totalCount} cheques · Issued {formatINR(activeParty.totalIssuedAmount)}
                </Text>
              </View>
              <Pressable
                onPress={() => setSelectedPartyKey(null)}
                style={styles.closeBtn}
              >
                <X size={20} color={Palette.ink} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll}>
              <View style={styles.modalKpis}>
                <View style={styles.modalKpiCell}>
                  <Text style={styles.modalKpiLabel}>Pending</Text>
                  <Text style={[styles.modalKpiValue, { color: Palette.amberText }]}>
                    {formatINR(activeParty.pendingAmount)}
                  </Text>
                </View>
                <View style={styles.modalKpiCell}>
                  <Text style={styles.modalKpiLabel}>Cleared</Text>
                  <Text style={[styles.modalKpiValue, { color: Palette.emeraldText }]}>
                    {formatINR(activeParty.clearedAmount)}
                  </Text>
                </View>
                <View style={styles.modalKpiCell}>
                  <Text style={styles.modalKpiLabel}>Bounced</Text>
                  <Text style={[styles.modalKpiValue, { color: Palette.roseText }]}>
                    {formatINR(activeParty.bouncedAmount)}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() => {
                  const payeeName = activeParty.payeeName;
                  setSelectedPartyKey(null);
                  openCreateDrawer({ defaultPayee: payeeName });
                }}
                style={styles.newForPartyBtn}
              >
                <Plus size={16} color={Palette.white} />
                <Text style={styles.newForPartyText}>
                  Issue Cheque for {activeParty.payeeName}
                </Text>
              </Pressable>

              <View style={styles.chequesList}>
                {activeParty.cheques.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => setDetailTarget(c)}
                    style={styles.chequeRow}
                  >
                    <View style={styles.chequeRowLeft}>
                      <View style={styles.chequeNoRow}>
                        <Text style={styles.chequeNo}>#{c.chequeNumber}</Text>
                        <StatusPill status={c.status} />
                      </View>
                      <Text style={styles.chequeDates}>
                        Issued {formatDateIN(c.issueDate)} · Due {formatDateIN(c.chequeDate)}
                      </Text>
                    </View>
                    <Text style={styles.chequeAmount}>{formatINR(c.amount)}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Palette.canvas },
  listContent: { padding: 14, gap: 10, paddingBottom: 32 },
  headerBlock: { gap: 10, marginBottom: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 16, fontWeight: '700', color: Palette.ink },
  subtitle: { fontSize: 12, color: Palette.muted, lineHeight: 17 },
  partialBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: Palette.accentSoft,
    borderWidth: 1,
    borderColor: Palette.accentBorder,
    borderRadius: 12,
    padding: 10,
  },
  partialText: { flex: 1, fontSize: 12, color: Palette.accent },
  partialBtn: {
    backgroundColor: Palette.accent,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  partialBtnText: { fontSize: 11, fontWeight: '700', color: Palette.white },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  searchInput: { flex: 1, fontSize: 14, color: Palette.ink, paddingVertical: 8 },
  card: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 14,
    padding: 13,
    gap: 10,
  },
  cardPressed: { opacity: 0.92 },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  partyInfo: { flex: 1, gap: 3 },
  partyName: { fontSize: 15, fontWeight: '700', color: Palette.ink },
  partyMeta: { fontSize: 12, color: Palette.muted },
  pendingWrap: { alignItems: 'flex-end' },
  pendingLabel: { fontSize: 11, fontWeight: '600', color: Palette.muted },
  pendingVal: {
    fontSize: 15,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSubtle,
    paddingTop: 8,
  },
  metricText: { fontSize: 12, color: Palette.muted },
  metricBold: { fontWeight: '700', color: Palette.ink, fontVariant: ['tabular-nums'] },
  emptyCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: Palette.ink },
  emptySub: { fontSize: 12, color: Palette.muted, textAlign: 'center' },
  modalSafe: { flex: 1, backgroundColor: Palette.canvas },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
  },
  modalTitleWrap: { flex: 1 },
  modalTitle: { fontSize: 17, fontWeight: '700', color: Palette.ink },
  modalSub: { fontSize: 12, color: Palette.muted, marginTop: 2 },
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
  modalScroll: { padding: 14, gap: 12, paddingBottom: 32 },
  modalKpis: {
    flexDirection: 'row',
    gap: 8,
  },
  modalKpiCell: {
    flex: 1,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 12,
    padding: 11,
    gap: 4,
  },
  modalKpiLabel: { fontSize: 11, fontWeight: '600', color: Palette.muted },
  modalKpiValue: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  newForPartyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Palette.accent,
    borderRadius: 11,
    minHeight: 44,
    paddingHorizontal: 14,
  },
  newForPartyText: { fontSize: 13, fontWeight: '700', color: Palette.white },
  chequesList: { gap: 8 },
  chequeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 12,
    padding: 12,
  },
  chequeRowLeft: { flex: 1, gap: 4 },
  chequeNoRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  chequeNo: {
    fontSize: 13,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
  chequeDates: { fontSize: 12, color: Palette.muted },
  chequeAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
  },
});
