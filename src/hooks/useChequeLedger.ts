import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  createChequeStore,
  type BulkConflictItem,
  type ChequePhotoResult,
} from '../services/chequeStore';
import type {
  ChequeEventRecord,
  ChequeInput,
  ChequeRecord,
  LedgerData,
  LedgerPagination,
  LedgerState,
  LedgerSummary,
  UserAccountProfile,
} from '../types/cheque';
import { getTodayISO } from '../utils/cashflow';

export interface ToastNotice {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  conflictLatest?: ChequeRecord;
}

export interface SaveChequeResult {
  cheque: ChequeRecord | null;
  error?: string;
  conflictLatest?: ChequeRecord;
}

export interface BulkActionResult {
  ok: boolean;
  cancelled?: boolean;
  updatedIds: string[];
  conflictedIds: string[];
  skippedIds: string[];
  failedIds: string[];
  error?: string;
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

function applyChequeUpdates(
  prev: ChequeRecord[],
  updatedRows: ChequeRecord[],
  conflicts: BulkConflictItem[]
): ChequeRecord[] {
  const byId = new Map<string, ChequeRecord>();
  for (const row of updatedRows) {
    byId.set(row.id, row);
  }
  for (const c of conflicts) {
    if (c.latest) {
      byId.set(c.latest.id, c.latest);
    }
  }
  if (byId.size === 0) return prev;

  return prev.map((existing) => {
    const incoming = byId.get(existing.id);
    if (!incoming) return existing;
    return {
      ...incoming,
      photoDataUrl: existing.photoDataUrl,
      hasPhoto: Boolean(incoming.hasPhoto || existing.photoDataUrl),
    };
  });
}

export function useChequeLedger(userId: string | null) {
  const [bankBalance, setBankBalance] = useState<number>(0);
  const [balanceConfirmedAt, setBalanceConfirmedAt] = useState<string | null>(null);
  const [cheques, setCheques] = useState<ChequeRecord[]>([]);
  const [profile, setProfile] = useState<UserAccountProfile | null>(null);
  const [lastBalancePromptDate, setLastBalancePromptDate] = useState<string | null>(null);
  const [serverSummary, setServerSummary] = useState<LedgerSummary | null>(null);
  const [pagination, setPagination] = useState<LedgerPagination | null>(null);
  const [ledgerState, setLedgerState] = useState<LedgerState>(
    userId ? { kind: 'loading' } : { kind: 'idle' }
  );
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const inFlightPhotoLoadsRef = useRef<Map<string, Promise<ChequePhotoResult>>>(new Map());
  const [eventsByChequeId, setEventsByChequeId] = useState<Record<string, ChequeEventRecord[]>>({});
  const chequesRef = useRef<ChequeRecord[]>(cheques);
  // Prevents stale initial or background reads from overwriting newer mutations
  const mutationVersionRef = useRef<number>(0);
  const activeLoadRequestRef = useRef<number>(0);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    chequesRef.current = cheques;
  }, [cheques]);

  const store = useMemo(() => (userId ? createChequeStore(userId) : null), [userId]);

  const showToast = useCallback((message: string, kind: ToastNotice['kind'] = 'success') => {
    setToast({ id: Date.now(), kind, message });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const applyLoadedLedger = useCallback(
    (data: LedgerData, loadRequestId: number, startMutationVersion: number) => {
      if (!userId || !isMountedRef.current) return;
      if (loadRequestId !== activeLoadRequestRef.current) return;
      if (startMutationVersion !== mutationVersionRef.current) {
        // A local mutation succeeded while an older initial load was in flight; ignore stale snapshot.
        return;
      }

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
      setBalanceConfirmedAt(data.balanceConfirmedAt ?? null);
      setCheques(data.cheques);
      setEventsByChequeId({});
      setProfile(data.profile ?? null);
      setLastBalancePromptDate(effectivePromptDate);
      setServerSummary(data.summary ?? null);
      setPagination(data.pagination ?? null);
      setLedgerState({ kind: 'ready' });
    },
    [userId]
  );

  const handleLoadFailure = useCallback(
    (err: unknown, loadRequestId: number) => {
      if (!isMountedRef.current) return;
      if (loadRequestId !== activeLoadRequestRef.current) return;
      const message =
        err instanceof Error ? err.message : 'Unable to reach your cheque ledger right now.';
      setLedgerState({ kind: 'failed', message });
      showToast(message, 'error');
    },
    [showToast]
  );

  useEffect(() => {
    inFlightPhotoLoadsRef.current.clear();

    if (!store || !userId) {
      return;
    }

    let active = true;
    const loadRequestId = ++activeLoadRequestRef.current;
    const startMutationVersion = mutationVersionRef.current;
    const todayISO = getTodayISO();

    store
      .loadLedger({ today: todayISO, selectedDate: todayISO })
      .then((data) => {
        if (active) applyLoadedLedger(data, loadRequestId, startMutationVersion);
      })
      .catch((err) => {
        if (active) handleLoadFailure(err, loadRequestId);
      });

    return () => {
      active = false;
    };
  }, [store, userId, applyLoadedLedger, handleLoadFailure]);

  const isReady = Boolean(userId && ledgerState.kind === 'ready');
  const isLoading = Boolean(userId && ledgerState.kind === 'loading');
  const isFailed = Boolean(userId && ledgerState.kind === 'failed');
  const loadErrorMessage = ledgerState.kind === 'failed' ? ledgerState.message : null;

  const activeBankBalance = isReady ? bankBalance : 0;
  const activeCheques = isReady ? cheques : EMPTY_CHEQUES;
  const activeProfile = isReady ? profile : null;
  const activeSummary = isReady ? serverSummary : null;
  const isComplete = Boolean(
    isReady &&
      (!pagination ||
        (!pagination.hasMore &&
          (!serverSummary || cheques.length >= serverSummary.totalActiveCount)))
  );
  const totalActiveCount = activeSummary?.totalActiveCount ?? activeCheques.length;

  const todayISO = getTodayISO();
  const shouldPromptOpeningBalance = Boolean(
    isReady && lastBalancePromptDate !== todayISO
  );

  const retryLoad = useCallback(
    async (selectedDate?: string) => {
      if (!store || !userId) {
        setLedgerState({ kind: 'idle' });
        return;
      }
      setLedgerState({ kind: 'loading' });
      const loadRequestId = ++activeLoadRequestRef.current;
      const startMutationVersion = mutationVersionRef.current;
      const todayISO = getTodayISO();
      try {
        const data = await store.loadLedger({
          today: todayISO,
          selectedDate: selectedDate || todayISO,
        });
        applyLoadedLedger(data, loadRequestId, startMutationVersion);
      } catch (err) {
        handleLoadFailure(err, loadRequestId);
      }
    },
    [store, userId, applyLoadedLedger, handleLoadFailure]
  );

  const refreshSummaryForDate = useCallback(
    async (selectedDate: string) => {
      if (!store || !userId || isComplete || ledgerState.kind !== 'ready') return;
      try {
        const data = await store.loadLedger({
          today: getTodayISO(),
          selectedDate,
          limit: 1,
        });
        if (!isMountedRef.current) return;
        if (data.summary) {
          setServerSummary(data.summary);
        }
      } catch {
        // Non-blocking refresh; keep existing summary visible
      }
    },
    [store, userId, isComplete, ledgerState.kind]
  );

  const loadMoreCheques = useCallback(async (): Promise<ActionResult> => {
    if (!store || !isReady || !pagination?.hasMore || !pagination.nextCursor) {
      return { ok: true };
    }
    setIsLoadingMore(true);
    try {
      const page = await store.loadChequesPage({
        cursorCreatedAt: pagination.nextCursor.createdAt,
        cursorId: pagination.nextCursor.id,
        snapshotAt: pagination.snapshotAt,
        limit: pagination.pageSize,
      });

      const prev = chequesRef.current;
      const seen = new Set(prev.map((c) => c.id));
      const additions = page.cheques.filter((c) => !seen.has(c.id));
      const nextList = [...prev, ...additions];

      setCheques(nextList);
      setPagination((curr) =>
        curr
          ? {
              ...curr,
              hasMore: page.pagination.hasMore,
              nextCursor: page.pagination.nextCursor,
              loadedCount: nextList.length,
              isComplete:
                !page.pagination.hasMore &&
                (!serverSummary || nextList.length >= serverSummary.totalActiveCount),
            }
          : null
      );
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not load older cheques.';
      showToast(message, 'error');
      return { ok: false, error: message };
    } finally {
      setIsLoadingMore(false);
    }
  }, [store, isReady, pagination, serverSummary, showToast]);

  const loadAllChequesForExport = useCallback(async (): Promise<ChequeRecord[] | null> => {
    if (!store || !isReady) return null;
    if (isComplete) return activeCheques;

    setIsLoadingMore(true);
    try {
      let accumulated = activeCheques.slice();
      const seen = new Set(accumulated.map((c) => c.id));
      let nextCursor = pagination?.nextCursor ?? null;
      let hasMore = Boolean(pagination?.hasMore && nextCursor);
      const snapshotAt = pagination?.snapshotAt;

      while (hasMore && nextCursor) {
        const page = await store.loadChequesPage({
          cursorCreatedAt: nextCursor.createdAt,
          cursorId: nextCursor.id,
          snapshotAt,
          limit: 500,
        });
        for (const row of page.cheques) {
          if (!seen.has(row.id)) {
            seen.add(row.id);
            accumulated.push(row);
          }
        }
        nextCursor = page.pagination.nextCursor;
        hasMore = Boolean(page.pagination.hasMore && nextCursor);
      }

      setCheques(accumulated);
      setPagination((curr) =>
        curr
          ? {
              ...curr,
              hasMore: false,
              nextCursor: null,
              loadedCount: accumulated.length,
              isComplete: true,
            }
          : null
      );
      return accumulated;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not load all cheques for export.',
        'error'
      );
      return null;
    } finally {
      setIsLoadingMore(false);
    }
  }, [store, isReady, isComplete, activeCheques, pagination, showToast]);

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

  const loadChequePhoto = useCallback(
    async (chequeId: string): Promise<ChequePhotoResult> => {
      if (!store || !isReady) return { photoDataUrl: null, photoName: null, events: [] };

      const inflight = inFlightPhotoLoadsRef.current.get(chequeId);
      if (inflight) return inflight;

      const promise = store
        .getChequePhoto(chequeId)
        .then((res) => {
          setEventsByChequeId((prev) => ({
            ...prev,
            [chequeId]: res.events,
          }));
          setCheques((prev) =>
            prev.map((item) =>
              item.id === chequeId
                ? {
                    ...item,
                    hasPhoto: Boolean(res.photoDataUrl),
                    photoDataUrl: res.photoDataUrl ?? undefined,
                    photoName: res.photoName ?? item.photoName,
                  }
                : item
            )
          );
          return res;
        })
        .finally(() => {
          inFlightPhotoLoadsRef.current.delete(chequeId);
        });

      inFlightPhotoLoadsRef.current.set(chequeId, promise);
      return promise;
    },
    [store, isReady]
  );

  const saveCheque = useCallback(
    async (
      input: ChequeInput,
      existingId?: string,
      options?: { operationId?: string; expectedUpdatedAt?: string }
    ): Promise<SaveChequeResult> => {
      if (!store || !isReady) {
        return { cheque: null, error: 'Wait until the ledger finishes loading.' };
      }

      const existingRow = existingId ? cheques.find((c) => c.id === existingId) : undefined;
      const expectedUpdatedAt = options?.expectedUpdatedAt ?? existingRow?.updatedAt;

      try {
        mutationVersionRef.current += 1;
        const result = await store.saveCheque(input, existingId, {
          expectedUpdatedAt,
          operationId: options?.operationId ?? input.operationId,
          today: getTodayISO(),
        });

        const saved = result.cheque;
        let hydrated: ChequeRecord = saved;

        setCheques((prev) => {
          const alreadyExists = prev.some((item) => item.id === saved.id);
          if (existingId || alreadyExists) {
            return prev.map((item) => {
              if (item.id !== saved.id) return item;
              const nextPhotoDataUrl = input.preserveExistingPhoto
                ? item.photoDataUrl
                : input.photoDataUrl;
              hydrated = {
                ...saved,
                photoDataUrl: nextPhotoDataUrl,
                hasPhoto: Boolean(saved.hasPhoto || nextPhotoDataUrl),
              };
              return hydrated;
            });
          }

          hydrated = {
            ...saved,
            photoDataUrl: input.photoDataUrl,
            hasPhoto: Boolean(saved.hasPhoto || input.photoDataUrl),
          };
          return [hydrated, ...prev];
        });

        if (result.summary) {
          setServerSummary(result.summary);
        }

        showToast(
          result.idempotentReplay
            ? `Cheque #${saved.chequeNumber} already saved`
            : existingId
              ? `Cheque #${saved.chequeNumber} updated`
              : `Cheque #${saved.chequeNumber} recorded`
        );
        return { cheque: hydrated };
      } catch (err) {
        if (err instanceof ApiError && err.status === 409 && err.latest) {
          const latest = err.latest;
          setCheques((prev) => applyChequeUpdates(prev, [], [{ id: latest.id, reason: 'conflict', latest }]));
          return { cheque: null, error: err.message, conflictLatest: latest };
        }
        const message = err instanceof Error ? err.message : 'Could not save cheque.';
        return { cheque: null, error: message };
      }
    },
    [store, isReady, cheques, showToast]
  );

  const runBulkTransition = useCallback(
    async (
      targetCheques: ChequeRecord[],
      patch: {
        status: 'cleared' | 'bounced' | 'cancelled';
        clearedDate?: string;
        bounceDate?: string;
        bounceReason?: string;
        reason?: string;
        deductFromBalance?: boolean;
      }
    ): Promise<BulkActionResult> => {
      if (!store || !isReady || targetCheques.length === 0) {
        return {
          ok: false,
          updatedIds: [],
          conflictedIds: [],
          skippedIds: [],
          failedIds: targetCheques.map((c) => c.id),
          error: 'Wait until the ledger finishes loading.',
        };
      }

      const items = targetCheques.map((c) => ({
        id: c.id,
        expectedUpdatedAt: c.updatedAt,
      }));

      try {
        mutationVersionRef.current += 1;
        const result = await store.updateChequesBulk(items, {
          ...patch,
          requirePending: true,
        }, { today: getTodayISO() });

        setCheques((prev) =>
          applyChequeUpdates(prev, result.updatedCheques, result.conflicted)
        );
        if (result.summary) {
          setServerSummary(result.summary);
        }
        if (result.updatedBankBalance !== null) {
          setBankBalance(result.updatedBankBalance);
          if (result.balanceConfirmedAt) {
            setBalanceConfirmedAt(result.balanceConfirmedAt);
          }
        }

        const updatedCount = result.updatedIds.length;
        const conflictedCount = result.conflictedIds.length;
        const skippedCount = result.skippedIds.length;
        const failedIds = [...result.conflictedIds, ...result.skippedIds];

        if (patch.status === 'cleared') {
          if (conflictedCount > 0 || skippedCount > 0) {
            showToast(
              `${updatedCount} ${updatedCount === 1 ? 'cheque' : 'cheques'} marked cleared, ${conflictedCount + skippedCount} skipped due to newer changes.`,
              'info'
            );
          } else {
            showToast(
              `${updatedCount} ${updatedCount === 1 ? 'cheque' : 'cheques'} marked cleared${
                patch.deductFromBalance ? ' & balance updated' : ''
              }`
            );
          }
        } else if (patch.status === 'bounced') {
          showToast(
            updatedCount === 1
              ? `Cheque #${targetCheques[0]?.chequeNumber ?? ''} marked bounced`
              : `${updatedCount} cheques marked bounced`,
            'info'
          );
        } else {
          showToast(
            updatedCount === 1
              ? `Cheque #${targetCheques[0]?.chequeNumber ?? ''} cancelled`
              : `${updatedCount} cheques cancelled`,
            'info'
          );
        }

        return {
          ok: failedIds.length === 0,
          updatedIds: result.updatedIds,
          conflictedIds: result.conflictedIds,
          skippedIds: result.skippedIds,
          failedIds,
        };
      } catch (err) {
        if (err instanceof ApiError && err.status === 409 && err.latest) {
          const latest = err.latest;
          setCheques((prev) =>
            applyChequeUpdates(prev, [], [{ id: latest.id, reason: 'conflict', latest }])
          );
        }
        const message =
          err instanceof Error ? err.message : 'Could not update selected cheques.';
        showToast(message, 'error');
        return {
          ok: false,
          updatedIds: [],
          conflictedIds: targetCheques.map((c) => c.id),
          skippedIds: [],
          failedIds: targetCheques.map((c) => c.id),
          error: message,
        };
      }
    },
    [store, isReady, showToast]
  );

  const markChequeCleared = useCallback(
    async (
      cheque: ChequeRecord,
      options?: { clearedDate?: string; deductFromBalance?: boolean }
    ): Promise<BulkActionResult> => {
      return runBulkTransition([cheque], {
        status: 'cleared',
        clearedDate: options?.clearedDate ?? getTodayISO(),
        deductFromBalance: options?.deductFromBalance,
      });
    },
    [runBulkTransition]
  );

  const markChequeBounced = useCallback(
    async (
      cheque: ChequeRecord,
      bounceReason: string,
      bounceDate: string
    ): Promise<ActionResult> => {
      const res = await runBulkTransition([cheque], {
        status: 'bounced',
        bounceReason: bounceReason.trim(),
        bounceDate,
      });
      return { ok: res.ok, error: res.error };
    },
    [runBulkTransition]
  );

  const markChequeCancelled = useCallback(
    async (cheque: ChequeRecord): Promise<BulkActionResult> => {
      return runBulkTransition([cheque], {
        status: 'cancelled',
      });
    },
    [runBulkTransition]
  );

  const markChequesClearedBulk = useCallback(
    async (
      ids: string[],
      options?: { clearedDate?: string; deductFromBalance?: boolean }
    ): Promise<BulkActionResult> => {
      const selectedCheques = cheques.filter((c) => ids.includes(c.id));
      const itemsToSend =
        selectedCheques.length > 0
          ? selectedCheques
          : ids.map((id) => ({
              id,
              chequeNumber: '',
              payeeName: '',
              amount: 1,
              issueDate: getTodayISO(),
              chequeDate: getTodayISO(),
              status: 'pending' as const,
              notes: '',
              createdAt: '',
              updatedAt: '',
            }));

      return runBulkTransition(itemsToSend, {
        status: 'cleared',
        clearedDate: options?.clearedDate ?? getTodayISO(),
        deductFromBalance: options?.deductFromBalance,
      });
    },
    [cheques, runBulkTransition]
  );

  const archiveCheque = useCallback(
    async (cheque: ChequeRecord, reason = 'Voided by user'): Promise<ActionResult> => {
      if (!store || !isReady) {
        return { ok: false, error: 'Wait until the ledger finishes loading.' };
      }
      try {
        mutationVersionRef.current += 1;
        const result = await store.archiveCheque(cheque.id, {
          expectedUpdatedAt: cheque.updatedAt,
          reason: reason.trim() || 'Voided by user',
          today: getTodayISO(),
        });
        setCheques((prev) => prev.filter((item) => item.id !== cheque.id));
        if (result.summary) {
          setServerSummary(result.summary);
        }
        showToast(`Cheque #${cheque.chequeNumber} archived`, 'info');
        return { ok: true };
      } catch (err) {
        if (err instanceof ApiError && err.status === 409 && err.latest) {
          const latest = err.latest;
          setCheques((prev) =>
            applyChequeUpdates(prev, [], [{ id: latest.id, reason: 'conflict', latest }])
          );
          showToast(err.message, 'error');
          return { ok: false, error: err.message, conflictLatest: latest };
        }
        const message = err instanceof Error ? err.message : 'Could not archive cheque.';
        showToast(message, 'error');
        return { ok: false, error: message };
      }
    },
    [store, isReady, showToast]
  );

  const updateBankBalance = useCallback(
    async (balance: number, promptDate?: string): Promise<ActionResult> => {
      if (!store || !userId || !isReady) {
        return { ok: false, error: 'Wait until the ledger finishes loading.' };
      }
      try {
        mutationVersionRef.current += 1;
        const result = await store.updateBankBalance(balance, promptDate);
        setBankBalance(result.bankBalance);
        setBalanceConfirmedAt(result.balanceConfirmedAt ?? new Date().toISOString());
        if (promptDate) {
          const syncedDate = result.lastBalancePromptDate ?? promptDate;
          writeLocalPromptDate(userId, syncedDate);
          setLastBalancePromptDate(syncedDate);
        }
        showToast(promptDate ? 'Opening balance updated' : 'Bank balance confirmed');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not update balance.',
        };
      }
    },
    [store, userId, isReady, showToast]
  );

  const confirmBankBalance = useCallback(
    async (promptDate?: string): Promise<ActionResult> => {
      if (!store || !userId || !isReady) {
        return { ok: false, error: 'Wait until the ledger finishes loading.' };
      }
      try {
        mutationVersionRef.current += 1;
        const result = await store.confirmBankBalance(promptDate);
        setBankBalance(result.bankBalance);
        setBalanceConfirmedAt(result.balanceConfirmedAt ?? new Date().toISOString());
        if (promptDate) {
          const syncedDate = result.lastBalancePromptDate ?? promptDate;
          writeLocalPromptDate(userId, syncedDate);
          setLastBalancePromptDate(syncedDate);
        }
        showToast('Bank balance confirmed');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not confirm balance.',
        };
      }
    },
    [store, userId, isReady, showToast]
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

  const updateProfile = useCallback(
    async (nextProfile: UserAccountProfile): Promise<ActionResult> => {
      if (!store || !isReady) {
        return { ok: false, error: 'Wait until the ledger finishes loading.' };
      }
      try {
        mutationVersionRef.current += 1;
        const saved = await store.updateProfile(nextProfile);
        setProfile(saved);
        showToast('Account profile updated');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not update profile.',
        };
      }
    },
    [store, isReady, showToast]
  );

  return {
    ledgerState,
    isReady,
    isLoading,
    isFailed,
    loadErrorMessage,
    isComplete,
    isLoadingMore,
    totalActiveCount,
    pagination,
    serverSummary: activeSummary,
    bankBalance: activeBankBalance,
    balanceConfirmedAt: isReady ? balanceConfirmedAt : null,
    cheques: activeCheques,
    eventsByChequeId,
    profile: activeProfile,
    knownParties,
    shouldPromptOpeningBalance,
    toast,
    dismissToast,
    showToast,
    retryLoad,
    refreshSummaryForDate,
    loadMoreCheques,
    loadAllChequesForExport,
    loadChequePhoto,
    saveCheque,
    markChequeCleared,
    markChequeBounced,
    markChequeCancelled,
    markChequesClearedBulk,
    archiveCheque,
    deleteCheque: archiveCheque,
    updateBankBalance,
    confirmBankBalance,
    dismissOpeningBalancePrompt,
    updateProfile,
  };
}
