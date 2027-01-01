import {
  createServerClient,
  parseCookieHeader,
  serializeCookieHeader,
  type CookieOptions,
} from '@supabase/ssr';
import type { AuthError, Session, User } from '@supabase/supabase-js';
import type { Database } from './databaseTypes.js';
import {
  CHEQUE_STATUSES,
  DEFAULT_LEDGER_PAGE_SIZE,
  MAX_CURRENCY_AMOUNT,
  MAX_LEDGER_PAGE_SIZE,
  isValidIsoDate,
  isValidUuid,
  type ChequeStatus,
} from '../shared/ledgerRules.js';

export { MAX_CURRENCY_AMOUNT, isValidIsoDate, isValidUuid };

export const RECOVERY_COOKIE_NAME = 'vc_recovery';
export const MOBILE_REDIRECT_COOKIE_NAME = 'vc_mobile_redirect';
export const DEFAULT_MOBILE_REDIRECT_URI = 'vyaparcheque://auth/callback';

export type ChequeStatusDto = ChequeStatus;

export interface AuthUserDto {
  id: string;
  email: string;
  fullName: string;
  businessName: string;
}

export interface ChequeEventDto {
  id: string;
  chequeId: string;
  action: 'created' | 'updated' | 'cleared' | 'bounced' | 'cancelled' | 'archived';
  reason?: string;
  createdAt: string;
}

export interface ChequeRecordDto {
  id: string;
  chequeNumber: string;
  payeeName: string;
  amount: number;
  issueDate: string;
  chequeDate: string;
  status: ChequeStatusDto;
  notes: string;
  hasPhoto: boolean;
  photoDataUrl?: string;
  photoName?: string;
  clearedDate?: string;
  bounceReason?: string;
  bounceDate?: string;
  operationId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChequeInputDto {
  chequeNumber: string;
  payeeName: string;
  amount: number;
  issueDate: string;
  chequeDate: string;
  status: ChequeStatusDto;
  notes: string;
  photoDataUrl?: string;
  photoName?: string;
  preserveExistingPhoto?: boolean;
  clearedDate?: string;
  bounceReason?: string;
  bounceDate?: string;
  operationId?: string;
}

export interface PayoutWindowBucketDto {
  date: string;
  count: number;
  amountPaise: string;
}

export interface LedgerSummaryDto {
  totalActiveCount: number;
  pendingCount: number;
  pendingPaise: string;
  overdueCount: number;
  overduePaise: string;
  dueTodayCount: number;
  dueTodayPaise: string;
  clearedMonthCount: number;
  clearedMonthPaise: string;
  bouncedCount: number;
  bouncedPaise: string;
  cancelledCount: number;
  cancelledPaise: string;
  selectedDayOnlyCount: number;
  selectedDayOnlyPaise: string;
  dayPlusOverdueCount: number;
  dayPlusOverduePaise: string;
  throughDateCount: number;
  throughDatePaise: string;
  payoutWindow: PayoutWindowBucketDto[];
  snapshotAt: string;
}

export interface LedgerCursorDto {
  createdAt: string;
  id: string;
}

export interface LedgerPaginationDto {
  hasMore: boolean;
  nextCursor: LedgerCursorDto | null;
  pageSize: number;
  totalActiveCount: number;
  loadedCount: number;
  isComplete: boolean;
  snapshotAt: string;
}

export interface LedgerDataDto {
  bankBalance: number;
  balanceConfirmedAt: string | null;
  lastBalancePromptDate: string | null;
  cheques: ChequeRecordDto[];
  profile: {
    fullName: string;
    businessName: string;
  };
  summary: LedgerSummaryDto;
  pagination: LedgerPaginationDto;
}

export const VALID_STATUSES: ReadonlySet<ChequeStatusDto> = new Set(CHEQUE_STATUSES);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SAFE_HOST_REGEX = /^[a-z0-9.-]+(?::\d{1,5})?$/i;
const ISO_TIMESTAMP_REGEX =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/;

const DISPOSABLE_EMAIL_DOMAINS: ReadonlySet<string> = new Set([
  'temp-mail.org',
  'tempmail.com',
  'mailinator.com',
  'guerrillamail.com',
  '10minutemail.com',
  'yopmail.com',
  'trashmail.com',
  'getnada.com',
  'throwawaymail.com',
  'dispostable.com',
  'maildrop.cc',
]);

export function isValidIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && ISO_TIMESTAMP_REGEX.test(value.trim());
}

export function isValidEmailFormat(value: string): boolean {
  return value.length <= 254 && EMAIL_REGEX.test(value);
}

export function isDisposableEmail(email: string): boolean {
  const atIndex = email.lastIndexOf('@');
  if (atIndex === -1) return false;
  const domain = email.slice(atIndex + 1).trim().toLowerCase();
  return DISPOSABLE_EMAIL_DOMAINS.has(domain);
}

type ChequeRow = Database['public']['Tables']['cheques']['Row'];
export type ChequeSummaryRow = Omit<ChequeRow, 'photo_data_url'> & {
  photo_data_url?: string | null;
};

export const CHEQUE_LIST_COLUMNS =
  'id, user_id, cheque_number, payee_name, amount, issue_date, cheque_date, status, notes, has_photo, photo_name, cleared_date, bounce_reason, bounce_date, operation_id, archived_at, void_reason, created_at, updated_at' as const;

interface PendingCookie {
  name: string;
  value: string;
  options: CookieOptions;
}

export type ServerSupabaseClient = ReturnType<typeof createServerClient<Database>>;

export interface ApiContext {
  request: Request;
  supabase: ServerSupabaseClient;
  bearerToken: string | null;
  getCookie: (name: string) => string | undefined;
  setCookie: (name: string, value: string, options?: CookieOptions) => void;
  clearCookie: (name: string) => void;
  json: (data: unknown, status?: number) => Response;
  redirect: (location: string, status?: number) => Response;
}

export function isMobileTokenRequest(request: Request): boolean {
  if (request.headers.get('x-client-platform')?.trim().toLowerCase() === 'mobile') {
    return true;
  }
  const url = new URL(request.url);
  return url.searchParams.get('mode') === 'token' || url.searchParams.get('platform') === 'mobile';
}

export function toMobileSessionDto(session: Session) {
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at ?? null,
  };
}

export function isAllowedMobileRedirectUri(rawUri: string): boolean {
  try {
    const parsed = new URL(rawUri);
    if (parsed.protocol === 'vyaparcheque:') {
      return parsed.hostname === 'auth' || parsed.pathname.startsWith('/auth') || parsed.hostname === '';
    }
    if (parsed.protocol === 'exp:' || parsed.protocol === 'exps:') {
      const host = parsed.hostname.toLowerCase();
      return (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
        /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
        /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host)
      );
    }
    return false;
  } catch {
    return false;
  }
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getRequestOrigin(request: Request): string {
  const url = new URL(request.url);
  if (process.env.VERCEL === '1') {
    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    if (
      forwardedHost &&
      SAFE_HOST_REGEX.test(forwardedHost) &&
      (forwardedProto === 'https' || forwardedProto === 'http' || !forwardedProto)
    ) {
      return `${forwardedProto || 'https'}://${forwardedHost}`;
    }
  }
  return url.origin;
}

function isHttpsRequest(request: Request): boolean {
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  if (forwardedProto) return forwardedProto === 'https';
  return new URL(request.url).protocol === 'https:';
}

function normalizeCookieOptions(request: Request, options?: CookieOptions): CookieOptions {
  return {
    path: '/',
    sameSite: 'lax',
    ...options,
    httpOnly: true,
    secure: isHttpsRequest(request),
  };
}

export function createApiContext(request: Request): ApiContext {
  const supabaseUrl = process.env.SUPABASE_URL?.trim() ?? '';
  const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';

  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error('Server Supabase environment variables are not configured.');
  }

  const parsedIncoming = parseCookieHeader(request.headers.get('cookie') ?? '');
  const pendingCookies = new Map<string, PendingCookie>();
  const authHeader = request.headers.get('authorization')?.trim() ?? '';
  const bearerMatch = /^Bearer\s+([^\s]+)$/i.exec(authHeader);
  const bearerToken =
    bearerMatch && bearerMatch[1].length <= 8192 ? bearerMatch[1] : null;

  const supabase: ServerSupabaseClient = bearerToken
    ? createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
        global: {
          headers: {
            Authorization: `Bearer ${bearerToken}`,
          },
        },
        cookies: {
          getAll() {
            return [];
          },
          setAll() {
            // Bearer requests do not set browser cookies
          },
        },
      })
    : createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
        cookies: {
          getAll() {
            return parsedIncoming.map((entry) => ({
              name: entry.name,
              value: entry.value ?? '',
            }));
          },
          setAll(cookiesToSet) {
            for (const item of cookiesToSet) {
              pendingCookies.set(item.name, {
                name: item.name,
                value: item.value,
                options: normalizeCookieOptions(request, item.options),
              });
            }
          },
        },
      });

  const appendCookies = (headers: Headers) => {
    for (const cookie of pendingCookies.values()) {
      headers.append('Set-Cookie', serializeCookieHeader(cookie.name, cookie.value, cookie.options));
    }
  };

  const getCookie = (name: string): string | undefined => {
    return parsedIncoming.find((item) => item.name === name)?.value;
  };

  const setCookie = (name: string, value: string, options?: CookieOptions) => {
    pendingCookies.set(name, {
      name,
      value,
      options: normalizeCookieOptions(request, options),
    });
  };

  const clearCookie = (name: string) => {
    pendingCookies.set(name, {
      name,
      value: '',
      options: normalizeCookieOptions(request, { maxAge: 0 }),
    });
  };

  return {
    request,
    supabase,
    bearerToken,
    getCookie,
    setCookie,
    clearCookie,
    json(data: unknown, status = 200): Response {
      const headers = new Headers({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      appendCookies(headers);
      return new Response(JSON.stringify(data), { status, headers });
    },
    redirect(location: string, status = 302): Response {
      const headers = new Headers({
        Location: location,
        'Cache-Control': 'no-store',
      });
      appendCookies(headers);
      return new Response(null, { status, headers });
    },
  };
}

export async function parseJsonBody<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

export function formatAuthError(error: AuthError | null | undefined, fallback: string): string {
  if (!error) return fallback;

  switch (error.code) {
    case 'invalid_credentials':
      return 'Incorrect email or password.';
    case 'email_not_confirmed':
      return 'Please verify your email link before signing in.';
    case 'user_already_exists':
    case 'email_exists':
      return 'An account with this email already exists. Try signing in.';
    case 'weak_password':
      return 'Password is too weak. Use at least 6 characters with letters and numbers.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many attempts right now. Please wait a minute and try again.';
    case 'provider_disabled':
      return 'Google Sign-In is not enabled in Supabase Authentication providers yet.';
    default:
      if (/provider is not enabled/i.test(error.message)) {
        return 'Google Sign-In is not enabled in Supabase Authentication providers yet.';
      }
      return error.message || fallback;
  }
}

export function toAuthUserDto(user: User): AuthUserDto {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    '';
  const businessName =
    (typeof meta.business_name === 'string' && meta.business_name.trim()) || '';

  return {
    id: user.id,
    email: user.email ?? '',
    fullName,
    businessName,
  };
}

export async function requireAuthenticatedUser(ctx: ApiContext): Promise<
  | { user: User; errorResponse: null }
  | { user: null; errorResponse: Response }
> {
  const { data, error } = ctx.bearerToken
    ? await ctx.supabase.auth.getUser(ctx.bearerToken)
    : await ctx.supabase.auth.getUser();
  if (error || !data.user) {
    return {
      user: null,
      errorResponse: ctx.json({ error: 'Authentication required. Please sign in.' }, 401),
    };
  }
  return { user: data.user, errorResponse: null };
}

export function mapRowToCheque(row: ChequeSummaryRow): ChequeRecordDto {
  const status = VALID_STATUSES.has(row.status as ChequeStatusDto)
    ? (row.status as ChequeStatusDto)
    : 'pending';

  return {
    id: row.id,
    chequeNumber: row.cheque_number,
    payeeName: row.payee_name,
    amount: Number(row.amount),
    issueDate: row.issue_date,
    chequeDate: row.cheque_date,
    status,
    notes: row.notes ?? '',
    hasPhoto: Boolean(row.has_photo || row.photo_data_url),
    photoDataUrl: row.photo_data_url ?? undefined,
    photoName: row.photo_name ?? undefined,
    clearedDate: row.cleared_date ?? undefined,
    bounceReason: row.bounce_reason ?? undefined,
    bounceDate: row.bounce_date ?? undefined,
    operationId: row.operation_id ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function ensureUserProfile(
  ctx: ApiContext,
  userId: string
): Promise<{
  bankBalance: number;
  balanceConfirmedAt: string | null;
  lastBalancePromptDate: string | null;
  profile: { fullName: string; businessName: string };
}> {
  const { data, error } = await ctx.supabase
    .from('profiles')
    .select('bank_balance, balance_confirmed_at, balance_prompt_date, full_name, business_name')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Failed to load account profile.');
  }

  if (data) {
    return {
      bankBalance: Number(data.bank_balance ?? 0),
      balanceConfirmedAt: data.balance_confirmed_at ?? null,
      lastBalancePromptDate: data.balance_prompt_date ?? null,
      profile: {
        fullName: data.full_name ?? '',
        businessName: data.business_name ?? '',
      },
    };
  }

  const { data: created, error: upsertError } = await ctx.supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        full_name: '',
        business_name: '',
        bank_balance: 0,
      },
      { onConflict: 'id', ignoreDuplicates: true }
    )
    .select('bank_balance, balance_confirmed_at, balance_prompt_date, full_name, business_name')
    .maybeSingle();

  if (upsertError) {
    throw new Error(upsertError.message || 'Failed to initialize account profile.');
  }

  return {
    bankBalance: Number(created?.bank_balance ?? 0),
    balanceConfirmedAt: created?.balance_confirmed_at ?? null,
    lastBalancePromptDate: created?.balance_prompt_date ?? null,
    profile: {
      fullName: created?.full_name ?? '',
      businessName: created?.business_name ?? '',
    },
  };
}

export interface FetchChequesPageOptions {
  cursorCreatedAt?: string;
  cursorId?: string;
  limit?: number;
  snapshotAt?: string;
}

export interface FetchChequesPageResult {
  cheques: ChequeRecordDto[];
  hasMore: boolean;
  nextCursor: LedgerCursorDto | null;
  pageSize: number;
}

export async function fetchUserChequesPage(
  ctx: ApiContext,
  userId: string,
  options: FetchChequesPageOptions = {}
): Promise<FetchChequesPageResult> {
  const requestedLimit = Number(options.limit ?? DEFAULT_LEDGER_PAGE_SIZE);
  const pageSize =
    Number.isFinite(requestedLimit) && requestedLimit >= 1
      ? Math.min(Math.floor(requestedLimit), MAX_LEDGER_PAGE_SIZE)
      : DEFAULT_LEDGER_PAGE_SIZE;

  let query = ctx.supabase
    .from('cheques')
    .select(CHEQUE_LIST_COLUMNS)
    .eq('user_id', userId)
    .is('archived_at', null);

  if (options.snapshotAt && isValidIsoTimestamp(options.snapshotAt)) {
    query = query.lte('created_at', options.snapshotAt.trim());
  }

  if (
    options.cursorCreatedAt &&
    options.cursorId &&
    isValidIsoTimestamp(options.cursorCreatedAt) &&
    isValidUuid(options.cursorId)
  ) {
    const cAt = options.cursorCreatedAt.trim();
    const cId = options.cursorId.trim();
    query = query.or(`created_at.lt.${cAt},and(created_at.eq.${cAt},id.lt.${cId})`);
  }

  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(pageSize + 1);

  if (error) {
    throw new Error(error.message || 'Failed to load cheques.');
  }

  const rows = (data ?? []) as ChequeSummaryRow[];
  const hasMore = rows.length > pageSize;
  const pageRows = hasMore ? rows.slice(0, pageSize) : rows;
  const cheques = pageRows.map(mapRowToCheque);
  const last = cheques[cheques.length - 1];

  return {
    cheques,
    hasMore,
    nextCursor: hasMore && last ? { createdAt: last.createdAt, id: last.id } : null,
    pageSize,
  };
}

function asStringPaise(value: unknown): string {
  if (typeof value === 'string' && /^-?\d+$/.test(value)) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(Math.trunc(value));
  return '0';
}

export async function fetchLedgerSummary(
  ctx: ApiContext,
  todayISO: string,
  selectedDateISO?: string
): Promise<LedgerSummaryDto> {
  const safeToday = isValidIsoDate(todayISO) ? todayISO : getTodayISO();
  const safeSelected =
    selectedDateISO && isValidIsoDate(selectedDateISO) ? selectedDateISO : safeToday;

  const { data, error } = await ctx.supabase.rpc('get_ledger_summary', {
    p_today: safeToday,
    p_selected_date: safeSelected,
  });

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(error?.message || 'Failed to aggregate ledger summary.');
  }

  const raw = data as Record<string, unknown>;
  const rawWindow = Array.isArray(raw.payout_window) ? raw.payout_window : [];
  const payoutWindow: PayoutWindowBucketDto[] = rawWindow
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      date: typeof item.date === 'string' ? item.date : '',
      count: Number(item.count ?? 0),
      amountPaise: asStringPaise(item.amount_paise),
    }))
    .filter((item) => isValidIsoDate(item.date));

  return {
    totalActiveCount: Number(raw.total_active_count ?? 0),
    pendingCount: Number(raw.pending_count ?? 0),
    pendingPaise: asStringPaise(raw.pending_paise),
    overdueCount: Number(raw.overdue_count ?? 0),
    overduePaise: asStringPaise(raw.overdue_paise),
    dueTodayCount: Number(raw.due_today_count ?? 0),
    dueTodayPaise: asStringPaise(raw.due_today_paise),
    clearedMonthCount: Number(raw.cleared_month_count ?? 0),
    clearedMonthPaise: asStringPaise(raw.cleared_month_paise),
    bouncedCount: Number(raw.bounced_count ?? 0),
    bouncedPaise: asStringPaise(raw.bounced_paise),
    cancelledCount: Number(raw.cancelled_count ?? 0),
    cancelledPaise: asStringPaise(raw.cancelled_paise),
    selectedDayOnlyCount: Number(raw.selected_day_only_count ?? 0),
    selectedDayOnlyPaise: asStringPaise(raw.selected_day_only_paise),
    dayPlusOverdueCount: Number(raw.day_plus_overdue_count ?? 0),
    dayPlusOverduePaise: asStringPaise(raw.day_plus_overdue_paise),
    throughDateCount: Number(raw.through_date_count ?? 0),
    throughDatePaise: asStringPaise(raw.through_date_paise),
    payoutWindow,
    snapshotAt:
      typeof raw.snapshot_at === 'string' && raw.snapshot_at
        ? raw.snapshot_at
        : new Date().toISOString(),
  };
}
