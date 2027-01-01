import { useCallback, useEffect, useMemo, useState } from 'react';
import { createChequeStore } from '../services/chequeStore';
import type { ChequeInput, ChequeRecord, UserAccountProfile } from '../types/cheque';
import { getTodayISO } from '../utils/cashflow';

export interface ToastNotice {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
}

const EMPTY_CHEQUES: ChequeRecord[] = [];
const PROMPT_DATE_STORAGE_PREFIX = 'vc:opening-balance-prompt:';

function readLocalPromptDate(userId: string): string | null {
  try {
    return window.localStorage.getItem(`${PROMPT_DATE_STORAGE_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

function writeLocalPromptDate(userId: string, dateISO: string): void {
  try {
    window.localStorage.setItem(`${PROMPT_DATE_STORAGE_PREFIX}${userId}`, dateISO);
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function useChequeLedger(userId: string | null) {
  const [bankBalance, setBankBalance] = useState<number>(0);
  const [cheques, setCheques] = useState<ChequeRecord[]>([]);
  const [profile, setProfile] = useState<UserAccountProfile | null>(null);
  const [lastBalancePromptDate, setLastBalancePromptDate] = useState<string | null>(null);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [loadSucceededUserId, setLoadSucceededUserId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const store = useMemo(() => (userId ? createChequeStore(userId) : null), [userId]);
  const isReadyForUser = Boolean(userId && loadedUserId === userId);
  const isLoading = Boolean(userId && !isReadyForUser);

  const showToast = useCallback((message: string, kind: ToastNotice['kind'] = 'success') => {
    setToast({ id: Date.now(), kind, message });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!store || !userId) return;

    let active = true;
    store
      .loadLedger()
      .then((data) => {
        if (!active) return;
        const todayISO = getTodayISO();
        const serverPromptDate = data.lastBalancePromptDate ?? null;
        const localPromptDate = readLocalPromptDate(userId);
        const effectivePromptDate =
          serverPromptDate === todayISO || localPromptDate === todayISO
            ? todayISO
            : serverPromptDate;

        if (effectivePromptDate === todayISO && localPromptDate !== todayISO) {
          writeLocalPromptDate(userId, todayISO);
        }

        setBankBalance(data.bankBalance);
        setCheques(data.cheques);
        setProfile(data.profile ?? null);
        setLastBalancePromptDate(effectivePromptDate);
        setLoadedUserId(userId);
        setLoadSucceededUserId(userId);
      })
      .catch((err) => {
        if (!active) return;
        setLoadedUserId(userId);
        setLoadSucceededUserId(null);
        showToast(err instanceof Error ? err.message : 'Failed to load ledger data.', 'error');
      });

    return () => {
      active = false;
    };
  }, [store, userId, showToast]);

  const activeBankBalance = isReadyForUser ? bankBalance : 0;
  const activeCheques = isReadyForUser ? cheques : EMPTY_CHEQUES;
  const activeProfile = isReadyForUser ? profile : null;
  const todayISO = getTodayISO();
  const shouldPromptOpeningBalance = Boolean(
    userId &&
      loadSucceededUserId === userId &&
      lastBalancePromptDate !== todayISO
  );

  const knownParties = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of activeCheques) {
      const clean = c.payeeName.trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.set(key, clean);
      }
    }
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
  }, [activeCheques]);

  const saveCheque = useCallback(
    async (input: ChequeInput, existingId?: string): Promise<ChequeRecord | null> => {
      if (!store) return null;
      try {
        const saved = await store.saveCheque(input, existingId);
        const latest = await store.loadLedger();
        setBankBalance(latest.bankBalance);
        setCheques(latest.cheques);
        showToast(
          existingId ? `Cheque #${saved.chequeNumber} updated` : `Cheque #${saved.chequeNumber} recorded`
        );
        return saved;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not save cheque.', 'error');
        return null;
      }
    },
    [store, showToast]
  );

  const markChequeCleared = useCallback(
    async (cheque: ChequeRecord) => {
      if (!store) return;
      try {
        const todayISO = getTodayISO();
        const nextCheques = await store.updateChequesBulk([cheque.id], {
          status: 'cleared',
          clearedDate: todayISO,
          bounceReason: undefined,
          bounceDate: undefined,
        });
        setCheques(nextCheques);
        showToast(`Cheque #${cheque.chequeNumber} marked cleared`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not update cheque.', 'error');
      }
    },
    [store, showToast]
  );

  const markChequeBounced = useCallback(
    async (cheque: ChequeRecord, bounceReason: string, bounceDate: string) => {
      if (!store) return;
      try {
        const nextCheques = await store.updateChequesBulk([cheque.id], {
          status: 'bounced',
          bounceReason: bounceReason.trim(),
          bounceDate,
          clearedDate: undefined,
        });
        setCheques(nextCheques);
        showToast(`Cheque #${cheque.chequeNumber} marked bounced`, 'info');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not update cheque.', 'error');
      }
    },
    [store, showToast]
  );

  const markChequeCancelled = useCallback(
    async (cheque: ChequeRecord) => {
      if (!store) return;
      try {
        const nextCheques = await store.updateChequesBulk([cheque.id], {
          status: 'cancelled',
          clearedDate: undefined,
          bounceReason: undefined,
          bounceDate: undefined,
        });
        setCheques(nextCheques);
        showToast(`Cheque #${cheque.chequeNumber} cancelled`, 'info');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not cancel cheque.', 'error');
      }
    },
    [store, showToast]
  );

  const markChequesClearedBulk = useCallback(
    async (ids: string[]) => {
      if (!store || ids.length === 0) return;
      try {
        const todayISO = getTodayISO();
        const nextCheques = await store.updateChequesBulk(ids, {
          status: 'cleared',
          clearedDate: todayISO,
          bounceReason: undefined,
          bounceDate: undefined,
        });
        setCheques(nextCheques);
        showToast(`${ids.length} ${ids.length === 1 ? 'cheque' : 'cheques'} marked cleared`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not update selected cheques.', 'error');
      }
    },
    [store, showToast]
  );

  const deleteCheque = useCallback(
    async (cheque: ChequeRecord) => {
      if (!store) return;
      try {
        await store.deleteCheque(cheque.id);
        setCheques((prev) => prev.filter((item) => item.id !== cheque.id));
        showToast(`Cheque #${cheque.chequeNumber} deleted`, 'info');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not delete cheque.', 'error');
      }
    },
    [store, showToast]
  );

  const updateBankBalance = useCallback(
    async (balance: number, promptDate?: string): Promise<boolean> => {
      if (!store || !userId) return false;
      try {
        const result = await store.updateBankBalance(balance, promptDate);
        setBankBalance(result.bankBalance);
        if (promptDate) {
          const syncedDate = result.lastBalancePromptDate ?? promptDate;
          writeLocalPromptDate(userId, syncedDate);
          setLastBalancePromptDate(syncedDate);
        }
        showToast(promptDate ? 'Opening balance updated' : 'Bank balance updated');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not update balance.', 'error');
        return false;
      }
    },
    [store, userId, showToast]
  );

  const dismissOpeningBalancePrompt = useCallback(
    (promptDate: string) => {
      if (!userId) return;
      writeLocalPromptDate(userId, promptDate);
      setLastBalancePromptDate(promptDate);
      if (store) {
        void store.markBalancePromptSeen(promptDate).catch(() => undefined);
      }
    },
    [store, userId]
  );

  return {
    bankBalance: activeBankBalance,
    cheques: activeCheques,
    profile: activeProfile,
    knownParties,
    isLoading,
    shouldPromptOpeningBalance,
    toast,
    dismissToast,
    showToast,
    saveCheque,
    markChequeCleared,
    markChequeBounced,
    markChequeCancelled,
    markChequesClearedBulk,
    deleteCheque,
    updateBankBalance,
    dismissOpeningBalancePrompt,
  };
}
