import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import {
  API_BASE_URL,
  clearActiveSession,
  fetchSessionUser,
  persistActiveSession,
  resendConfirmationApi,
  sendPasswordResetApi,
  setOnSessionExpiredListener,
  signInWithEmailApi,
  signOutApi,
  signUpWithEmailApi,
} from '../services/apiClient';
import type { AuthUser } from '../types/cheque';

WebBrowser.maybeCompleteAuthSession();

export interface SignUpResult {
  error?: string;
  needsEmailConfirmation?: boolean;
  confirmedEmail?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  authLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithEmail: (email: string, password: string) => Promise<{ error?: string }>;
  signUpWithEmail: (input: {
    email: string;
    password: string;
    fullName: string;
    businessName: string;
  }) => Promise<SignUpResult>;
  signInWithGoogle: () => Promise<{ error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ error?: string }>;
  resendConfirmation: (email: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function extractOAuthParams(callbackUrl: string): {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number | null;
  error?: string;
} {
  const hashIndex = callbackUrl.indexOf('#');
  const queryIndex = callbackUrl.indexOf('?');
  const rawParams =
    hashIndex !== -1
      ? callbackUrl.slice(hashIndex + 1)
      : queryIndex !== -1
        ? callbackUrl.slice(queryIndex + 1)
        : '';

  const params = new URLSearchParams(rawParams);
  const error = params.get('error');
  if (error) return { error };

  const accessToken = params.get('access_token') ?? undefined;
  const refreshToken = params.get('refresh_token') ?? undefined;
  const rawExpires = params.get('expires_at');
  const expiresNum = rawExpires ? Number(rawExpires) : NaN;
  return {
    accessToken,
    refreshToken,
    expiresAt: Number.isFinite(expiresNum) ? expiresNum : null,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    setOnSessionExpiredListener(() => {
      setUser(null);
      setAuthError('Your session expired. Please sign in again.');
    });
    return () => setOnSessionExpiredListener(null);
  }, []);

  useEffect(() => {
    let active = true;
    fetchSessionUser()
      .then((resolved) => {
        if (active) setUser(resolved);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    try {
      const result = await signInWithEmailApi(email, password);
      setUser(result.user);
      return {};
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Unable to sign in.' };
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (input: {
      email: string;
      password: string;
      fullName: string;
      businessName: string;
    }): Promise<SignUpResult> => {
      setAuthError(null);
      try {
        const result = await signUpWithEmailApi(input);
        if (result.user && result.session) {
          setUser(result.user);
        }
        return {
          needsEmailConfirmation: result.needsEmailConfirmation,
          confirmedEmail: result.confirmedEmail,
        };
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Unable to create account.' };
      }
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const redirectUri = Linking.createURL('auth/callback');
      const authUrl = `${API_BASE_URL}/api/auth/google?platform=mobile&redirectUri=${encodeURIComponent(redirectUri)}`;
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);

      if (result.type === 'cancel' || result.type === 'dismiss') {
        return {};
      }
      if (result.type !== 'success' || !result.url) {
        return { error: 'Google sign-in did not complete.' };
      }

      const parsed = extractOAuthParams(result.url);
      if (parsed.error) {
        return { error: parsed.error };
      }
      if (!parsed.accessToken || !parsed.refreshToken) {
        return { error: 'Did not receive mobile session tokens from Google sign-in.' };
      }

      await persistActiveSession({
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
        expiresAt: parsed.expiresAt ?? null,
      });

      const resolvedUser = await fetchSessionUser();
      if (!resolvedUser) {
        await clearActiveSession();
        return { error: 'Could not verify your Google session.' };
      }
      setUser(resolvedUser);
      return {};
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Could not complete Google sign-in.',
      };
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    try {
      await sendPasswordResetApi(email);
      return {};
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Could not send reset email.' };
    }
  }, []);

  const resendConfirmation = useCallback(async (email: string) => {
    try {
      await resendConfirmationApi(email);
      return {};
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Could not resend confirmation link.',
      };
    }
  }, []);

  const signOut = useCallback(async () => {
    await signOutApi();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        authError,
        clearAuthError,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        sendPasswordReset,
        resendConfirmation,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
