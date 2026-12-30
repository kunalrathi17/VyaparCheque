import { useCallback, useEffect, useMemo, useState } from 'react';
import { chequeStore } from '../services/chequeStore';
import type { BankAccount, ChequeInput, ChequeRecord } from '../types/cheque';
import { getTodayISO } from '../utils/cashflow';

export interface ToastNotice {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
}

export function useChequeLedger() {
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [cheques, setCheques] = useState<ChequeRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<ToastNotice | null>(null);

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
    let active = true;
    chequeStore
      .loadLedger()
      .then((data) => {
        if (!active) return;
        setBankAccounts(data.bankAccounts);
        setCheques(data.cheques);
      })
      .catch((err) => {
        if (!active) return;
        showToast(err instanceof Error ? err.message : 'Failed to load ledger data.', 'error');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const accountsMap = useMemo(() => {
    return new Map(bankAccounts.map((acc) => [acc.id, acc]));
  }, [bankAccounts]);

  const knownParties = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of cheques) {
      const clean = c.payeeName.trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.set(key, clean);
      }
    }
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
  }, [cheques]);

  const saveCheque = useCallback(
    async (input: ChequeInput, existingId?: string): Promise<ChequeRecord | null> => {
      try {
        const saved = await chequeStore.saveCheque(input, existingId);
        const latest = await chequeStore.loadLedger();
        setBankAccounts(latest.bankAccounts);
        setCheques(latest.cheques);
        showToast(existingId ? `Cheque #${saved.chequeNumber} updated` : `Cheque #${saved.chequeNumber} recorded`);
        return saved;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not save cheque.', 'error');
        return null;
      }
    },
    [showToast]
  );

  const markChequeCleared = useCallback(
    async (cheque: ChequeRecord) => {
      try {
        const todayISO = getTodayISO();
        const nextCheques = await chequeStore.updateChequesBulk([cheque.id], {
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
    [showToast]
  );

  const markChequeBounced = useCallback(
    async (cheque: ChequeRecord, bounceReason: string, bounceDate: string) => {
      try {
        const nextCheques = await chequeStore.updateChequesBulk([cheque.id], {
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
    [showToast]
  );

  const markChequeCancelled = useCallback(
    async (cheque: ChequeRecord) => {
      try {
        const nextCheques = await chequeStore.updateChequesBulk([cheque.id], {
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
    [showToast]
  );

  const markChequesClearedBulk = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      try {
        const todayISO = getTodayISO();
        const nextCheques = await chequeStore.updateChequesBulk(ids, {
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
    [showToast]
  );

  const deleteCheque = useCallback(
    async (cheque: ChequeRecord) => {
      try {
        await chequeStore.deleteCheque(cheque.id);
        setCheques((prev) => prev.filter((item) => item.id !== cheque.id));
        showToast(`Cheque #${cheque.chequeNumber} deleted`, 'info');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not delete cheque.', 'error');
      }
    },
    [showToast]
  );

  const updateBankBalance = useCallback(
    async (bankAccountId: string, balance: number): Promise<boolean> => {
      try {
        const nextAccounts = await chequeStore.updateBankBalance(bankAccountId, balance);
        setBankAccounts(nextAccounts);
        const name = nextAccounts.find((a) => a.id === bankAccountId)?.name ?? 'Account';
        showToast(`${name} balance updated`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not update balance.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const resetDemoData = useCallback(async () => {
    try {
      const fresh = await chequeStore.resetDemoData();
      setBankAccounts(fresh.bankAccounts);
      setCheques(fresh.cheques);
      showToast('Demo data restored');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reset demo data.', 'error');
    }
  }, [showToast]);

  const exportBackupJson = useCallback(async (): Promise<string | null> => {
    try {
      return await chequeStore.exportBackupJson();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not prepare backup.', 'error');
      return null;
    }
  }, [showToast]);

  const importBackupJson = useCallback(
    async (rawJson: string): Promise<boolean> => {
      try {
        const restored = await chequeStore.importBackupJson(rawJson);
        setBankAccounts(restored.bankAccounts);
        setCheques(restored.cheques);
        showToast(`Backup imported (${restored.cheques.length} cheques)`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to import backup.', 'error');
        return false;
      }
    },
    [showToast]
  );

  return {
    bankAccounts,
    accountsMap,
    cheques,
    knownParties,
    isLoading,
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
    resetDemoData,
    exportBackupJson,
    importBackupJson,
  };
}
