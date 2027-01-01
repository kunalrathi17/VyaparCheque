import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Palette } from '../../constants/palette';
import { useAuth } from '../../context/AuthContext';

/**
 * Fallback route for deep-link completion on `vyaparcheque://auth/callback`.
 * WebBrowser.openAuthSessionAsync intercepts the URL automatically, while this
 * screen prevents any Unmatched Route flash on cold start / Android backstack resume.
 */
export default function AuthCallbackScreen() {
  const { user, authLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (authLoading) return;
    router.replace(user ? '/(tabs)' : '/auth');
  }, [authLoading, router, user]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={Palette.accent} />
      <Text style={styles.label}>Completing sign-in...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.canvas,
    gap: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: Palette.muted,
  },
});
