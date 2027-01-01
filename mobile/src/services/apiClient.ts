import { CHEQUE_STATUSES } from '../../../shared/ledgerRules';
import type {
  AuthUser,
  ChequeEventRecord,
  ChequeInput,
  ChequeRecord,
  ChequeStatus,
  LedgerCursor,
  LedgerData,
  LedgerPagination,
  LedgerSummary,
  MobileAuthSession,
  UserAccountProfile,
} from '../types/cheque';
import {
  clearStoredSession,
  loadStoredSession,
  saveStoredSession,
} from './tokenStorage';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || 'https://vyaparcheque.vercel.app'
).replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  code?: string;
  latest?: ChequeRecord;

  constructor(
    message: string,
    status: number,
    options?: { code?: string; latest?: ChequeRecord }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = options?.code;
    this.latest = options?.latest;
  }
}

export interface ChequeDetailResult {
  photoDataUrl: string | null;
  photoName: string | null;
  events: ChequeEventRecord[];
}

export interface SaveChequeResponse {
  cheque: ChequeRecord;
  idempotentReplay: boolean;
  summary?: LedgerSummary;
}

export interface BulkTransitionItem {
  id: string;
  expectedUpdatedAt?: string | null;
}

export interface BulkTransitionPatch {
  status: Exclude<ChequeStatus, 'pending'>;
  clearedDate?: string;
  bounceDate?: string;
  bounceReason?: string;
  reason?: string;
  deductFromBalance?: boolean;
  requirePending?: boolean;
}

export interface BulkConflictItem {
  id: string;
  reason: string;
  latest?: ChequeRecord;
}

export interface BulkTransitionResponse {
  updatedIds: string[];
  updatedCheques: ChequeRecord[];
  conflicted: BulkConflictItem[];
  conflictedIds: string[];
  skippedIds: string[];
  updatedBankBalance: number | null;
  balanceConfirmedAt: string | null;
  summary?: LedgerSummary;
}

export interface ChequesPageResponse {
  cheques: ChequeRecord[];
  pagination: {
    hasMore: boolean;
    nextCursor: LedgerCursor | null;
    pageSize: number;
  };
}

export interface ArchiveChequeResponse {
  archivedId: string;
  archivedAt: string | null;
  summary?: LedgerSummary;
}

const VALID_STATUS_SET = new Set<string>(CHEQUE_STATUSES);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

export function validateChequeRecord(raw: unknown): ChequeRecord {
  if (!isRecord(raw)) {
    throw new Error('Malformed cheque item returned from server.');
  }
  if (
    typeof raw.id !== 'string' ||
    typeof raw.chequeNumber !== 'string' ||
    typeof raw.payeeName !== 'string' ||
    typeof raw.amount !== 'number' ||
    !Number.isFinite(raw.amount) ||
    raw.amount <= 0 ||
    typeof raw.issueDate !== 'string' ||
    typeof raw.chequeDate !== 'string' ||
    typeof raw.status !== 'string' ||
    !VALID_STATUS_SET.has(raw.status) ||
    typeof raw.createdAt !== 'string' ||
    typeof raw.updatedAt !== 'string'
  ) {
    throw new Error('Malformed cheque fields returned from server.');
  }

  return {
    id: raw.id,
    chequeNumber: raw.chequeNumber,
    payeeName: raw.payeeName,
    amount: raw.amount,
    issueDate: raw.issueDate,
    chequeDate: raw.chequeDate,
    status: raw.status as ChequeStatus,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    hasPhoto: Boolean(raw.hasPhoto),
    photoDataUrl: typeof raw.photoDataUrl === 'string' ? raw.photoDataUrl : undefined,
    photoName: typeof raw.photoName === 'string' ? raw.photoName : undefined,
    clearedDate: typeof raw.clearedDate === 'string' ? raw.clearedDate : undefined,
    bounceReason: typeof raw.bounceReason === 'string' ? raw.bounceReason : undefined,
    bounceDate: typeof raw.bounceDate === 'string' ? raw.bounceDate : undefined,
    operationId: typeof raw.operationId === 'string' ? raw.operationId : undefined,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function validateSummaryOptional(raw: unknown): LedgerSummary | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!isRecord(raw) || typeof raw.totalActiveCount !== 'number') {
    throw new Error('Malformed ledger summary returned from server.');
  }
  return raw as unknown as LedgerSummary;
}

function validatePaginationOptional(raw: unknown): LedgerPagination | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!isRecord(raw) || typeof raw.hasMore !== 'boolean') {
    throw new Error('Malformed ledger pagination returned from server.');
  }
  return raw as unknown as LedgerPagination;
}

export function validateLedgerResponse(raw: unknown): LedgerData {
  if (!isRecord(raw)) {
    throw new Error('Malformed ledger response from server.');
  }
  if (
    typeof raw.bankBalance !== 'number' ||
    !Number.isFinite(raw.bankBalance) ||
    raw.bankBalance < 0 ||
    !Array.isArray(raw.cheques)
  ) {
    throw new Error('Malformed ledger payload returned from server.');
  }

  const cheques = raw.cheques.map(validateChequeRecord);
  const rawProfile = isRecord(raw.profile)
    ? {
        fullName: typeof raw.profile.fullName === 'string' ? raw.profile.fullName : '',
        businessName: typeof raw.profile.businessName === 'string' ? raw.profile.businessName : '',
      }
    : undefined;

  return {
    bankBalance: raw.bankBalance,
    balanceConfirmedAt:
      typeof raw.balanceConfirmedAt === 'string' ? raw.balanceConfirmedAt : null,
    lastBalancePromptDate:
      typeof raw.lastBalancePromptDate === 'string' ? raw.lastBalancePromptDate : null,
    cheques,
    profile: rawProfile,
    summary: validateSummaryOptional(raw.summary),
    pagination: validatePaginationOptional(raw.pagination),
  };
}

function parseSessionDto(raw: unknown): MobileAuthSession | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.accessToken !== 'string' || typeof raw.refreshToken !== 'string') {
    return null;
  }
  return {
    accessToken: raw.accessToken,
    refreshToken: raw.refreshToken,
    expiresAt: typeof raw.expiresAt === 'number' ? raw.expiresAt : null,
  };
}

let inMemorySession: MobileAuthSession | null = null;
let refreshPromise: Promise<MobileAuthSession | null> | null = null;
let sessionExpiredListener: (() => void) | null = null;

export function setOnSessionExpiredListener(fn: (() => void) | null) {
  sessionExpiredListener = fn;
}

export async function getActiveSession(): Promise<MobileAuthSession | null> {
  if (!inMemorySession) {
    inMemorySession = await loadStoredSession();
  }
  return inMemorySession;
}

export async function persistActiveSession(session: MobileAuthSession): Promise<void> {
  inMemorySession = session;
  await saveStoredSession(session);
}

export async function clearActiveSession(): Promise<void> {
  inMemorySession = null;
  await clearStoredSession();
}

async function refreshSessionToken(): Promise<MobileAuthSession | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const current = await getActiveSession();
    if (!current?.refreshToken) return null;

    const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Platform': 'mobile',
      },
      body: JSON.stringify({ refreshToken: current.refreshToken }),
    });

    if (!response.ok) {
      await clearActiveSession();
      sessionExpiredListener?.();
      return null;
    }

    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const nextSession = parseSessionDto(body?.session);
    if (!nextSession) {
      await clearActiveSession();
      sessionExpiredListener?.();
      return null;
    }

    await persistActiveSession(nextSession);
    return nextSession;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

async function getFreshAccessToken(): Promise<string | null> {
  const session = await getActiveSession();
  if (!session) return null;

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (session.expiresAt !== null && session.expiresAt - nowSeconds <= 45) {
    const refreshed = await refreshSessionToken();
    return refreshed?.accessToken ?? null;
  }
  return session.accessToken;
}

async function apiRequest<T>(
  path: string,
  init: RequestInit,
  options: { auth?: boolean; validate?: (raw: unknown) => T } = {}
): Promise<T> {
  const useAuth = options.auth !== false;

  const send = async (token: string | null) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Client-Platform': 'mobile',
      ...((init.headers as Record<string, string> | undefined) ?? {}),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
    });
  };

  let token = useAuth ? await getFreshAccessToken() : null;
  let response = await send(token);

  if (useAuth && response.status === 401 && (await getActiveSession())?.refreshToken) {
    const refreshed = await refreshSessionToken();
    if (refreshed?.accessToken) {
      token = refreshed.accessToken;
      response = await send(token);
    }
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    throw new ApiError(
      response.ok
        ? 'Received unreadable JSON response from server.'
        : `Request failed (${response.status}).`,
      response.status
    );
  }

  if (!response.ok) {
    const errRecord = isRecord(parsed) ? parsed : {};
    const message =
      typeof errRecord.error === 'string' && errRecord.error
        ? errRecord.error
        : `Request failed (${response.status}).`;
    const code = typeof errRecord.code === 'string' ? errRecord.code : undefined;
    let latest: ChequeRecord | undefined;
    try {
      if (errRecord.latest !== undefined) {
        latest = validateChequeRecord(errRecord.latest);
      }
    } catch {
      latest = undefined;
    }
    throw new ApiError(message, response.status, { code, latest });
  }

  if (options.validate) {
    return options.validate(parsed);
  }
  if (!isRecord(parsed)) {
    throw new Error('Malformed server response.');
  }
  return parsed as T;
}

export async function fetchSessionUser(): Promise<AuthUser | null> {
  const token = await getFreshAccessToken();
  if (!token) return null;
  const data = await apiRequest<{ user: AuthUser | null }>('/api/auth/session', { method: 'GET' });
  if (!data.user) {
    await clearActiveSession();
  }
  return data.user ?? null;
}

export async function signInWithEmailApi(
  email: string,
  password: string
): Promise<{ user: AuthUser; session: MobileAuthSession }> {
  const data = await apiRequest<{ user: AuthUser; session: MobileAuthSession }>(
    '/api/auth/signin?mode=token',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    },
    { auth: false }
  );
  const session = parseSessionDto(data.session);
  if (!session || !data.user) {
    throw new Error('Authentication server did not return a mobile session.');
  }
  await persistActiveSession(session);
  return { user: data.user, session };
}

export async function signUpWithEmailApi(input: {
  email: string;
  password: string;
  fullName: string;
  businessName: string;
}): Promise<{
  user: AuthUser | null;
  session: MobileAuthSession | null;
  needsEmailConfirmation: boolean;
  confirmedEmail?: string;
}> {
  const data = await apiRequest<Record<string, unknown>>(
    '/api/auth/signup?mode=token',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    { auth: false }
  );
  const session = parseSessionDto(data.session);
  if (session) {
    await persistActiveSession(session);
  }
  return {
    user: isRecord(data.user) ? (data.user as unknown as AuthUser) : null,
    session,
    needsEmailConfirmation: Boolean(data.needsEmailConfirmation),
    confirmedEmail:
      typeof data.confirmedEmail === 'string' ? data.confirmedEmail : undefined,
  };
}

export async function sendPasswordResetApi(email: string): Promise<void> {
  await apiRequest(
    '/api/auth/password',
    {
      method: 'POST',
      body: JSON.stringify({ action: 'forgot', email }),
    },
    { auth: false }
  );
}

export async function resendConfirmationApi(email: string): Promise<void> {
  await apiRequest(
    '/api/auth/password',
    {
      method: 'POST',
      body: JSON.stringify({ action: 'resend', email }),
    },
    { auth: false }
  );
}

export async function signOutApi(): Promise<void> {
  const session = await getActiveSession();
  try {
    if (session) {
      await apiRequest(
        '/api/auth/signout',
        {
          method: 'POST',
          body: JSON.stringify({ refreshToken: session.refreshToken }),
        },
        { auth: true }
      );
    }
  } catch {
    // Always clear device tokens even if offline
  } finally {
    await clearActiveSession();
  }
}

export async function loadLedgerApi(options: {
  today?: string;
  selectedDate?: string;
  limit?: number;
} = {}): Promise<LedgerData> {
  const params = new URLSearchParams();
  if (options.today) params.set('today', options.today);
  if (options.selectedDate) params.set('selectedDate', options.selectedDate);
  if (options.limit) params.set('limit', String(options.limit));
  const qs = params.toString();
  return apiRequest<LedgerData>(
    qs ? `/api/ledger?${qs}` : '/api/ledger',
    { method: 'GET' },
    { validate: validateLedgerResponse }
  );
}

export async function loadChequesPageApi(options: {
  cursorCreatedAt: string;
  cursorId: string;
  snapshotAt?: string;
  limit?: number;
}): Promise<ChequesPageResponse> {
  const params = new URLSearchParams({
    cursorCreatedAt: options.cursorCreatedAt,
    cursorId: options.cursorId,
  });
  if (options.snapshotAt) params.set('snapshotAt', options.snapshotAt);
  if (options.limit) params.set('limit', String(options.limit));

  return apiRequest<ChequesPageResponse>(
    `/api/cheques?${params.toString()}`,
    { method: 'GET' },
    {
      validate: (raw) => {
        if (
          !isRecord(raw) ||
          !Array.isArray(raw.cheques) ||
          !isRecord(raw.pagination) ||
          typeof raw.pagination.hasMore !== 'boolean'
        ) {
          throw new Error('Malformed paged cheques response.');
        }
        const nextCursorRaw = raw.pagination.nextCursor;
        const nextCursor =
          isRecord(nextCursorRaw) &&
          typeof nextCursorRaw.createdAt === 'string' &&
          typeof nextCursorRaw.id === 'string'
            ? { createdAt: nextCursorRaw.createdAt, id: nextCursorRaw.id }
            : null;
        return {
          cheques: raw.cheques.map(validateChequeRecord),
          pagination: {
            hasMore: raw.pagination.hasMore,
            nextCursor,
            pageSize: Number(raw.pagination.pageSize ?? 500),
          },
        };
      },
    }
  );
}

export async function getChequeDetailApi(id: string): Promise<ChequeDetailResult> {
  return apiRequest<ChequeDetailResult>(
    `/api/cheques?id=${encodeURIComponent(id)}`,
    { method: 'GET' },
    {
      validate: (raw) => {
        if (!isRecord(raw)) throw new Error('Malformed cheque detail response.');
        const eventsRaw = Array.isArray(raw.events) ? raw.events : [];
        const events: ChequeEventRecord[] = eventsRaw
          .filter(isRecord)
          .filter(
            (ev) =>
              typeof ev.id === 'string' &&
              typeof ev.chequeId === 'string' &&
              typeof ev.action === 'string' &&
              typeof ev.createdAt === 'string'
          )
          .map((ev) => ({
            id: ev.id as string,
            chequeId: ev.chequeId as string,
            action: ev.action as ChequeEventRecord['action'],
            reason: typeof ev.reason === 'string' ? ev.reason : undefined,
            createdAt: ev.createdAt as string,
          }));

        return {
          photoDataUrl: typeof raw.photoDataUrl === 'string' ? raw.photoDataUrl : null,
          photoName: typeof raw.photoName === 'string' ? raw.photoName : null,
          events,
        };
      },
    }
  );
}

export async function saveChequeApi(
  input: ChequeInput,
  existingId?: string,
  options: {
    expectedUpdatedAt?: string;
    operationId?: string;
    today?: string;
    selectedDate?: string;
  } = {}
): Promise<SaveChequeResponse> {
  return apiRequest<SaveChequeResponse>(
    '/api/cheques',
    {
      method: 'POST',
      body: JSON.stringify({
        input,
        existingId,
        expectedUpdatedAt: options.expectedUpdatedAt,
        operationId: options.operationId ?? input.operationId,
        today: options.today,
        selectedDate: options.selectedDate,
      }),
    },
    {
      validate: (raw) => {
        if (!isRecord(raw)) throw new Error('Malformed save response.');
        return {
          cheque: validateChequeRecord(raw.cheque),
          idempotentReplay: Boolean(raw.idempotentReplay),
          summary: validateSummaryOptional(raw.summary),
        };
      },
    }
  );
}

export async function updateChequesBulkApi(
  items: BulkTransitionItem[],
  patch: BulkTransitionPatch,
  options: { today?: string; selectedDate?: string } = {}
): Promise<BulkTransitionResponse> {
  return apiRequest<BulkTransitionResponse>(
    '/api/cheques',
    {
      method: 'PATCH',
      body: JSON.stringify({
        items,
        patch,
        today: options.today,
        selectedDate: options.selectedDate,
      }),
    },
    {
      validate: (raw) => {
        if (
          !isRecord(raw) ||
          !Array.isArray(raw.updatedIds) ||
          !Array.isArray(raw.updatedCheques)
        ) {
          throw new Error('Malformed bulk transition response.');
        }
        const conflictedRaw = Array.isArray(raw.conflicted) ? raw.conflicted : [];
        const conflicted: BulkConflictItem[] = conflictedRaw.filter(isRecord).map((c) => {
          let latest: ChequeRecord | undefined;
          try {
            if (c.latest !== undefined) latest = validateChequeRecord(c.latest);
          } catch {
            latest = undefined;
          }
          return {
            id: typeof c.id === 'string' ? c.id : '',
            reason: typeof c.reason === 'string' ? c.reason : 'stale_version',
            latest,
          };
        });

        return {
          updatedIds: raw.updatedIds.filter((x): x is string => typeof x === 'string'),
          updatedCheques: raw.updatedCheques.map(validateChequeRecord),
          conflicted,
          conflictedIds: Array.isArray(raw.conflictedIds)
            ? raw.conflictedIds.filter((x): x is string => typeof x === 'string')
            : conflicted.map((c) => c.id).filter(Boolean),
          skippedIds: Array.isArray(raw.skippedIds)
            ? raw.skippedIds.filter((x): x is string => typeof x === 'string')
            : [],
          updatedBankBalance:
            typeof raw.updatedBankBalance === 'number' ? raw.updatedBankBalance : null,
          balanceConfirmedAt:
            typeof raw.balanceConfirmedAt === 'string' ? raw.balanceConfirmedAt : null,
          summary: validateSummaryOptional(raw.summary),
        };
      },
    }
  );
}

export async function archiveChequeApi(
  id: string,
  options: {
    expectedUpdatedAt?: string;
    reason?: string;
    today?: string;
    selectedDate?: string;
  } = {}
): Promise<ArchiveChequeResponse> {
  return apiRequest<ArchiveChequeResponse>(
    `/api/cheques?id=${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      body: JSON.stringify({
        id,
        expectedUpdatedAt: options.expectedUpdatedAt,
        voidReason: options.reason,
        today: options.today,
        selectedDate: options.selectedDate,
      }),
    },
    {
      validate: (raw) => {
        if (!isRecord(raw) || raw.ok !== true) {
          throw new Error('Malformed archive response.');
        }
        return {
          archivedId: typeof raw.archivedId === 'string' ? raw.archivedId : id,
          archivedAt: typeof raw.archivedAt === 'string' ? raw.archivedAt : null,
          summary: validateSummaryOptional(raw.summary),
        };
      },
    }
  );
}

export async function updateBankBalanceApi(
  balance: number,
  balancePromptDate?: string
): Promise<{
  bankBalance: number;
  balanceConfirmedAt: string | null;
  lastBalancePromptDate: string | null;
}> {
  const payload: { bankBalance: number; balancePromptDate?: string } = {
    bankBalance: balance,
  };
  if (balancePromptDate) payload.balancePromptDate = balancePromptDate;

  return apiRequest(
    '/api/ledger',
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
    {
      validate: (raw) => {
        if (!isRecord(raw) || typeof raw.bankBalance !== 'number') {
          throw new Error('Malformed balance update response.');
        }
        return {
          bankBalance: raw.bankBalance,
          balanceConfirmedAt:
            typeof raw.balanceConfirmedAt === 'string' ? raw.balanceConfirmedAt : null,
          lastBalancePromptDate:
            typeof raw.lastBalancePromptDate === 'string' ? raw.lastBalancePromptDate : null,
        };
      },
    }
  );
}

export async function confirmBankBalanceApi(balancePromptDate?: string): Promise<{
  bankBalance: number;
  balanceConfirmedAt: string | null;
  lastBalancePromptDate: string | null;
}> {
  const payload: { confirmBalance: true; balancePromptDate?: string } = {
    confirmBalance: true,
  };
  if (balancePromptDate) payload.balancePromptDate = balancePromptDate;

  return apiRequest(
    '/api/ledger',
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
    {
      validate: (raw) => {
        if (!isRecord(raw) || typeof raw.bankBalance !== 'number') {
          throw new Error('Malformed balance confirmation response.');
        }
        return {
          bankBalance: raw.bankBalance,
          balanceConfirmedAt:
            typeof raw.balanceConfirmedAt === 'string' ? raw.balanceConfirmedAt : null,
          lastBalancePromptDate:
            typeof raw.lastBalancePromptDate === 'string' ? raw.lastBalancePromptDate : null,
        };
      },
    }
  );
}

export async function markBalancePromptSeenApi(balancePromptDate: string): Promise<void> {
  await apiRequest('/api/ledger', {
    method: 'PATCH',
    body: JSON.stringify({ balancePromptDate }),
  });
}

export async function updateProfileApi(
  profile: UserAccountProfile
): Promise<UserAccountProfile> {
  const data = await apiRequest<{ profile: UserAccountProfile }>(
    '/api/ledger',
    {
      method: 'PATCH',
      body: JSON.stringify({
        fullName: profile.fullName,
        businessName: profile.businessName,
      }),
    },
    {
      validate: (raw) => {
        if (!isRecord(raw) || !isRecord(raw.profile)) {
          throw new Error('Malformed profile response.');
        }
        return {
          profile: {
            fullName:
              typeof raw.profile.fullName === 'string' ? raw.profile.fullName : '',
            businessName:
              typeof raw.profile.businessName === 'string' ? raw.profile.businessName : '',
          },
        };
      },
    }
  );
  return data.profile;
}
