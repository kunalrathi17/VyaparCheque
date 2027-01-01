export const CHEQUE_STATUSES = ['pending', 'cleared', 'bounced', 'cancelled'] as const;
export type ChequeStatus = (typeof CHEQUE_STATUSES)[number];

export const DATE_BASIS_OPTIONS = ['chequeDate', 'issueDate', 'clearedDate'] as const;
export type DateBasis = (typeof DATE_BASIS_OPTIONS)[number];

export const COVERAGE_MODES = ['dayPlusOverdue', 'throughDate'] as const;
export type CoverageMode = (typeof COVERAGE_MODES)[number];

/** Maximum amount representable by PostgreSQL numeric(14,2): 999,999,999,999.99 */
export const MAX_CURRENCY_PAISE = 99_999_999_999_999n;
export const MAX_CURRENCY_AMOUNT = 999_999_999_999.99;

export const MAX_BULK_CHEQUE_IDS = 200;
export const DEFAULT_LEDGER_PAGE_SIZE = 500;
export const MAX_LEDGER_PAGE_SIZE = 1000;

export const MAX_CHEQUE_NOTES_LENGTH = 500;
export const MAX_PAYEE_NAME_LENGTH = 160;
export const MAX_BOUNCE_REASON_LENGTH = 240;
export const MAX_VOID_REASON_LENGTH = 240;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const CHEQUE_NUMBER_REGEX = /^\d{6}$/;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isValidChequeNumber(value: unknown): value is string {
  return typeof value === 'string' && CHEQUE_NUMBER_REGEX.test(value.trim());
}

export function parseISODateParts(iso: string): { year: number; month: number; day: number } | null {
  const match = ISO_DATE_REGEX.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function isValidIsoDate(value: unknown): value is string {
  return typeof value === 'string' && parseISODateParts(value) !== null;
}

export function isReversedDateRange(dateFrom?: string | null, dateTo?: string | null): boolean {
  const fromTrimmed = dateFrom?.trim() || '';
  const toTrimmed = dateTo?.trim() || '';
  if (!fromTrimmed || !toTrimmed) return false;
  if (!isValidIsoDate(fromTrimmed) || !isValidIsoDate(toTrimmed)) return false;
  return fromTrimmed > toTrimmed;
}

/**
 * Parse a decimal rupee input (string or finite number) into exact integer paise (`bigint`).
 * Avoids binary float multiplication rounding drift for decimal strings such as "12000.10".
 */
export function parseCurrencyToPaise(
  input: string | number | null | undefined,
  options: { allowZero?: boolean; maxPaise?: bigint } = {},
): bigint | null {
  const { allowZero = false, maxPaise = MAX_CURRENCY_PAISE } = options;

  let normalizedStr: string;
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0) return null;
    if (input > MAX_CURRENCY_AMOUNT) return null;
    const roundedCents = Math.round(input * 100);
    // Reject float numbers with sub-paise fractional noise beyond IEEE-754 representation epsilon
    if (Math.abs(input * 100 - roundedCents) > 1e-4) return null;
    const paise = BigInt(roundedCents);
    if (!allowZero && paise <= 0n) return null;
    if (paise > maxPaise) return null;
    return paise;
  }

  if (typeof input !== 'string') return null;
  normalizedStr = input.trim().replace(/,/g, '');
  if (!normalizedStr) return null;

  const match = /^(\d{1,14})(?:\.(\d{1,2}))?$/.exec(normalizedStr);
  if (!match) return null;

  const wholePart = BigInt(match[1]);
  const fracPart = match[2] ? BigInt(match[2].padEnd(2, '0')) : 0n;
  const paise = wholePart * 100n + fracPart;

  if (!allowZero && paise <= 0n) return null;
  if (paise > maxPaise) return null;
  return paise;
}

export function paiseToRupeesNumber(paise: bigint): number {
  return Number(paise) / 100;
}

export function formatPaiseDecimalString(paise: bigint): string {
  const sign = paise < 0n ? '-' : '';
  const abs = paise < 0n ? -paise : paise;
  const whole = abs / 100n;
  const frac = abs % 100n;
  return `${sign}${whole.toString()}.${frac.toString().padStart(2, '0')}`;
}

export type CoverageVarianceStatus = 'exact' | 'surplus' | 'shortfall';

export function getCoverageVarianceStatus(leftPaise: bigint): CoverageVarianceStatus {
  if (leftPaise === 0n) return 'exact';
  return leftPaise > 0n ? 'surplus' : 'shortfall';
}

export interface NormalizedStatusFields {
  status: ChequeStatus;
  clearedDate: string | null;
  bounceDate: string | null;
  bounceReason: string | null;
}

export type NormalizeStatusResult =
  | { ok: true; value: NormalizedStatusFields }
  | { ok: false; error: string };

export function normalizeStatusFields(input: {
  status: unknown;
  clearedDate?: unknown;
  bounceDate?: unknown;
  bounceReason?: unknown;
}): NormalizeStatusResult {
  if (typeof input.status !== 'string' || !(CHEQUE_STATUSES as readonly string[]).includes(input.status)) {
    return { ok: false, error: 'Status must be pending, cleared, bounced, or cancelled.' };
  }

  const status = input.status as ChequeStatus;

  if (status === 'cleared') {
    if (!isValidIsoDate(input.clearedDate)) {
      return { ok: false, error: 'Cleared date must be a valid calendar date (YYYY-MM-DD).' };
    }
    return {
      ok: true,
      value: {
        status,
        clearedDate: input.clearedDate.trim(),
        bounceDate: null,
        bounceReason: null,
      },
    };
  }

  if (status === 'bounced') {
    if (!isValidIsoDate(input.bounceDate)) {
      return { ok: false, error: 'Bounce date must be a valid calendar date (YYYY-MM-DD).' };
    }
    const trimmedReason = typeof input.bounceReason === 'string' ? input.bounceReason.trim() : '';
    if (!trimmedReason) {
      return { ok: false, error: 'Bounce reason is required when marking a cheque as bounced.' };
    }
    if (trimmedReason.length > MAX_BOUNCE_REASON_LENGTH) {
      return {
        ok: false,
        error: `Bounce reason must be ${MAX_BOUNCE_REASON_LENGTH} characters or less.`,
      };
    }
    return {
      ok: true,
      value: {
        status,
        clearedDate: null,
        bounceDate: input.bounceDate.trim(),
        bounceReason: trimmedReason,
      },
    };
  }

  return {
    ok: true,
    value: {
      status,
      clearedDate: null,
      bounceDate: null,
      bounceReason: null,
    },
  };
}

export function getDateForBasis(
  cheque: { chequeDate: string; issueDate: string; clearedDate?: string | null },
  basis: DateBasis,
): string | null {
  if (basis === 'issueDate') return cheque.issueDate;
  if (basis === 'clearedDate') {
    const trimmed = cheque.clearedDate?.trim() || '';
    return trimmed || null;
  }
  return cheque.chequeDate;
}
