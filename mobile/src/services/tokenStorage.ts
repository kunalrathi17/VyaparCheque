import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { MobileAuthSession } from '../types/cheque';

const SESSION_KEY = 'vc_mobile_session_v1';
const PROMPT_DATE_PREFIX = 'vc_mobile_prompt_date_';

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage limits
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function removeItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function loadStoredSession(): Promise<MobileAuthSession | null> {
  try {
    const raw = await getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MobileAuthSession>;
    if (typeof parsed.accessToken !== 'string' || typeof parsed.refreshToken !== 'string') {
      return null;
    }
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : null,
    };
  } catch {
    return null;
  }
}

export async function saveStoredSession(session: MobileAuthSession): Promise<void> {
  await setItem(SESSION_KEY, JSON.stringify(session));
}

export async function clearStoredSession(): Promise<void> {
  await removeItem(SESSION_KEY);
}

export async function loadPromptDate(userId: string): Promise<string | null> {
  return getItem(`${PROMPT_DATE_PREFIX}${userId}`);
}

export async function savePromptDate(userId: string, dateISO: string): Promise<void> {
  await setItem(`${PROMPT_DATE_PREFIX}${userId}`, dateISO);
}
