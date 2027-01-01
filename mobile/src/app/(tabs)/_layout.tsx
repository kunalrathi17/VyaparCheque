import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Tabs } from 'expo-router';
import {
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Plus,
  ScrollText,
  Users,
} from 'lucide-react-native';
import { Palette } from '../../constants/palette';
import { useAuth } from '../../context/AuthContext';
import { useLedger } from '../../context/LedgerContext';
import { computeKpiSummary, getTodayISO } from '../../utils/cashflow';

function TopAppHeader() {
  const { user } = useAuth();
  const {
    isReady,
    cheques,
    profile,
    openCreateDrawer,
    setProfileModalOpen,
  } = useLedger();

  const businessLabel =
    profile?.businessName || user?.businessName || 'VyaparCheque';
  const accountSub = profile?.fullName || user?.email || '';

  return (
    <SafeAreaView style={styles.headerSafe} edges={['top']}>
      <View style={styles.headerBar}>
        <Pressable
          onPress={() => setProfileModalOpen(true)}
          style={styles.brandBtn}
        >
          <View style={styles.brandIcon}>
            <FileSpreadsheet size={18} color={Palette.white} />
          </View>
          <View style={styles.brandTextWrap}>
            <Text style={styles.brandTitle} numberOfLines={1}>
              {businessLabel}
            </Text>
            {accountSub ? (
              <Text style={styles.brandSub} numberOfLines={1}>
                {accountSub} · {cheques.length} active
              </Text>
            ) : (
              <Text style={styles.brandSub} numberOfLines={1}>
                Cheque &amp; Cashflow Ledger
              </Text>
            )}
          </View>
        </Pressable>

        <Pressable
          onPress={() => openCreateDrawer()}
          disabled={!isReady}
          style={[styles.recordBtn, !isReady && styles.recordBtnDisabled]}
        >
          <Plus size={16} color={Palette.white} />
          <Text style={styles.recordBtnText}>Record</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

export default function TabsLayout() {
  const { isReady, cheques, serverSummary } = useLedger();
  const todayISO = getTodayISO();

  const pendingBadgeCount = useMemo(() => {
    if (!isReady) return undefined;
    const summary = computeKpiSummary(cheques, todayISO, serverSummary);
    return summary.pendingCount > 0 ? summary.pendingCount : undefined;
  }, [cheques, isReady, serverSummary, todayISO]);

  return (
    <View style={styles.root}>
      <TopAppHeader />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: Palette.accent,
          tabBarInactiveTintColor: Palette.placeholder,
          tabBarStyle: {
            backgroundColor: Palette.surface,
            borderTopColor: Palette.borderSubtle,
            height: 60,
            paddingBottom: 6,
            paddingTop: 6,
          },
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '600',
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Overview',
            tabBarIcon: ({ color, size }) => (
              <LayoutDashboard size={size - 2} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="pending"
          options={{
            title: 'Pending',
            tabBarBadge: pendingBadgeCount,
            tabBarBadgeStyle: {
              backgroundColor: Palette.accent,
              color: Palette.white,
              fontSize: 10,
              fontWeight: '700',
            },
            tabBarIcon: ({ color, size }) => (
              <ScrollText size={size - 2} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="cleared"
          options={{
            title: 'Cleared',
            tabBarIcon: ({ color, size }) => (
              <CheckCircle2 size={size - 2} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="parties"
          options={{
            title: 'Parties',
            tabBarIcon: ({ color, size }) => <Users size={size - 2} color={color} />,
          }}
        />
        <Tabs.Screen
          name="reports"
          options={{
            title: 'Reports',
            tabBarIcon: ({ color, size }) => (
              <FileText size={size - 2} color={color} />
            ),
          }}
        />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Palette.canvas },
  headerSafe: {
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  brandBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTextWrap: { flex: 1 },
  brandTitle: { fontSize: 15, fontWeight: '700', color: Palette.ink },
  brandSub: { fontSize: 11, color: Palette.muted, marginTop: 1 },
  recordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Palette.accent,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
  },
  recordBtnDisabled: { opacity: 0.5 },
  recordBtnText: { fontSize: 13, fontWeight: '700', color: Palette.white },
});
