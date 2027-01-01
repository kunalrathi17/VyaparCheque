import {
  createServerClient,
  parseCookieHeader,
  serializeCookieHeader,
  type CookieOptions,
} from '@supabase/ssr';
import type { AuthError, User } from '@supabase/supabase-js';
import type { Database } from './databaseTypes.js';

export const RECOVERY_COOKIE_NAME = 'vc_recovery';

export type ChequeStatusDto = 'pending' | 'cleared' | 'bounced' | 'cancelled';

export interface AuthUserDto {
  id: string;
  email: string;
  fullName: string;
  businessName: string;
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
}

export interface LedgerDataDto {
  bankBalance: number;
  lastBalancePromptDate: string | null;
  cheques: ChequeRecordDto[];
  profile: {
    fullName: string;
    businessName: string;
  };
}

export const VALID_STATUSES: ReadonlySet<ChequeStatusDto> = new Set([
  'pending',
  'cleared',
  'bounced',
  'cancelled',
]);

export const MAX_CURRENCY_AMOUNT = 1_000_000_000_000;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SAFE_HOST_REGEX = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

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

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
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
  'id, user_id, cheque_number, payee_name, amount, issue_date, cheque_date, status, notes, has_photo, photo_name, cleared_date, bounce_reason, bounce_date, created_at, updated_at' as const;

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

interface PendingCookie {
  name: string;
  value: string;
  options: CookieOptions;
}

export type ServerSupabaseClient = ReturnType<typeof createServerClient<Database>>;

export interface ApiContext {
  request: Request;
  supabase: ServerSupabaseClient;
  getCookie: (name: string) => string | undefined;
  setCookie: (name: string, value: string, options?: CookieOptions) => void;
  clearCookie: (name: string) => void;
  json: (data: unknown, status?: number) => Response;
  redirect: (location: string, status?: number) => Response;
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

  const supabase = createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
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
  const { data, error } = await ctx.supabase.auth.getUser();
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
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function ensureUserProfile(
  ctx: ApiContext,
  userId: string
): Promise<{
  bankBalance: number;
  lastBalancePromptDate: string | null;
  profile: { fullName: string; businessName: string };
}> {
  const { data, error } = await ctx.supabase
    .from('profiles')
    .select('bank_balance, balance_prompt_date, full_name, business_name')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Failed to load account profile.');
  }

  if (data) {
    return {
      bankBalance: Number(data.bank_balance ?? 0),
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
    .select('bank_balance, balance_prompt_date, full_name, business_name')
    .maybeSingle();

  if (upsertError) {
    throw new Error(upsertError.message || 'Failed to initialize account profile.');
  }

  return {
    bankBalance: Number(created?.bank_balance ?? 0),
    lastBalancePromptDate: created?.balance_prompt_date ?? null,
    profile: {
      fullName: created?.full_name ?? '',
      businessName: created?.business_name ?? '',
    },
  };
}

export async function fetchUserCheques(
  ctx: ApiContext,
  userId: string
): Promise<ChequeRecordDto[]> {
  const { data, error } = await ctx.supabase
    .from('cheques')
    .select(CHEQUE_LIST_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Failed to load cheques.');
  }

  return (data ?? []).map(mapRowToCheque);
}
