import { buildTestLedgerData } from '../data/testCheques';
import type {
  ChequeInput,
  ChequeRecord,
  ChequeStatus,
  LedgerBackupPayload,
  LedgerData,
} from '../types/cheque';
import { getTodayISO } from '../utils/cashflow';

const STORAGE_KEYS = {
  balance: 'vyaparcheque:v1:balance',
  legacyAccounts: 'vyaparcheque:v1:accounts',
  cheques: 'vyaparcheque:v1:cheques',
  purgedSeed: 'vyaparcheque:v2:purged_seed',
  loadedTenTest: 'vyaparcheque:v3:loaded_10_test',
} as const;

const SEED_CHEQUE_IDS: ReadonlySet<string> = new Set([
  'chq-101',
  'chq-102',
  'chq-103',
  'chq-104',
  'chq-105',
  'chq-106',
  'chq-107',
  'chq-108',
  'chq-109',
  'chq-110',
  'chq-111',
  'chq-112',
  'chq-113',
  'chq-114',
  'chq-115',
  'chq-116',
  'chq-117',
  'chq-118',
  'chq-119',
  'chq-120',
  'chq-121',
]);

const VALID_STATUSES: ReadonlySet<ChequeStatus> = new Set([
  'pending',
  'cleared',
  'bounced',
  'cancelled',
]);

/**
 * Repository contract separating UI components from persistence.
 * Swap LocalStorageChequeStore with a backend store later without changing UI code.
 */
export interface ChequeStoreAdapter {
  loadLedger(): Promise<LedgerData>;
  saveCheque(input: ChequeInput, existingId?: string): Promise<ChequeRecord>;
  updateChequesBulk(ids: string[], patch: Partial<ChequeRecord>): Promise<ChequeRecord[]>;
  deleteCheque(id: string): Promise<void>;
  updateBankBalance(balance: number): Promise<number>;
  loadTestData(): Promise<LedgerData>;
  clearLedgerData(): Promise<LedgerData>;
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

function removeStorageKey(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage cleanup error
  }
}

function isValidBalance(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isValidChequeRecord(item: unknown): item is ChequeRecord {
  if (!item || typeof item !== 'object') return false;
  const c = item as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    c.id.trim().length > 0 &&
    typeof c.chequeNumber === 'string' &&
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

function sanitizeChequeRecord(c: ChequeRecord): ChequeRecord {
  const now = new Date().toISOString();
  return {
    id: c.id,
    chequeNumber: c.chequeNumber,
    payeeName: c.payeeName,
    amount: c.amount,
    issueDate: c.issueDate,
    chequeDate: c.chequeDate,
    status: c.status,
    notes: c.notes,
    photoDataUrl: c.photoDataUrl,
    photoName: c.photoName,
    clearedDate: c.clearedDate,
    bounceReason: c.bounceReason,
    bounceDate: c.bounceDate,
    createdAt: typeof c.createdAt === 'string' ? c.createdAt : now,
    updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : now,
  };
}

function extractLegacyAccountsBalance(rawAccounts: unknown): number | null {
  if (!Array.isArray(rawAccounts) || rawAccounts.length === 0) return null;
  let total = 0;
  for (const item of rawAccounts) {
    if (!item || typeof item !== 'object') return null;
    const bal = (item as Record<string, unknown>).currentBalance;
    if (!isValidBalance(bal)) return null;
    total += bal;
  }
  return Math.round(total * 100) / 100;
}

export class LocalStorageChequeStore implements ChequeStoreAdapter {
  private readOrInitialize(): LedgerData {
    const storedBalance = readStorageJson<unknown>(STORAGE_KEYS.balance);
    const storedCheques = readStorageJson<unknown>(STORAGE_KEYS.cheques);
    const legacyAccounts = readStorageJson<unknown>(STORAGE_KEYS.legacyAccounts);
    const legacyBalance = extractLegacyAccountsBalance(legacyAccounts);

    let bankBalance = 0;
    let cheques: ChequeRecord[] = [];
    let hasStoredData = false;

    if (
      isValidBalance(storedBalance) &&
      Array.isArray(storedCheques) &&
      storedCheques.every(isValidChequeRecord)
    ) {
      bankBalance = storedBalance;
      cheques = storedCheques.map(sanitizeChequeRecord);
      hasStoredData = true;
    } else if (
      legacyBalance !== null &&
      Array.isArray(storedCheques) &&
      storedCheques.every(isValidChequeRecord)
    ) {
      bankBalance = legacyBalance;
      cheques = storedCheques.map(sanitizeChequeRecord);
      hasStoredData = true;
    }

    let seedPurged = false;
    try {
      seedPurged = window.localStorage.getItem(STORAGE_KEYS.purgedSeed) === 'true';
    } catch {
      seedPurged = false;
    }

    let loadedTenTest = false;
    try {
      loadedTenTest = window.localStorage.getItem(STORAGE_KEYS.loadedTenTest) === 'true';
    } catch {
      loadedTenTest = false;
    }

    if (!seedPurged) {
      const cleanedCheques = cheques.filter((c) => !SEED_CHEQUE_IDS.has(c.id));
      const cleanedBalance = cleanedCheques.length === 0 ? 0 : bankBalance;
      cheques = cleanedCheques;
      bankBalance = cleanedBalance;
      writeStorageJson(STORAGE_KEYS.balance, bankBalance);
      writeStorageJson(STORAGE_KEYS.cheques, cheques);
      hasStoredData = true;
      try {
        window.localStorage.setItem(STORAGE_KEYS.purgedSeed, 'true');
      } catch {
        // Ignore flag storage failure
      }
      removeStorageKey(STORAGE_KEYS.legacyAccounts);
    }

    if (!loadedTenTest) {
      try {
        window.localStorage.setItem(STORAGE_KEYS.loadedTenTest, 'true');
      } catch {
        // Ignore flag storage failure
      }
      if (cheques.length === 0) {
        const testLedger = buildTestLedgerData(getTodayISO());
        writeStorageJson(STORAGE_KEYS.balance, testLedger.bankBalance);
        writeStorageJson(STORAGE_KEYS.cheques, testLedger.cheques);
        removeStorageKey(STORAGE_KEYS.legacyAccounts);
        return testLedger;
      }
    }

    if (!hasStoredData) {
      const testLedger = buildTestLedgerData(getTodayISO());
      writeStorageJson(STORAGE_KEYS.balance, testLedger.bankBalance);
      writeStorageJson(STORAGE_KEYS.cheques, testLedger.cheques);
      removeStorageKey(STORAGE_KEYS.legacyAccounts);
      return testLedger;
    }

    if (legacyAccounts !== null) {
      writeStorageJson(STORAGE_KEYS.balance, bankBalance);
      writeStorageJson(STORAGE_KEYS.cheques, cheques);
      removeStorageKey(STORAGE_KEYS.legacyAccounts);
    }

    return { bankBalance, cheques };
  }

  async loadLedger(): Promise<LedgerData> {
    return this.readOrInitialize();
  }

  async saveCheque(input: ChequeInput, existingId?: string): Promise<ChequeRecord> {
    const data = this.readOrInitialize();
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
        updatedAt: now,
      };
      nextCheques = data.cheques.slice();
      nextCheques[idx] = savedRecord;
    } else {
      const newId = createId();
      savedRecord = {
        id: newId,
        chequeNumber: sanitizedChequeNumber,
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
        createdAt: now,
        updatedAt: now,
      };

      nextCheques = [savedRecord, ...data.cheques];
    }

    writeStorageJson(STORAGE_KEYS.cheques, nextCheques);
    return savedRecord;
  }

  async updateChequesBulk(ids: string[], patch: Partial<ChequeRecord>): Promise<ChequeRecord[]> {
    const data = this.readOrInitialize();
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
    const data = this.readOrInitialize();
    const nextCheques = data.cheques.filter((c) => c.id !== id);
    writeStorageJson(STORAGE_KEYS.cheques, nextCheques);
  }

  async updateBankBalance(balance: number): Promise<number> {
    if (!Number.isFinite(balance) || balance < 0) {
      throw new Error('Bank balance must be ₹0 or greater.');
    }
    this.readOrInitialize();
    const rounded = Math.round(balance * 100) / 100;
    writeStorageJson(STORAGE_KEYS.balance, rounded);
    return rounded;
  }

  async loadTestData(): Promise<LedgerData> {
    const testLedger = buildTestLedgerData(getTodayISO());
    writeStorageJson(STORAGE_KEYS.balance, testLedger.bankBalance);
    writeStorageJson(STORAGE_KEYS.cheques, testLedger.cheques);
    removeStorageKey(STORAGE_KEYS.legacyAccounts);
    try {
      window.localStorage.setItem(STORAGE_KEYS.purgedSeed, 'true');
      window.localStorage.setItem(STORAGE_KEYS.loadedTenTest, 'true');
    } catch {
      // Ignore flag storage failure
    }
    return testLedger;
  }

  async clearLedgerData(): Promise<LedgerData> {
    writeStorageJson(STORAGE_KEYS.balance, 0);
    writeStorageJson(STORAGE_KEYS.cheques, []);
    removeStorageKey(STORAGE_KEYS.legacyAccounts);
    return { bankBalance: 0, cheques: [] };
  }

  async exportBackupJson(): Promise<string> {
    const data = this.readOrInitialize();
    const payload: LedgerBackupPayload = {
      app: 'VyaparCheque',
      version: 2,
      exportedAt: new Date().toISOString(),
      bankBalance: data.bankBalance,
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
    if (obj.app !== 'VyaparCheque' || (obj.version !== 1 && obj.version !== 2)) {
      throw new Error('Unrecognized backup file. Choose a VyaparCheque JSON export.');
    }

    let nextBalance: number | null = null;
    if (obj.version === 2) {
      if (!isValidBalance(obj.bankBalance)) {
        throw new Error('Backup contains an invalid bank balance.');
      }
      nextBalance = Math.round(obj.bankBalance * 100) / 100;
    } else {
      nextBalance = extractLegacyAccountsBalance(obj.bankAccounts);
      if (nextBalance === null) {
        throw new Error('Backup contains invalid or missing balance data.');
      }
    }

    if (!Array.isArray(obj.cheques) || !obj.cheques.every(isValidChequeRecord)) {
      throw new Error('Backup contains invalid cheque records.');
    }

    const nextData: LedgerData = {
      bankBalance: nextBalance,
      cheques: obj.cheques.map(sanitizeChequeRecord),
    };

    writeStorageJson(STORAGE_KEYS.balance, nextData.bankBalance);
    writeStorageJson(STORAGE_KEYS.cheques, nextData.cheques);
    removeStorageKey(STORAGE_KEYS.legacyAccounts);
    return nextData;
  }
}

export const chequeStore: ChequeStoreAdapter = new LocalStorageChequeStore();
