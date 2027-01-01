import type {
  ChequeInput,
  ChequeRecord,
  LedgerData,
  UserAccountProfile,
} from '../types/cheque';

export interface ChequePhotoResult {
  photoDataUrl: string | null;
  photoName: string | null;
}

/**
 * Per-account persistence contract communicating strictly with same-origin /api routes.
 */
export interface ChequeStoreAdapter {
  loadLedger(): Promise<LedgerData>;
  getChequePhoto(id: string): Promise<ChequePhotoResult>;
  saveCheque(input: ChequeInput, existingId?: string): Promise<ChequeRecord>;
  updateChequesBulk(ids: string[], patch: Partial<ChequeRecord>): Promise<ChequeRecord[]>;
  deleteCheque(id: string): Promise<void>;
  updateBankBalance(
    balance: number,
    balancePromptDate?: string
  ): Promise<{ bankBalance: number; lastBalancePromptDate: string | null }>;
  markBalancePromptSeen(balancePromptDate: string): Promise<string | null>;
  updateProfile(profile: UserAccountProfile): Promise<UserAccountProfile>;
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

    async getChequePhoto(id: string): Promise<ChequePhotoResult> {
      return apiRequest<ChequePhotoResult>(`/api/cheques?id=${encodeURIComponent(id)}`, {
        method: 'GET',
      });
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

    async updateBankBalance(
      balance: number,
      balancePromptDate?: string
    ): Promise<{ bankBalance: number; lastBalancePromptDate: string | null }> {
      const payload: { bankBalance: number; balancePromptDate?: string } = {
        bankBalance: balance,
      };
      if (balancePromptDate) {
        payload.balancePromptDate = balancePromptDate;
      }
      return apiRequest<{ bankBalance: number; lastBalancePromptDate: string | null }>(
        '/api/ledger',
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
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
      const data = await apiRequest<{ profile: UserAccountProfile }>('/api/ledger', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: profile.fullName,
          businessName: profile.businessName,
        }),
      });
      return data.profile;
    },
  };
}
