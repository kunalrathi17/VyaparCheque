import { useCallback, useEffect, useState } from 'react';
import type { AuthUser } from '../types/cheque';

export interface SignUpInput {
  email: string;
  password: string;
  fullName: string;
  businessName: string;
}

export interface SignUpResult {
  error?: string;
  needsEmailConfirmation?: boolean;
  confirmedEmail?: string;
}

interface SessionResponse {
  user?: AuthUser | null;
  passwordRecovery?: boolean;
  error?: string;
}

interface AuthActionResponse {
  user?: AuthUser | null;
  needsEmailConfirmation?: boolean;
  confirmedEmail?: string;
  ok?: boolean;
  error?: string;
}

async function postJson<T>(url: string, payload?: unknown): Promise<{ status: number; data: T }> {
  const response = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });

  let data = {} as T;
  try {
    data = (await response.json()) as T;
  } catch {
    // Non-JSON response fallback handled via response status
  }

  return { status: response.status, data };
}

function readAuthCallbackError(): string | null {
  if (typeof window === 'undefined') return null;

  const params = new URLSearchParams(window.location.search);
  const authError = params.get('authError');
  if (!authError) return null;

  params.delete('authError');
  const qs = params.toString();
  const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
  window.history.replaceState({}, document.title, cleanUrl);
  return authError;
}

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(false);
  const [authUrlError, setAuthUrlError] = useState<string | null>(() => readAuthCallbackError());

  useEffect(() => {
    let mounted = true;

    fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'same-origin',
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as SessionResponse;
        if (!mounted) return;
        if (!res.ok) {
          setAuthUrlError((prev) => prev || body.error || 'Unable to verify session.');
          setUser(null);
          setPasswordRecoveryMode(false);
          return;
        }
        setUser(body.user ?? null);
        setPasswordRecoveryMode(Boolean(body.passwordRecovery));
      })
      .catch(() => {
        if (!mounted) return;
        setAuthUrlError((prev) => prev || 'Could not reach authentication server.');
        setUser(null);
      })
      .finally(() => {
        if (mounted) setAuthLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const clearAuthUrlError = useCallback(() => {
    setAuthUrlError(null);
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<{ error?: string }> => {
      try {
        const { status, data } = await postJson<AuthActionResponse>('/api/auth/signin', {
          email: email.trim(),
          password,
        });

        if (status >= 400 || data.error || !data.user) {
          return { error: data.error || 'Could not sign in.' };
        }

        setPasswordRecoveryMode(false);
        setUser(data.user);
        return {};
      } catch {
        return { error: 'Network error while signing in. Please try again.' };
      }
    },
    []
  );

  const signUpWithEmail = useCallback(async (input: SignUpInput): Promise<SignUpResult> => {
    try {
      const { status, data } = await postJson<AuthActionResponse>('/api/auth/signup', {
        email: input.email.trim(),
        password: input.password,
        fullName: input.fullName.trim(),
        businessName: input.businessName.trim(),
      });

      if (status >= 400 || data.error) {
        return { error: data.error || 'Could not create account.' };
      }

      if (data.needsEmailConfirmation || !data.user) {
        return {
          needsEmailConfirmation: true,
          confirmedEmail: data.confirmedEmail || input.email.trim(),
        };
      }

      setPasswordRecoveryMode(false);
      setUser(data.user);
      return {};
    } catch {
      return { error: 'Network error while creating account. Please try again.' };
    }
  }, []);

  const resendConfirmationEmail = useCallback(
    async (email: string): Promise<{ error?: string }> => {
      try {
        const { status, data } = await postJson<AuthActionResponse>('/api/auth/password', {
          action: 'resend',
          email: email.trim(),
        });

        if (status >= 400 || data.error) {
          return { error: data.error || 'Could not resend confirmation email.' };
        }
        return {};
      } catch {
        return { error: 'Network error while resending email.' };
      }
    },
    []
  );

  const signInWithGoogle = useCallback(async (): Promise<{ error?: string }> => {
    window.location.assign('/api/auth/google');
    return {};
  }, []);

  const sendPasswordReset = useCallback(async (email: string): Promise<{ error?: string }> => {
    try {
      const { status, data } = await postJson<AuthActionResponse>('/api/auth/password', {
        action: 'forgot',
        email: email.trim(),
      });

      if (status >= 400 || data.error) {
        return { error: data.error || 'Could not send reset email.' };
      }
      return {};
    } catch {
      return { error: 'Network error while sending reset link.' };
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string): Promise<{ error?: string }> => {
    try {
      const { status, data } = await postJson<AuthActionResponse>('/api/auth/password', {
        action: 'update',
        password: newPassword,
      });

      if (status >= 400 || data.error) {
        return { error: data.error || 'Could not update password.' };
      }

      setPasswordRecoveryMode(false);
      return {};
    } catch {
      return { error: 'Network error while updating password.' };
    }
  }, []);

  const cancelPasswordRecovery = useCallback(async () => {
    setPasswordRecoveryMode(false);
    setUser(null);
    await postJson<AuthActionResponse>('/api/auth/signout').catch(() => undefined);
  }, []);

  const signOut = useCallback(async () => {
    await postJson<AuthActionResponse>('/api/auth/signout').catch(() => undefined);
    setPasswordRecoveryMode(false);
    setUser(null);
  }, []);

  return {
    user,
    authLoading,
    passwordRecoveryMode,
    authUrlError,
    clearAuthUrlError,
    signInWithEmail,
    signUpWithEmail,
    resendConfirmationEmail,
    signInWithGoogle,
    sendPasswordReset,
    updatePassword,
    cancelPasswordRecovery,
    signOut,
  };
}
