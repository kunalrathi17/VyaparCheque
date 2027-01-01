import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Building2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react-native';
import { Palette } from '../constants/palette';
import { useAuth } from '../context/AuthContext';

type AuthMode = 'signin' | 'signup' | 'forgot' | 'confirm';

export default function AuthScreen() {
  const {
    authError,
    clearAuthError,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    sendPasswordReset,
    resendConfirmation,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const displayedError = localError || authError;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setInfoMessage(null);
    clearAuthError();
  };

  const handleGoogleSignIn = async () => {
    if (busy || googleBusy) return;
    setLocalError(null);
    setInfoMessage(null);
    clearAuthError();
    setGoogleBusy(true);
    try {
      const res = await signInWithGoogle();
      if (res.error) setLocalError(res.error);
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSignIn = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setLocalError('Enter both email and password.');
      return;
    }
    setLocalError(null);
    setInfoMessage(null);
    clearAuthError();
    setBusy(true);
    try {
      const res = await signInWithEmail(cleanEmail, password);
      if (res.error) setLocalError(res.error);
    } finally {
      setBusy(false);
    }
  };

  const handleSignUp = async () => {
    const cleanEmail = email.trim();
    const cleanBusiness = businessName.trim();
    const cleanName = fullName.trim();
    if (!cleanBusiness) {
      setLocalError('Enter your business or company name.');
      return;
    }
    if (!cleanEmail) {
      setLocalError('Enter your email address.');
      return;
    }
    if (password.length < 8) {
      setLocalError('Password must be at least 8 characters.');
      return;
    }
    setLocalError(null);
    setInfoMessage(null);
    clearAuthError();
    setBusy(true);
    try {
      const res = await signUpWithEmail({
        email: cleanEmail,
        password,
        fullName: cleanName,
        businessName: cleanBusiness,
      });
      if (res.error) {
        setLocalError(res.error);
        return;
      }
      if (res.needsEmailConfirmation) {
        setPendingConfirmEmail(res.confirmedEmail || cleanEmail);
        setMode('confirm');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setLocalError('Enter your account email address first.');
      return;
    }
    setLocalError(null);
    setInfoMessage(null);
    clearAuthError();
    setBusy(true);
    try {
      const res = await sendPasswordReset(cleanEmail);
      if (res.error) {
        setLocalError(res.error);
      } else {
        setInfoMessage(`Password reset link sent to ${cleanEmail}. Check your inbox.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendConfirmation = async () => {
    const targetEmail = pendingConfirmEmail || email.trim();
    if (!targetEmail) return;
    setLocalError(null);
    setInfoMessage(null);
    setBusy(true);
    try {
      const res = await resendConfirmation(targetEmail);
      if (res.error) {
        setLocalError(res.error);
      } else {
        setInfoMessage(`Verification link re-sent to ${targetEmail}.`);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandHeader}>
            <View style={styles.logoBadge}>
              <FileSpreadsheet size={26} color={Palette.white} />
            </View>
            <Text style={styles.brandName}>VyaparCheque</Text>
            <Text style={styles.brandTagline}>
              Business Cheque Register &amp; Bank Balance Coverage
            </Text>
          </View>

          <View style={styles.card}>
            {(mode === 'signin' || mode === 'signup') && (
              <View style={styles.tabsRow}>
                <Pressable
                  onPress={() => switchMode('signin')}
                  style={[styles.tabBtn, mode === 'signin' && styles.tabBtnActive]}
                >
                  <Text
                    style={[styles.tabText, mode === 'signin' && styles.tabTextActive]}
                  >
                    Sign In
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => switchMode('signup')}
                  style={[styles.tabBtn, mode === 'signup' && styles.tabBtnActive]}
                >
                  <Text
                    style={[styles.tabText, mode === 'signup' && styles.tabTextActive]}
                  >
                    Create Account
                  </Text>
                </Pressable>
              </View>
            )}

            {mode === 'forgot' && (
              <Pressable onPress={() => switchMode('signin')} style={styles.backRow}>
                <ArrowLeft size={16} color={Palette.accent} />
                <Text style={styles.backText}>Back to Sign In</Text>
              </Pressable>
            )}

            {displayedError && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{displayedError}</Text>
              </View>
            )}

            {infoMessage && (
              <View style={styles.infoBox}>
                <Text style={styles.infoText}>{infoMessage}</Text>
              </View>
            )}

            {mode === 'confirm' ? (
              <View style={styles.confirmBlock}>
                <Text style={styles.confirmTitle}>Confirm your email</Text>
                <Text style={styles.confirmBody}>
                  We sent a verification link to{' '}
                  <Text style={styles.bold}>{pendingConfirmEmail}</Text>. Verify your email
                  address and then sign in.
                </Text>
                <Pressable
                  onPress={handleResendConfirmation}
                  disabled={busy}
                  style={styles.secondaryBtn}
                >
                  <Text style={styles.secondaryBtnText}>
                    {busy ? 'Sending...' : 'Resend Verification Email'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => switchMode('signin')}
                  style={styles.primaryBtn}
                >
                  <Text style={styles.primaryBtnText}>Return to Sign In</Text>
                </Pressable>
              </View>
            ) : (
              <>
                {(mode === 'signin' || mode === 'signup') && (
                  <>
                    <Pressable
                      onPress={handleGoogleSignIn}
                      disabled={busy || googleBusy}
                      style={[styles.googleBtn, (busy || googleBusy) && styles.disabled]}
                    >
                      {googleBusy ? (
                        <ActivityIndicator size="small" color={Palette.accent} />
                      ) : (
                        <Text style={styles.googleBadge}>G</Text>
                      )}
                      <Text style={styles.googleBtnText}>
                        {googleBusy ? 'Connecting to Google...' : 'Continue with Google'}
                      </Text>
                    </Pressable>

                    <View style={styles.dividerRow}>
                      <View style={styles.dividerLine} />
                      <Text style={styles.dividerText}>or continue with email</Text>
                      <View style={styles.dividerLine} />
                    </View>
                  </>
                )}

                {mode === 'signup' && (
                  <>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Business / Account Name *</Text>
                      <View style={styles.inputWrap}>
                        <Building2 size={16} color={Palette.placeholder} />
                        <TextInput
                          value={businessName}
                          onChangeText={setBusinessName}
                          placeholder="e.g. Shree Laxmi Traders"
                          placeholderTextColor={Palette.placeholder}
                          style={styles.input}
                        />
                      </View>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Your Name</Text>
                      <View style={styles.inputWrap}>
                        <User size={16} color={Palette.placeholder} />
                        <TextInput
                          value={fullName}
                          onChangeText={setFullName}
                          placeholder="Optional owner / accountant name"
                          placeholderTextColor={Palette.placeholder}
                          style={styles.input}
                        />
                      </View>
                    </View>
                  </>
                )}

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Email Address *</Text>
                  <View style={styles.inputWrap}>
                    <Mail size={16} color={Palette.placeholder} />
                    <TextInput
                      value={email}
                      onChangeText={setEmail}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      autoComplete="email"
                      placeholder="you@company.com"
                      placeholderTextColor={Palette.placeholder}
                      style={styles.input}
                    />
                  </View>
                </View>

                {mode !== 'forgot' && (
                  <View style={styles.fieldGroup}>
                    <View style={styles.passwordLabelRow}>
                      <Text style={styles.label}>Password *</Text>
                      {mode === 'signin' && (
                        <Pressable onPress={() => switchMode('forgot')}>
                          <Text style={styles.forgotLink}>Forgot password?</Text>
                        </Pressable>
                      )}
                    </View>
                    <View style={styles.inputWrap}>
                      <Lock size={16} color={Palette.placeholder} />
                      <TextInput
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                        placeholder={
                          mode === 'signup' ? 'Minimum 8 characters' : 'Enter your password'
                        }
                        placeholderTextColor={Palette.placeholder}
                        style={styles.input}
                      />
                      <Pressable
                        onPress={() => setShowPassword((prev) => !prev)}
                        hitSlop={8}
                      >
                        {showPassword ? (
                          <EyeOff size={17} color={Palette.muted} />
                        ) : (
                          <Eye size={17} color={Palette.muted} />
                        )}
                      </Pressable>
                    </View>
                  </View>
                )}

                <Pressable
                  onPress={
                    mode === 'signin'
                      ? handleSignIn
                      : mode === 'signup'
                        ? handleSignUp
                        : handleForgotPassword
                  }
                  disabled={busy || googleBusy}
                  style={[styles.primaryBtn, (busy || googleBusy) && styles.disabled]}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={Palette.white} />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {mode === 'signin'
                        ? 'Sign In'
                        : mode === 'signup'
                          ? 'Create Business Account'
                          : 'Send Reset Link'}
                    </Text>
                  )}
                </Pressable>
              </>
            )}
          </View>

          <View style={styles.securityNote}>
            <ShieldCheck size={15} color={Palette.accent} />
            <Text style={styles.securityNoteText}>
              Encrypted server session stored in hardware Keychain / Keystore.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Palette.canvas },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 18,
    gap: 18,
  },
  brandHeader: { alignItems: 'center', gap: 6 },
  logoBadge: {
    width: 52,
    height: 52,
    borderRadius: 15,
    backgroundColor: Palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: { fontSize: 22, fontWeight: '700', color: Palette.ink },
  brandTagline: { fontSize: 13, color: Palette.muted, textAlign: 'center' },
  card: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 18,
    padding: 16,
    gap: 14,
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: 11,
    padding: 4,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: Palette.surface,
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  tabText: { fontSize: 13, fontWeight: '600', color: Palette.muted },
  tabTextActive: { color: Palette.ink, fontWeight: '700' },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 13, fontWeight: '600', color: Palette.accent },
  errorBox: {
    backgroundColor: Palette.roseBg,
    borderWidth: 1,
    borderColor: Palette.roseBorder,
    borderRadius: 10,
    padding: 10,
  },
  errorText: { fontSize: 12, fontWeight: '600', color: Palette.roseText },
  infoBox: {
    backgroundColor: Palette.emeraldBg,
    borderWidth: 1,
    borderColor: Palette.emeraldBorder,
    borderRadius: 10,
    padding: 10,
  },
  infoText: { fontSize: 12, fontWeight: '600', color: Palette.emeraldText },
  googleBtn: {
    minHeight: 46,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleBadge: {
    fontSize: 16,
    fontWeight: '800',
    color: Palette.accent,
  },
  googleBtnText: { fontSize: 14, fontWeight: '700', color: Palette.ink },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: Palette.borderSubtle },
  dividerText: { fontSize: 11, fontWeight: '600', color: Palette.placeholder },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600', color: Palette.ink },
  passwordLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  forgotLink: { fontSize: 12, fontWeight: '600', color: Palette.accent },
  inputWrap: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderColor: Palette.inputBorder,
    borderRadius: 10,
    paddingHorizontal: 11,
    backgroundColor: Palette.white,
  },
  input: { flex: 1, fontSize: 14, color: Palette.ink, paddingVertical: 8 },
  primaryBtn: {
    minHeight: 46,
    borderRadius: 11,
    backgroundColor: Palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700', color: Palette.white },
  secondaryBtn: {
    minHeight: 44,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.surfaceSubtle,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '600', color: Palette.ink },
  confirmBlock: { gap: 12 },
  confirmTitle: { fontSize: 17, fontWeight: '700', color: Palette.ink },
  confirmBody: { fontSize: 13, lineHeight: 19, color: Palette.muted },
  bold: { fontWeight: '700', color: Palette.ink },
  disabled: { opacity: 0.6 },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  securityNoteText: { fontSize: 12, color: Palette.muted },
});
