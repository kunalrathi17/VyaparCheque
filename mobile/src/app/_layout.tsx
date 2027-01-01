import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GlobalModalsHost } from '../components/GlobalModalsHost';
import { Palette } from '../constants/palette';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { LedgerProvider } from '../context/LedgerContext';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

function RootNavigator() {
  const { user, authLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!authLoading) {
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [authLoading]);

  useEffect(() => {
    if (authLoading) return;
    const inAuthGroup = segments[0] === 'auth';

    if (!user && !inAuthGroup) {
      router.replace('/auth');
    } else if (user && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [authLoading, router, segments, user]);

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Palette.canvas } }}>
        <Stack.Screen name="auth" />
        <Stack.Screen name="auth/callback" />
        <Stack.Screen name="(tabs)" />
      </Stack>
      {user ? <GlobalModalsHost /> : null}
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <LedgerProvider>
          <RootNavigator />
        </LedgerProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
