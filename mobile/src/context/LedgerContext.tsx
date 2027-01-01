import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ApiError,
  archiveChequeApi,
  confirmBankBalanceApi,
  getChequeDetailApi,
  loadChequesPageApi,
  loadLedgerApi,
  markBalancePromptSeenApi,
  saveChequeApi,
  updateBankBalanceApi,
  updateChequesBulkApi,
  updateProfileApi,
  type BulkConflictItem,
  type ChequeDetailResult,
} from '../services/apiClient';
import { loadPromptDate, savePromptDate } from '../services/tokenStorage';
import type {
  ChequeEventRecord,
  ChequeFilterState,
  ChequeInput,
  ChequeRecord,
  ChequeStatus,
  DateBasis,
  LedgerData,
  LedgerPagination,
  LedgerState,
  LedgerSummary,
  UserAccountProfile,
} from '../types/cheque';
import { getTodayISO } from '../utils/cashflow';
import { useAuth } from './AuthContext';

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

export const DEFAULT_MOBILE_FILTERS: ChequeFilterState = {
  search: '',
  status: 'all',
  dateBasis: 'chequeDate',
  dateFrom: '',
  dateTo: '',
  overdueOnly: false,
};

interface ClearTarget {
  cheques: ChequeRecord[];
  onDone?: (result: BulkActionResult) => void;
}

interface DrawerTarget {
  mode: 'create' | 'edit' | 'duplicate';
  cheque?: ChequeRecord;
  defaultDate?: string;
  defaultPayee?: string;
}

interface LedgerContextValue {
  ledgerState: LedgerState;
  isReady: boolean;
  isLoading: boolean;
  isFailed: boolean;
  loadErrorMessage: string | null;
  isComplete: boolean;
  isLoadingMore: boolean;
  totalActiveCount: number;
  serverSummary: LedgerSummary | null;
  bankBalance: number;
  balanceConfirmedAt: string | null;
  cheques: ChequeRecord[];
  eventsByChequeId: Record<string, ChequeEventRecord[]>;
  profile: UserAccountProfile | null;
  knownParties: string[];
  shouldPromptOpeningBalance: boolean;
  toast: ToastNotice | null;
  pendingFilters: ChequeFilterState;
  clearedFilters: ChequeFilterState;
  reportStatus: ChequeStatus | 'all';
  reportDateBasis: DateBasis;
  setPendingFilters: (next: ChequeFilterState) => void;
  setClearedFilters: (next: ChequeFilterState) => void;
  setReportStatus: (next: ChequeStatus | 'all') => void;
  setReportDateBasis: (next: DateBasis) => void;
  dismissToast: () => void;
  showToast: (message: string, kind?: ToastNotice['kind']) => void;
  retryLoad: (selectedDate?: string) => Promise<void>;
  refreshSummaryForDate: (selectedDate: string) => Promise<void>;
  loadMoreCheques: () => Promise<ActionResult>;
  loadAllChequesForExport: () => Promise<ChequeRecord[] | null>;
  loadChequeDetail: (chequeId: string) => Promise<ChequeDetailResult>;
  saveCheque: (
    input: ChequeInput,
    existingId?: string,
    options?: { operationId?: string; expectedUpdatedAt?: string }
  ) => Promise<SaveChequeResult>;
  markChequeCleared: (
    cheque: ChequeRecord,
    options?: { clearedDate?: string; deductFromBalance?: boolean }
  ) => Promise<BulkActionResult>;
  markChequesClearedBulk: (
    items: ChequeRecord[],
    options?: { clearedDate?: string; deductFromBalance?: boolean }
  ) => Promise<BulkActionResult>;
  markChequeBounced: (
    cheque: ChequeRecord,
    bounceReason: string,
    bounceDate: string
  ) => Promise<ActionResult>;
  markChequeCancelled: (cheque: ChequeRecord) => Promise<BulkActionResult>;
  archiveCheque: (cheque: ChequeRecord, reason?: string) => Promise<ActionResult>;
  updateBankBalance: (balance: number, promptDate?: string) => Promise<ActionResult>;
  confirmBankBalance: (promptDate?: string) => Promise<ActionResult>;
  dismissOpeningBalancePrompt: (promptDate: string) => void;
  updateProfile: (profile: UserAccountProfile) => Promise<ActionResult>;
  // Shared modal/sheet coordination across tabs
  drawerTarget: DrawerTarget | null;
  detailTarget: ChequeRecord | null;
  bounceTarget: ChequeRecord | null;
  clearTarget: ClearTarget | null;
  archiveTarget: ChequeRecord | null;
  profileModalOpen: boolean;
  openCreateDrawer: (opts?: { defaultDate?: string; defaultPayee?: string }) => void;
  openEditDrawer: (cheque: ChequeRecord) => void;
  openDuplicateDrawer: (cheque: ChequeRecord) => void;
  closeDrawer: () => void;
  setDetailTarget: (cheque: ChequeRecord | null) => void;
  setBounceTarget: (cheque: ChequeRecord | null) => void;
  requestClearReconcile: (
    cheques: ChequeRecord[],
    onDone?: (result: BulkActionResult) => void
  ) => void;
  closeClearTarget: (cancelled?: boolean) => void;
  setArchiveTarget: (cheque: ChequeRecord | null) => void;
  setProfileModalOpen: (open: boolean) => void;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);
const EMPTY_CHEQUES: ChequeRecord[] = [];

function applyChequeUpdates(
  prev: ChequeRecord[],
  updatedRows: ChequeRecord[],
  conflicts: BulkConflictItem[]
): ChequeRecord[] {
  const byId = new Map<string, ChequeRecord>();
  for (const row of updatedRows) byId.set(row.id, row);
  for (const c of conflicts) {
    if (c.latest) byId.set(c.latest.id, c.latest);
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

export function LedgerProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [bankBalance, setBankBalance] = useState(0);
  const [balanceConfirmedAt, setBalanceConfirmedAt] = useState<string | null>(null);
  const [cheques, setCheques] = useState<ChequeRecord[]>([]);
  const [eventsByChequeId, setEventsByChequeId] = useState<Record<string, ChequeEventRecord[]>>({});
  const [profile, setProfile] = useState<UserAccountProfile | null>(null);
  const [lastBalancePromptDate, setLastBalancePromptDate] = useState<string | null>(null);
  const [serverSummary, setServerSummary] = useState<LedgerSummary | null>(null);
  const [pagination, setPagination] = useState<LedgerPagination | null>(null);
  const [settledUserId, setSettledUserId] = useState<string | null>(null);
  const [failedLoad, setFailedLoad] = useState<{ userId: string; message: string } | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const [pendingFilters, setPendingFilters] = useState<ChequeFilterState>(DEFAULT_MOBILE_FILTERS);
  const [clearedFilters, setClearedFilters] = useState<ChequeFilterState>(DEFAULT_MOBILE_FILTERS);
  const [reportStatus, setReportStatus] = useState<ChequeStatus | 'all'>('all');
  const [reportDateBasis, setReportDateBasis] = useState<DateBasis>('chequeDate');

  const [drawerTarget, setDrawerTarget] = useState<DrawerTarget | null>(null);
  const [detailTarget, setDetailTarget] = useState<ChequeRecord | null>(null);
  const [bounceTarget, setBounceTarget] = useState<ChequeRecord | null>(null);
  const [clearTarget, setClearTarget] = useState<ClearTarget | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ChequeRecord | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const inFlightPhotoLoadsRef = useRef<Map<string, Promise<ChequeDetailResult>>>(new Map());
  const chequesRef = useRef<ChequeRecord[]>(cheques);
  const mutationVersionRef = useRef(0);
  const activeLoadRequestRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    chequesRef.current = cheques;
  }, [cheques]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const showToast = useCallback((message: string, kind: ToastNotice['kind'] = 'success') => {
    setToast({ id: Date.now(), kind, message });
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast((curr) => (curr?.id === toast.id ? null : curr));
    }, 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const applyLoadedLedger = useCallback(
    async (data: LedgerData, loadRequestId: number, startMutationVersion: number) => {
      if (!userId || !isMountedRef.current) return;
      if (loadRequestId !== activeLoadRequestRef.current) return;
      if (startMutationVersion !== mutationVersionRef.current) return;

      const todayISO = getTodayISO();
      const serverPromptDate = data.lastBalancePromptDate ?? null;
      const localPromptDate = await loadPromptDate(userId);
      if (!isMountedRef.current || loadRequestId !== activeLoadRequestRef.current) return;

      const effectivePromptDate =
        serverPromptDate === todayISO || localPromptDate === todayISO
          ? todayISO
          : serverPromptDate;

      if (effectivePromptDate === todayISO && localPromptDate !== todayISO) {
        void savePromptDate(userId, todayISO);
      }

      setBankBalance(data.bankBalance);
      setBalanceConfirmedAt(data.balanceConfirmedAt ?? null);
      setCheques(data.cheques);
      setEventsByChequeId({});
      setProfile(data.profile ?? null);
      setLastBalancePromptDate(effectivePromptDate);
      setServerSummary(data.summary ?? null);
      setPagination(data.pagination ?? null);
      setFailedLoad(null);
      setSettledUserId(userId);
    },
    [userId]
  );

  const handleLoadFailure = useCallback(
    (err: unknown, loadRequestId: number, targetUserId: string) => {
      if (!isMountedRef.current || loadRequestId !== activeLoadRequestRef.current) return;
      const message =
        err instanceof Error ? err.message : 'Unable to reach your cheque ledger right now.';
      setFailedLoad({ userId: targetUserId, message });
      showToast(message, 'error');
    },
    [showToast]
  );

  useEffect(() => {
    inFlightPhotoLoadsRef.current.clear();
    let active = true;

    if (!userId) {
      void Promise.resolve().then(() => {
        if (!active || !isMountedRef.current) return;
        setSettledUserId(null);
        setFailedLoad(null);
        setCheques([]);
        setBankBalance(0);
        setBalanceConfirmedAt(null);
        setProfile(null);
        setServerSummary(null);
        setPagination(null);
      });
      return () => {
        active = false;
      };
    }

    const loadRequestId = ++activeLoadRequestRef.current;
    const startMutationVersion = mutationVersionRef.current;
    const todayISO = getTodayISO();

    loadLedgerApi({ today: todayISO, selectedDate: todayISO })
      .then((data) => {
        if (active) void applyLoadedLedger(data, loadRequestId, startMutationVersion);
      })
      .catch((err) => {
        if (active) handleLoadFailure(err, loadRequestId, userId);
      });

    return () => {
      active = false;
    };
  }, [userId, applyLoadedLedger, handleLoadFailure]);

  const ledgerState: LedgerState = !userId
    ? { kind: 'idle' }
    : settledUserId === userId
      ? { kind: 'ready' }
      : failedLoad?.userId === userId
        ? { kind: 'failed', message: failedLoad.message }
        : { kind: 'loading' };

  const isReady = ledgerState.kind === 'ready';
  const isLoading = ledgerState.kind === 'loading';
  const isFailed = ledgerState.kind === 'failed';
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
  const shouldPromptOpeningBalance = Boolean(isReady && lastBalancePromptDate !== todayISO);

  const retryLoad = useCallback(
    async (selectedDate?: string) => {
      if (!userId) {
        setSettledUserId(null);
        setFailedLoad(null);
        return;
      }
      setSettledUserId(null);
      setFailedLoad(null);
      const loadRequestId = ++activeLoadRequestRef.current;
      const startMutationVersion = mutationVersionRef.current;
      const t = getTodayISO();
      try {
        const data = await loadLedgerApi({ today: t, selectedDate: selectedDate || t });
        await applyLoadedLedger(data, loadRequestId, startMutationVersion);
      } catch (err) {
        handleLoadFailure(err, loadRequestId, userId);
      }
    },
    [userId, applyLoadedLedger, handleLoadFailure]
  );

  const refreshSummaryForDate = useCallback(
    async (selectedDate: string) => {
      if (!userId || isComplete || !isReady) return;
      try {
        const data = await loadLedgerApi({
          today: getTodayISO(),
          selectedDate,
          limit: 1,
        });
        if (!isMountedRef.current) return;
        if (data.summary) setServerSummary(data.summary);
      } catch {
        // Non-blocking refresh
      }
    },
    [userId, isComplete, isReady]
  );

  const loadMoreCheques = useCallback(async (): Promise<ActionResult> => {
    if (!isReady || !pagination?.hasMore || !pagination.nextCursor) {
      return { ok: true };
    }
    setIsLoadingMore(true);
    try {
      const page = await loadChequesPageApi({
        cursorCreatedAt: pagination.nextCursor.createdAt,
        cursorId: pagination.nextCursor.id,
        snapshotAt: pagination.snapshotAt,
        limit: pagination.pageSize,
      });

      const prev = chequesRef.current;
      const seen = new Set(prev.map((c) => c.id));
      const nextList = [...prev, ...page.cheques.filter((c) => !seen.has(c.id))];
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
  }, [isReady, pagination, serverSummary, showToast]);

  const loadAllChequesForExport = useCallback(async (): Promise<ChequeRecord[] | null> => {
    if (!isReady) return null;
    if (isComplete) return activeCheques;

    setIsLoadingMore(true);
    try {
      const accumulated = activeCheques.slice();
      const seen = new Set(accumulated.map((c) => c.id));
      let nextCursor = pagination?.nextCursor ?? null;
      let hasMore = Boolean(pagination?.hasMore && nextCursor);
      const snapshotAt = pagination?.snapshotAt;

      while (hasMore && nextCursor) {
        const page = await loadChequesPageApi({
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
  }, [isReady, isComplete, activeCheques, pagination, showToast]);

  const knownParties = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of activeCheques) {
      const clean = c.payeeName.trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) seen.set(key, clean);
    }
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
  }, [activeCheques]);

  const loadChequeDetail = useCallback(
    async (chequeId: string): Promise<ChequeDetailResult> => {
      if (!isReady) return { photoDataUrl: null, photoName: null, events: [] };
      const inflight = inFlightPhotoLoadsRef.current.get(chequeId);
      if (inflight) return inflight;

      const promise = getChequeDetailApi(chequeId)
        .then((res) => {
          setEventsByChequeId((prev) => ({ ...prev, [chequeId]: res.events }));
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
    [isReady]
  );

  const saveCheque = useCallback(
    async (
      input: ChequeInput,
      existingId?: string,
      options?: { operationId?: string; expectedUpdatedAt?: string }
    ): Promise<SaveChequeResult> => {
      if (!isReady) return { cheque: null, error: 'Wait until the ledger finishes loading.' };
      const existingRow = existingId ? chequesRef.current.find((c) => c.id === existingId) : undefined;
      const expectedUpdatedAt = options?.expectedUpdatedAt ?? existingRow?.updatedAt;

      try {
        mutationVersionRef.current += 1;
        const result = await saveChequeApi(input, existingId, {
          expectedUpdatedAt,
          operationId: options?.operationId ?? input.operationId,
          today: getTodayISO(),
        });
        const saved = result.cheque;
        let hydrated: ChequeRecord = saved;

        setCheques((prev) => {
          const exists = prev.some((c) => c.id === saved.id);
          if (existingId || exists) {
            return prev.map((item) => {
              if (item.id !== saved.id) return item;
              const nextPhoto = input.preserveExistingPhoto ? item.photoDataUrl : input.photoDataUrl;
              hydrated = {
                ...saved,
                photoDataUrl: nextPhoto,
                hasPhoto: Boolean(saved.hasPhoto || nextPhoto),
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

        if (result.summary) setServerSummary(result.summary);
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
        return { cheque: null, error: err instanceof Error ? err.message : 'Could not save cheque.' };
      }
    },
    [isReady, showToast]
  );

  const runBulkTransition = useCallback(
    async (
      targetCheques: ChequeRecord[],
      patch: {
        status: 'cleared' | 'bounced' | 'cancelled';
        clearedDate?: string;
        bounceDate?: string;
        bounceReason?: string;
        deductFromBalance?: boolean;
      }
    ): Promise<BulkActionResult> => {
      if (!isReady || targetCheques.length === 0) {
        return {
          ok: false,
          updatedIds: [],
          conflictedIds: [],
          skippedIds: [],
          failedIds: targetCheques.map((c) => c.id),
          error: 'Wait until the ledger finishes loading.',
        };
      }

      const items = targetCheques.map((c) => ({ id: c.id, expectedUpdatedAt: c.updatedAt }));
      try {
        mutationVersionRef.current += 1;
        const result = await updateChequesBulkApi(
          items,
          { ...patch, requirePending: true },
          { today: getTodayISO() }
        );

        setCheques((prev) => applyChequeUpdates(prev, result.updatedCheques, result.conflicted));
        if (result.summary) setServerSummary(result.summary);
        if (result.updatedBankBalance !== null) {
          setBankBalance(result.updatedBankBalance);
          if (result.balanceConfirmedAt) setBalanceConfirmedAt(result.balanceConfirmedAt);
        }

        const updatedCount = result.updatedIds.length;
        const failedIds = [...result.conflictedIds, ...result.skippedIds];

        if (patch.status === 'cleared') {
          showToast(
            failedIds.length > 0
              ? `${updatedCount} marked cleared; ${failedIds.length} skipped due to newer changes.`
              : `${updatedCount} ${updatedCount === 1 ? 'cheque' : 'cheques'} marked cleared${
                  patch.deductFromBalance ? ' & balance updated' : ''
                }`,
            failedIds.length > 0 ? 'info' : 'success'
          );
        } else if (patch.status === 'bounced') {
          showToast(`Cheque #${targetCheques[0]?.chequeNumber ?? ''} marked bounced`, 'info');
        } else {
          showToast(`Cheque #${targetCheques[0]?.chequeNumber ?? ''} cancelled`, 'info');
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
    [isReady, showToast]
  );

  const markChequeCleared = useCallback(
    (cheque: ChequeRecord, options?: { clearedDate?: string; deductFromBalance?: boolean }) =>
      runBulkTransition([cheque], {
        status: 'cleared',
        clearedDate: options?.clearedDate ?? getTodayISO(),
        deductFromBalance: options?.deductFromBalance,
      }),
    [runBulkTransition]
  );

  const markChequesClearedBulk = useCallback(
    (items: ChequeRecord[], options?: { clearedDate?: string; deductFromBalance?: boolean }) =>
      runBulkTransition(items, {
        status: 'cleared',
        clearedDate: options?.clearedDate ?? getTodayISO(),
        deductFromBalance: options?.deductFromBalance,
      }),
    [runBulkTransition]
  );

  const markChequeBounced = useCallback(
    async (cheque: ChequeRecord, bounceReason: string, bounceDate: string) => {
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
    (cheque: ChequeRecord) => runBulkTransition([cheque], { status: 'cancelled' }),
    [runBulkTransition]
  );

  const archiveCheque = useCallback(
    async (cheque: ChequeRecord, reason = 'Voided by user'): Promise<ActionResult> => {
      if (!isReady) return { ok: false, error: 'Wait until the ledger finishes loading.' };
      try {
        mutationVersionRef.current += 1;
        const result = await archiveChequeApi(cheque.id, {
          expectedUpdatedAt: cheque.updatedAt,
          reason: reason.trim() || 'Voided by user',
          today: getTodayISO(),
        });
        setCheques((prev) => prev.filter((item) => item.id !== cheque.id));
        if (result.summary) setServerSummary(result.summary);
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
    [isReady, showToast]
  );

  const updateBankBalance = useCallback(
    async (balance: number, promptDate?: string): Promise<ActionResult> => {
      if (!userId || !isReady) return { ok: false, error: 'Session is not ready.' };
      try {
        mutationVersionRef.current += 1;
        const result = await updateBankBalanceApi(balance, promptDate);
        setBankBalance(result.bankBalance);
        setBalanceConfirmedAt(result.balanceConfirmedAt ?? new Date().toISOString());
        if (promptDate) {
          const synced = result.lastBalancePromptDate ?? promptDate;
          void savePromptDate(userId, synced);
          setLastBalancePromptDate(synced);
        }
        showToast(promptDate ? 'Opening balance updated' : 'Bank balance updated');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Could not update balance.' };
      }
    },
    [userId, isReady, showToast]
  );

  const confirmBankBalance = useCallback(
    async (promptDate?: string): Promise<ActionResult> => {
      if (!userId || !isReady) return { ok: false, error: 'Session is not ready.' };
      try {
        mutationVersionRef.current += 1;
        const result = await confirmBankBalanceApi(promptDate);
        setBankBalance(result.bankBalance);
        setBalanceConfirmedAt(result.balanceConfirmedAt ?? new Date().toISOString());
        if (promptDate) {
          const synced = result.lastBalancePromptDate ?? promptDate;
          void savePromptDate(userId, synced);
          setLastBalancePromptDate(synced);
        }
        showToast('Bank balance confirmed');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Could not confirm balance.' };
      }
    },
    [userId, isReady, showToast]
  );

  const dismissOpeningBalancePrompt = useCallback(
    (promptDate: string) => {
      if (!userId) return;
      void savePromptDate(userId, promptDate);
      setLastBalancePromptDate(promptDate);
      void markBalancePromptSeenApi(promptDate).catch(() => undefined);
    },
    [userId]
  );

  const updateProfile = useCallback(
    async (nextProfile: UserAccountProfile): Promise<ActionResult> => {
      if (!isReady) return { ok: false, error: 'Session is not ready.' };
      try {
        mutationVersionRef.current += 1;
        const saved = await updateProfileApi(nextProfile);
        setProfile(saved);
        showToast('Account profile updated');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Could not update profile.' };
      }
    },
    [isReady, showToast]
  );

  const requestClearReconcile = useCallback(
    (targetCheques: ChequeRecord[], onDone?: (result: BulkActionResult) => void) => {
      setClearTarget({ cheques: targetCheques, onDone });
    },
    []
  );

  const closeClearTarget = useCallback(
    (cancelled = false) => {
      if (cancelled && clearTarget?.onDone) {
        clearTarget.onDone({
          ok: false,
          cancelled: true,
          updatedIds: [],
          conflictedIds: [],
          skippedIds: [],
          failedIds: clearTarget.cheques.map((c) => c.id),
        });
      }
      setClearTarget(null);
    },
    [clearTarget]
  );

  return (
    <LedgerContext.Provider
      value={{
        ledgerState,
        isReady,
        isLoading,
        isFailed,
        loadErrorMessage,
        isComplete,
        isLoadingMore,
        totalActiveCount,
        serverSummary: activeSummary,
        bankBalance: activeBankBalance,
        balanceConfirmedAt: isReady ? balanceConfirmedAt : null,
        cheques: activeCheques,
        eventsByChequeId,
        profile: activeProfile,
        knownParties,
        shouldPromptOpeningBalance,
        toast,
        pendingFilters,
        clearedFilters,
        reportStatus,
        reportDateBasis,
        setPendingFilters,
        setClearedFilters,
        setReportStatus,
        setReportDateBasis,
        dismissToast,
        showToast,
        retryLoad,
        refreshSummaryForDate,
        loadMoreCheques,
        loadAllChequesForExport,
        loadChequeDetail,
        saveCheque,
        markChequeCleared,
        markChequesClearedBulk,
        markChequeBounced,
        markChequeCancelled,
        archiveCheque,
        updateBankBalance,
        confirmBankBalance,
        dismissOpeningBalancePrompt,
        updateProfile,
        drawerTarget,
        detailTarget,
        bounceTarget,
        clearTarget,
        archiveTarget,
        profileModalOpen,
        openCreateDrawer: (opts) => setDrawerTarget({ mode: 'create', ...opts }),
        openEditDrawer: (cheque) => setDrawerTarget({ mode: 'edit', cheque }),
        openDuplicateDrawer: (cheque) => setDrawerTarget({ mode: 'duplicate', cheque }),
        closeDrawer: () => setDrawerTarget(null),
        setDetailTarget,
        setBounceTarget,
        requestClearReconcile,
        closeClearTarget,
        setArchiveTarget,
        setProfileModalOpen,
      }}
    >
      {children}
    </LedgerContext.Provider>
  );
}

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) {
    throw new Error('useLedger must be used inside LedgerProvider.');
  }
  return ctx;
}
