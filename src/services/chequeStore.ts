import { CHEQUE_STATUSES } from '../../shared/ledgerRules.js';
import type {
  ChequeEventRecord,
  ChequeInput,
  ChequeRecord,
  ChequeStatus,
  LedgerCursor,
  LedgerData,
  LedgerPagination,
  LedgerSummary,
  UserAccountProfile,
} from '../types/cheque.js';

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

export interface ChequePhotoResult {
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

/**
 * Per-account persistence contract communicating strictly with same-origin /api routes.
 */
export interface ChequeStoreAdapter {
  loadLedger(options?: {
    today?: string;
    selectedDate?: string;
    limit?: number;
  }): Promise<LedgerData>;
  loadChequesPage(options: {
    cursorCreatedAt: string;
    cursorId: string;
    snapshotAt?: string;
    limit?: number;
  }): Promise<ChequesPageResponse>;
  getChequePhoto(id: string): Promise<ChequePhotoResult>;
  saveCheque(
    input: ChequeInput,
    existingId?: string,
    options?: {
      expectedUpdatedAt?: string;
      operationId?: string;
      today?: string;
      selectedDate?: string;
    }
  ): Promise<SaveChequeResponse>;
  updateChequesBulk(
    items: BulkTransitionItem[],
    patch: BulkTransitionPatch,
    options?: { today?: string; selectedDate?: string }
  ): Promise<BulkTransitionResponse>;
  archiveCheque(
    id: string,
    options?: {
      expectedUpdatedAt?: string;
      reason?: string;
      today?: string;
      selectedDate?: string;
    }
  ): Promise<ArchiveChequeResponse>;
  updateBankBalance(
    balance: number,
    balancePromptDate?: string
  ): Promise<{
    bankBalance: number;
    balanceConfirmedAt: string | null;
    lastBalancePromptDate: string | null;
  }>;
  confirmBankBalance(
    balancePromptDate?: string
  ): Promise<{
    bankBalance: number;
    balanceConfirmedAt: string | null;
    lastBalancePromptDate: string | null;
  }>;
  markBalancePromptSeen(balancePromptDate: string): Promise<string | null>;
  updateProfile(profile: UserAccountProfile): Promise<UserAccountProfile>;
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

async function apiRequest<T>(
  url: string,
  init: RequestInit,
  validate?: (raw: unknown) => T
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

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

  if (validate) {
    return validate(parsed);
  }

  if (!isRecord(parsed)) {
    throw new Error('Malformed server response.');
  }
  return parsed as T;
}

export function createChequeStore(_userId: string): ChequeStoreAdapter {
  return {
    async loadLedger(options = {}): Promise<LedgerData> {
      const params = new URLSearchParams();
      if (options.today) params.set('today', options.today);
      if (options.selectedDate) params.set('selectedDate', options.selectedDate);
      if (options.limit) params.set('limit', String(options.limit));
      const qs = params.toString();
      return apiRequest<LedgerData>(
        qs ? `/api/ledger?${qs}` : '/api/ledger',
        { method: 'GET' },
        validateLedgerResponse
      );
    },

    async loadChequesPage(options): Promise<ChequesPageResponse> {
      const params = new URLSearchParams({
        cursorCreatedAt: options.cursorCreatedAt,
        cursorId: options.cursorId,
      });
      if (options.snapshotAt) params.set('snapshotAt', options.snapshotAt);
      if (options.limit) params.set('limit', String(options.limit));

      return apiRequest<ChequesPageResponse>(
        `/api/cheques?${params.toString()}`,
        { method: 'GET' },
        (raw) => {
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
        }
      );
    },

    async getChequePhoto(id: string): Promise<ChequePhotoResult> {
      return apiRequest<ChequePhotoResult>(
        `/api/cheques?id=${encodeURIComponent(id)}`,
        { method: 'GET' },
        (raw) => {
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
        }
      );
    },

    async saveCheque(input, existingId, options = {}): Promise<SaveChequeResponse> {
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
        (raw) => {
          if (!isRecord(raw)) throw new Error('Malformed save response.');
          return {
            cheque: validateChequeRecord(raw.cheque),
            idempotentReplay: Boolean(raw.idempotentReplay),
            summary: validateSummaryOptional(raw.summary),
          };
        }
      );
    },

    async updateChequesBulk(items, patch, options = {}): Promise<BulkTransitionResponse> {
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
        (raw) => {
          if (!isRecord(raw) || !Array.isArray(raw.updatedIds) || !Array.isArray(raw.updatedCheques)) {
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
        }
      );
    },

    async archiveCheque(id, options = {}): Promise<ArchiveChequeResponse> {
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
        (raw) => {
          if (!isRecord(raw) || raw.ok !== true) {
            throw new Error('Malformed archive response.');
          }
          return {
            archivedId: typeof raw.archivedId === 'string' ? raw.archivedId : id,
            archivedAt: typeof raw.archivedAt === 'string' ? raw.archivedAt : null,
            summary: validateSummaryOptional(raw.summary),
          };
        }
      );
    },

    async updateBankBalance(balance: number, balancePromptDate?: string) {
      const payload: { bankBalance: number; balancePromptDate?: string } = {
        bankBalance: balance,
      };
      if (balancePromptDate) {
        payload.balancePromptDate = balancePromptDate;
      }
      return apiRequest(
        '/api/ledger',
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
        (raw) => {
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
        }
      );
    },

    async confirmBankBalance(balancePromptDate?: string) {
      const payload: { confirmBalance: true; balancePromptDate?: string } = {
        confirmBalance: true,
      };
      if (balancePromptDate) {
        payload.balancePromptDate = balancePromptDate;
      }
      return apiRequest(
        '/api/ledger',
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
        (raw) => {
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
        }
      );
    },

    async markBalancePromptSeen(balancePromptDate: string): Promise<string | null> {
      const data = await apiRequest<{ lastBalancePromptDate: string | null }>('/api/ledger', {
        method: 'PATCH',
        body: JSON.stringify({ balancePromptDate }),
      });
      return data.lastBalancePromptDate ?? balancePromptDate;
    },

    async updateProfile(profile: UserAccountProfile): Promise<UserAccountProfile> {
      const data = await apiRequest<{ profile: UserAccountProfile }>(
        '/api/ledger',
        {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: profile.fullName,
            businessName: profile.businessName,
          }),
        },
        (raw) => {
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
        }
      );
      return data.profile;
    },
  };
}
