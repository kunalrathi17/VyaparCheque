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
import { Building2, LogOut, ShieldCheck, User, X } from 'lucide-react-native';
import { Palette } from '../constants/palette';
import { useAuth } from '../context/AuthContext';
import { useLedger } from '../context/LedgerContext';

export function AccountProfileModal() {
  const { user, signOut } = useAuth();
  const { profileModalOpen, setProfileModalOpen, profile, updateProfile } = useLedger();

  if (!profileModalOpen) return null;

  const initialFullName = profile?.fullName || user?.fullName || '';
  const initialBusinessName = profile?.businessName || user?.businessName || '';
  const formKey = `${user?.id ?? 'anon'}:${initialFullName}:${initialBusinessName}`;

  return (
    <AccountProfileModalContent
      key={formKey}
      userEmail={user?.email}
      initialFullName={initialFullName}
      initialBusinessName={initialBusinessName}
      onClose={() => setProfileModalOpen(false)}
      onSave={updateProfile}
      onSignOut={signOut}
    />
  );
}

function AccountProfileModalContent({
  userEmail,
  initialFullName,
  initialBusinessName,
  onClose,
  onSave,
  onSignOut,
}: {
  userEmail?: string;
  initialFullName: string;
  initialBusinessName: string;
  onClose: () => void;
  onSave: (profile: { fullName: string; businessName: string }) => Promise<{ ok: boolean; error?: string }>;
  onSignOut: () => Promise<void>;
}) {
  const [fullName, setFullName] = useState(initialFullName);
  const [businessName, setBusinessName] = useState(initialBusinessName);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSave = async () => {
    const cleanBusiness = businessName.trim();
    const cleanFull = fullName.trim();
    if (!cleanBusiness) {
      setErrorMsg('Business or company name cannot be empty.');
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      const res = await onSave({
        fullName: cleanFull,
        businessName: cleanBusiness,
      });
      if (res.ok) {
        onClose();
        return;
      }
      setErrorMsg(res.error || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      onClose();
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Building2 size={18} color={Palette.accent} />
              <Text style={styles.title}>Account &amp; Business Profile</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={18} color={Palette.muted} />
            </Pressable>
          </View>

          {userEmail && (
            <View style={styles.emailBanner}>
              <ShieldCheck size={15} color={Palette.emeraldText} />
              <Text style={styles.emailText} numberOfLines={1}>
                Signed in as {userEmail}
              </Text>
            </View>
          )}

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Building2 size={13} color={Palette.muted} />
              <Text style={styles.label}>Business / Account Name *</Text>
            </View>
            <TextInput
              value={businessName}
              onChangeText={setBusinessName}
              maxLength={120}
              placeholder="e.g. Shree Laxmi Traders"
              placeholderTextColor={Palette.placeholder}
              style={styles.input}
            />
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <User size={13} color={Palette.muted} />
              <Text style={styles.label}>Your Name</Text>
            </View>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              maxLength={120}
              placeholder="Owner / Accountant name"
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
              <Text style={styles.cancelBtnText}>Close</Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={[styles.saveBtn, saving && styles.disabled]}
            >
              {saving ? (
                <ActivityIndicator size="small" color={Palette.white} />
              ) : (
                <Text style={styles.saveBtnText}>Save Profile</Text>
              )}
            </Pressable>
          </View>

          <Pressable
            onPress={handleSignOut}
            disabled={signingOut}
            style={styles.signOutBtn}
          >
            <LogOut size={16} color={Palette.roseText} />
            <Text style={styles.signOutText}>
              {signingOut ? 'Signing out...' : 'Sign Out from Device'}
            </Text>
          </Pressable>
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
  emailBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.emeraldBg,
    borderWidth: 1,
    borderColor: Palette.emeraldBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  emailText: { fontSize: 12, fontWeight: '600', color: Palette.emeraldText, flex: 1 },
  fieldGroup: { gap: 6 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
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
  saveBtn: {
    flex: 1.4,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: Palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: { fontSize: 13, fontWeight: '700', color: Palette.white },
  disabled: { opacity: 0.6 },
  signOutBtn: {
    marginTop: 2,
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Palette.roseBorder,
    backgroundColor: Palette.roseBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signOutText: { fontSize: 13, fontWeight: '700', color: Palette.roseText },
});
