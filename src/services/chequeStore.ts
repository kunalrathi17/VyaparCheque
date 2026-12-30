import { buildSeedLedgerData } from '../data/seedCheques';
import type {
  BankAccount,
  ChequeInput,
  ChequeRecord,
  ChequeStatus,
  LedgerBackupPayload,
  LedgerData,
} from '../types/cheque';
import { getTodayISO } from '../utils/cashflow';

const STORAGE_KEYS = {
  accounts: 'vyaparcheque:v1:accounts',
  cheques: 'vyaparcheque:v1:cheques',
} as const;

const VALID_STATUSES: ReadonlySet<ChequeStatus> = new Set([
  'pending',
  'cleared',
  'bounced',
  'cancelled',
]);

/**
 * Repository contract separating UI components from persistence.
 * Swap LocalStorageChequeStore with a SupabaseChequeStore later without changing UI code.
 */
export interface ChequeStoreAdapter {
  loadLedger(): Promise<LedgerData>;
  saveCheque(input: ChequeInput, existingId?: string): Promise<ChequeRecord>;
  updateChequesBulk(ids: string[], patch: Partial<ChequeRecord>): Promise<ChequeRecord[]>;
  deleteCheque(id: string): Promise<void>;
  updateBankBalance(bankAccountId: string, balance: number): Promise<BankAccount[]>;
  resetDemoData(): Promise<LedgerData>;
  exportBackupJson(): Promise<string>;
  importBackupJson(rawJson: string): Promise<LedgerData>;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `chq-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `chq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function readStorageJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeStorageJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    if (
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')
    ) {
      throw new Error(
        'Browser storage is full. Remove or replace a cheque photo, or export a JSON backup first.'
      );
    }
    throw new Error('Could not save changes to local browser storage.');
  }
}

function isValidBankAccount(item: unknown): item is BankAccount {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.trim().length > 0 &&
    typeof candidate.name === 'string' &&
    candidate.name.trim().length > 0 &&
    typeof candidate.bankName === 'string' &&
    typeof candidate.accountMask === 'string' &&
    (candidate.accountType === 'current' || candidate.accountType === 'od') &&
    typeof candidate.currentBalance === 'number' &&
    Number.isFinite(candidate.currentBalance) &&
    candidate.currentBalance >= 0
  );
}

function isValidChequeRecord(item: unknown): item is ChequeRecord {
  if (!item || typeof item !== 'object') return false;
  const c = item as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    c.id.trim().length > 0 &&
    typeof c.chequeNumber === 'string' &&
    typeof c.bankAccountId === 'string' &&
    typeof c.payeeName === 'string' &&
    c.payeeName.trim().length > 0 &&
    typeof c.amount === 'number' &&
    Number.isFinite(c.amount) &&
    c.amount > 0 &&
    typeof c.issueDate === 'string' &&
    typeof c.chequeDate === 'string' &&
    typeof c.status === 'string' &&
    VALID_STATUSES.has(c.status as ChequeStatus) &&
    typeof c.notes === 'string'
  );
}

export class LocalStorageChequeStore implements ChequeStoreAdapter {
  private readOrSeed(): LedgerData {
    const storedAccounts = readStorageJson<unknown>(STORAGE_KEYS.accounts);
    const storedCheques = readStorageJson<unknown>(STORAGE_KEYS.cheques);

    if (
      Array.isArray(storedAccounts) &&
      storedAccounts.length > 0 &&
      storedAccounts.every(isValidBankAccount) &&
      Array.isArray(storedCheques) &&
      storedCheques.every(isValidChequeRecord)
    ) {
      return {
        bankAccounts: storedAccounts,
        cheques: storedCheques,
      };
    }

    const seeded = buildSeedLedgerData(getTodayISO());
    writeStorageJson(STORAGE_KEYS.accounts, seeded.bankAccounts);
    writeStorageJson(STORAGE_KEYS.cheques, seeded.cheques);
    return seeded;
  }

  async loadLedger(): Promise<LedgerData> {
    return this.readOrSeed();
  }

  async saveCheque(input: ChequeInput, existingId?: string): Promise<ChequeRecord> {
    const data = this.readOrSeed();
    const now = new Date().toISOString();

    const sanitizedChequeNumber = input.chequeNumber.trim();
    const sanitizedPayee = input.payeeName.trim();
    const sanitizedAmount = Math.round(input.amount * 100) / 100;

    if (!/^\d{6}$/.test(sanitizedChequeNumber)) {
      throw new Error('Cheque number must be exactly 6 digits.');
    }
    if (!sanitizedPayee) {
      throw new Error('Payee name is required.');
    }
    if (!Number.isFinite(sanitizedAmount) || sanitizedAmount <= 0) {
      throw new Error('Amount must be greater than ₹0.');
    }

    const idx = existingId ? data.cheques.findIndex((c) => c.id === existingId) : -1;
    let savedRecord: ChequeRecord;
    let nextCheques: ChequeRecord[];

    if (idx >= 0) {
      const prev = data.cheques[idx];
      savedRecord = {
        ...prev,
        chequeNumber: sanitizedChequeNumber,
        bankAccountId: input.bankAccountId,
        payeeName: sanitizedPayee,
        amount: sanitizedAmount,
        issueDate: input.issueDate,
        chequeDate: input.chequeDate,
        status: input.status,
        notes: input.notes.trim(),
        photoDataUrl: input.photoDataUrl,
        photoName: input.photoName,
        clearedDate:
          input.status === 'cleared' ? input.clearedDate || getTodayISO() : undefined,
        bounceReason: input.status === 'bounced' ? input.bounceReason?.trim() : undefined,
        bounceDate:
          input.status === 'bounced' ? input.bounceDate || getTodayISO() : undefined,
        reissuedFromChequeId: input.reissuedFromChequeId ?? prev.reissuedFromChequeId,
        updatedAt: now,
      };
      nextCheques = data.cheques.slice();
      nextCheques[idx] = savedRecord;
    } else {
      const newId = createId();
      savedRecord = {
        id: newId,
        chequeNumber: sanitizedChequeNumber,
        bankAccountId: input.bankAccountId,
        payeeName: sanitizedPayee,
        amount: sanitizedAmount,
        issueDate: input.issueDate,
        chequeDate: input.chequeDate,
        status: input.status,
        notes: input.notes.trim(),
        photoDataUrl: input.photoDataUrl,
        photoName: input.photoName,
        clearedDate:
          input.status === 'cleared' ? input.clearedDate || getTodayISO() : undefined,
        bounceReason: input.status === 'bounced' ? input.bounceReason?.trim() : undefined,
        bounceDate:
          input.status === 'bounced' ? input.bounceDate || getTodayISO() : undefined,
        reissuedFromChequeId: input.reissuedFromChequeId,
        createdAt: now,
        updatedAt: now,
      };

      nextCheques = [savedRecord, ...data.cheques];

      // Link replacement cheque back to the original bounced/expiring cheque when re-issued
      if (input.reissuedFromChequeId) {
        nextCheques = nextCheques.map((item) =>
          item.id === input.reissuedFromChequeId
            ? { ...item, replacedByChequeId: newId, updatedAt: now }
            : item
        );
      }
    }

    writeStorageJson(STORAGE_KEYS.cheques, nextCheques);
    return savedRecord;
  }

  async updateChequesBulk(ids: string[], patch: Partial<ChequeRecord>): Promise<ChequeRecord[]> {
    const data = this.readOrSeed();
    const idSet = new Set(ids);
    const now = new Date().toISOString();

    const nextCheques = data.cheques.map((cheque) => {
      if (!idSet.has(cheque.id)) return cheque;
      return {
        ...cheque,
        ...patch,
        updatedAt: now,
      };
    });

    writeStorageJson(STORAGE_KEYS.cheques, nextCheques);
    return nextCheques;
  }

  async deleteCheque(id: string): Promise<void> {
    const data = this.readOrSeed();
    const nextCheques = data.cheques.filter((c) => c.id !== id);
    writeStorageJson(STORAGE_KEYS.cheques, nextCheques);
  }

  async updateBankBalance(bankAccountId: string, balance: number): Promise<BankAccount[]> {
    if (!Number.isFinite(balance) || balance < 0) {
      throw new Error('Bank balance must be ₹0 or greater.');
    }
    const data = this.readOrSeed();
    const now = new Date().toISOString();
    const rounded = Math.round(balance * 100) / 100;

    const nextAccounts = data.bankAccounts.map((acc) =>
      acc.id === bankAccountId
        ? { ...acc, currentBalance: rounded, updatedAt: now }
        : acc
    );
    writeStorageJson(STORAGE_KEYS.accounts, nextAccounts);
    return nextAccounts;
  }

  async resetDemoData(): Promise<LedgerData> {
    const fresh = buildSeedLedgerData(getTodayISO());
    writeStorageJson(STORAGE_KEYS.accounts, fresh.bankAccounts);
    writeStorageJson(STORAGE_KEYS.cheques, fresh.cheques);
    return fresh;
  }

  async exportBackupJson(): Promise<string> {
    const data = this.readOrSeed();
    const payload: LedgerBackupPayload = {
      app: 'VyaparCheque',
      version: 1,
      exportedAt: new Date().toISOString(),
      bankAccounts: data.bankAccounts,
      cheques: data.cheques,
    };
    return JSON.stringify(payload, null, 2);
  }

  async importBackupJson(rawJson: string): Promise<LedgerData> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw new Error('The selected file does not contain valid JSON.');
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid backup format.');
    }

    const obj = parsed as Record<string, unknown>;
    if (obj.app !== 'VyaparCheque' || obj.version !== 1) {
      throw new Error('Unrecognized backup file. Choose a VyaparCheque v1 JSON export.');
    }

    if (
      !Array.isArray(obj.bankAccounts) ||
      obj.bankAccounts.length === 0 ||
      !obj.bankAccounts.every(isValidBankAccount)
    ) {
      throw new Error('Backup contains invalid or missing bank account records.');
    }

    if (!Array.isArray(obj.cheques) || !obj.cheques.every(isValidChequeRecord)) {
      throw new Error('Backup contains invalid cheque records.');
    }

    const nextData: LedgerData = {
      bankAccounts: obj.bankAccounts,
      cheques: obj.cheques,
    };

    writeStorageJson(STORAGE_KEYS.accounts, nextData.bankAccounts);
    writeStorageJson(STORAGE_KEYS.cheques, nextData.cheques);
    return nextData;
  }
}

export const chequeStore: ChequeStoreAdapter = new LocalStorageChequeStore();
