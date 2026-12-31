import type {
  ChequeInput,
  ChequeRecord,
  LedgerBackupPayload,
  LedgerData,
} from '../types/cheque';

/**
 * Per-account persistence contract communicating strictly with same-origin /api routes.
 */
export interface ChequeStoreAdapter {
  loadLedger(): Promise<LedgerData>;
  saveCheque(input: ChequeInput, existingId?: string): Promise<ChequeRecord>;
  updateChequesBulk(ids: string[], patch: Partial<ChequeRecord>): Promise<ChequeRecord[]>;
  deleteCheque(id: string): Promise<void>;
  updateBankBalance(balance: number): Promise<number>;
  clearLedgerData(): Promise<LedgerData>;
  exportBackupJson(): Promise<string>;
  importBackupJson(rawJson: string): Promise<LedgerData>;
}

async function apiRequest<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  const body = (await response.json().catch(() => ({}))) as T & { error?: string };

  if (!response.ok) {
    throw new Error(body.error || `Request failed (${response.status}).`);
  }

  return body;
}

export function createChequeStore(_userId: string): ChequeStoreAdapter {
  return {
    async loadLedger(): Promise<LedgerData> {
      return apiRequest<LedgerData>('/api/ledger', { method: 'GET' });
    },

    async saveCheque(input: ChequeInput, existingId?: string): Promise<ChequeRecord> {
      const data = await apiRequest<{ cheque: ChequeRecord }>('/api/cheques', {
        method: 'POST',
        body: JSON.stringify({ input, existingId }),
      });
      return data.cheque;
    },

    async updateChequesBulk(ids: string[], patch: Partial<ChequeRecord>): Promise<ChequeRecord[]> {
      const data = await apiRequest<{ cheques: ChequeRecord[] }>('/api/cheques', {
        method: 'PATCH',
        body: JSON.stringify({ ids, patch }),
      });
      return data.cheques;
    },

    async deleteCheque(id: string): Promise<void> {
      await apiRequest<{ ok: boolean }>(`/api/cheques?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    async updateBankBalance(balance: number): Promise<number> {
      const data = await apiRequest<{ bankBalance: number }>('/api/ledger', {
        method: 'PATCH',
        body: JSON.stringify({ bankBalance: balance }),
      });
      return data.bankBalance;
    },

    async clearLedgerData(): Promise<LedgerData> {
      return apiRequest<LedgerData>('/api/ledger', {
        method: 'POST',
        body: JSON.stringify({ action: 'clear' }),
      });
    },

    async exportBackupJson(): Promise<string> {
      const ledger = await apiRequest<LedgerData>('/api/ledger', { method: 'GET' });
      const payload: LedgerBackupPayload = {
        app: 'VyaparCheque',
        version: 2,
        exportedAt: new Date().toISOString(),
        bankBalance: ledger.bankBalance,
        cheques: ledger.cheques,
      };
      return JSON.stringify(payload, null, 2);
    },

    async importBackupJson(rawJson: string): Promise<LedgerData> {
      return apiRequest<LedgerData>('/api/ledger', {
        method: 'POST',
        body: JSON.stringify({ action: 'import', rawJson }),
      });
    },
  };
}
