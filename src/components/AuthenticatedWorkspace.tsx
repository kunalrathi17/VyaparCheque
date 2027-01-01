import { useMemo, useState } from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import { useChequeLedger, type BulkActionResult } from '../hooks/useChequeLedger';
import type {
  AppView,
  AuthUser,
  ChequeFilterState,
  ChequeRecord,
  ChequeStatus,
  DateBasis,
} from '../types/cheque';
import { computeBankCoverage, getTodayISO } from '../utils/cashflow';
import { AccountProfileModal } from './AccountProfileModal';
import { BounceModal } from './BounceModal';
import { CashflowOverview } from './CashflowOverview';
import { ChequeDetailModal } from './ChequeDetailModal';
import { ChequeFormDrawer, type DrawerMode } from './ChequeFormDrawer';
import { ChequeRegister } from './ChequeRegister';
import { ClearReconcileModal } from './ClearReconcileModal';
import { ConfirmArchiveModal } from './ConfirmArchiveModal';
import { LayoutShell } from './LayoutShell';
import { OpeningBalanceModal } from './OpeningBalanceModal';
import { PartyLedger } from './PartyLedger';
import { PhotoPreviewModal } from './PhotoPreviewModal';
import { ReportsView } from './ReportsView';

const DEFAULT_FILTERS: ChequeFilterState = {
  search: '',
  status: 'all',
  dateBasis: 'chequeDate',
  dateFrom: '',
  dateTo: '',
  overdueOnly: false,
};

interface DrawerState {
  mode: DrawerMode;
  cheque?: ChequeRecord;
  defaultDate?: string;
  defaultPayee?: string;
}

interface ClearTargetState {
  cheques: ChequeRecord[];
  onDone?: (result: BulkActionResult) => void;
}

export interface AuthenticatedWorkspaceProps {
  user: AuthUser;
  onSignOut: () => Promise<void>;
}

export function AuthenticatedWorkspace({ user, onSignOut }: AuthenticatedWorkspaceProps) {
  const {
    bankBalance,
    balanceConfirmedAt,
    cheques,
    eventsByChequeId,
    profile,
    knownParties,
    isLoading,
    isFailed,
    isReady,
    loadErrorMessage,
    isComplete,
    isLoadingMore,
    totalActiveCount,
    serverSummary,
    shouldPromptOpeningBalance,
    toast,
    dismissToast,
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
    updateBankBalance,
    confirmBankBalance,
    dismissOpeningBalancePrompt,
    updateProfile,
  } = useChequeLedger(user.id);

  const todayISO = getTodayISO();

  const todayCoverage = useMemo(
    () => computeBankCoverage(bankBalance, cheques, todayISO, todayISO, serverSummary),
    [bankBalance, cheques, todayISO, serverSummary]
  );

  const [activeView, setActiveView] = useState<AppView>('overview');
  const [filters, setFilters] = useState<ChequeFilterState>(DEFAULT_FILTERS);
  const [reportStatus, setReportStatus] = useState<ChequeStatus | 'all'>('all');
  const [reportDateBasis, setReportDateBasis] = useState<DateBasis>('chequeDate');

  const [drawerState, setDrawerState] = useState<DrawerState | null>(null);
  const [bounceTarget, setBounceTarget] = useState<ChequeRecord | null>(null);
  const [clearTarget, setClearTarget] = useState<ClearTargetState | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ChequeRecord | null>(null);
  const [detailTarget, setDetailTarget] = useState<ChequeRecord | null>(null);
  const [photoTarget, setPhotoTarget] = useState<ChequeRecord | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const pendingCount = useMemo(() => {
    if (!isReady) return 0;
    if (serverSummary && !isComplete) return serverSummary.pendingCount;
    return cheques.filter((c) => c.status === 'pending').length;
  }, [isReady, serverSummary, isComplete, cheques]);

  const clearedCount = useMemo(() => {
    if (!isReady) return 0;
    return cheques.filter((c) => c.status === 'cleared').length;
  }, [isReady, cheques]);

  const accountName = useMemo(() => {
    const candidates = [
      profile?.businessName,
      profile?.fullName,
      user.businessName,
      user.fullName,
      user.email.split('@')[0],
    ];
    for (const candidate of candidates) {
      if (candidate && candidate.trim().length > 0) {
        return candidate.trim();
      }
    }
    return 'Account';
  }, [profile?.businessName, profile?.fullName, user.businessName, user.email, user.fullName]);

  const handleSelectView = (view: AppView) => {
    setFilters(DEFAULT_FILTERS);
    setReportStatus('all');
    setReportDateBasis('chequeDate');
    setActiveView(view);
  };

  const handleNavigateWithFilter = (
    view: AppView,
    partialFilter?: Partial<ChequeFilterState>
  ) => {
    if (view === 'reports') {
      setReportStatus(partialFilter?.status ?? 'all');
      setReportDateBasis(partialFilter?.dateBasis ?? 'chequeDate');
      setActiveView('reports');
      return;
    }
    setFilters({ ...DEFAULT_FILTERS, ...partialFilter });
    setActiveView(view);
  };

  const openNewChequeDrawer = (opts?: { defaultDate?: string; defaultPayee?: string }) => {
    if (!isReady) return;
    setDrawerState({
      mode: 'create',
      defaultDate: opts?.defaultDate,
      defaultPayee: opts?.defaultPayee,
    });
  };

  const handleConfirmClearReconcile = async (options: {
    clearedDate: string;
    deductFromBalance: boolean;
  }) => {
    if (!clearTarget) return { ok: false, error: 'No cheque selected.' };
    if (clearTarget.cheques.length === 1) {
      const res = await markChequeCleared(clearTarget.cheques[0], options);
      clearTarget.onDone?.(res);
      return { ok: res.ok, error: res.error };
    }
    const res = await markChequesClearedBulk(
      clearTarget.cheques.map((c) => c.id),
      options
    );
    clearTarget.onDone?.(res);
    return { ok: res.ok, error: res.error };
  };

  return (
    <LayoutShell
      activeView={activeView}
      onChangeView={handleSelectView}
      onOpenNewCheque={() => openNewChequeDrawer()}
      onOpenProfileModal={() => setProfileModalOpen(true)}
      onSignOut={onSignOut}
      accountName={accountName}
      accountEmail={user.email}
      todayISO={todayISO}
      pendingCount={pendingCount}
      clearedCount={clearedCount}
      ledgerReady={isReady}
    >
      {isLoading ? (
        <div className="rounded-lg border border-[#CFD8E3] bg-white px-6 py-12 text-center text-sm text-[#4B5563] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          Loading ledger for {accountName}…
        </div>
      ) : isFailed ? (
        <div
          role="alert"
          className="mx-auto max-w-lg rounded-lg border border-rose-200 bg-white p-6 text-center shadow-[0_1px_3px_rgba(15,23,42,0.06)]"
        >
          <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200">
            <AlertTriangle className="size-5" />
          </div>
          <h1 className="mt-3 text-base font-semibold text-[#111827]">
            Couldn&apos;t load this ledger
          </h1>
          <p className="mt-1.5 text-sm text-[#4B5563]">
            {loadErrorMessage || 'The server did not return your ledger data. Your cheques and balances are hidden until a valid response arrives.'}
          </p>
          <button
            type="button"
            onClick={() => void retryLoad()}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-md bg-[#264182] px-4 text-sm font-medium text-white hover:bg-[#1E3469]"
          >
            <RefreshCw className="size-4" />
            <span>Retry loading</span>
          </button>
        </div>
      ) : (
        <>
          {activeView === 'overview' && (
            <CashflowOverview
              bankBalance={bankBalance}
              balanceConfirmedAt={balanceConfirmedAt}
              cheques={cheques}
              serverSummary={serverSummary}
              isComplete={isComplete}
              isLoadingMore={isLoadingMore}
              totalActiveCount={totalActiveCount}
              todayISO={todayISO}
              onRefreshSummaryForDate={refreshSummaryForDate}
              onLoadMore={loadMoreCheques}
              onUpdateBalance={(next) => updateBankBalance(next)}
              onConfirmBalance={() => confirmBankBalance()}
              onMarkCleared={(chq) => setClearTarget({ cheques: [chq] })}
              onMarkBounced={(chq) => setBounceTarget(chq)}
              onMarkCancelled={(chq) => void markChequeCancelled(chq)}
              onEditCheque={(chq) => setDrawerState({ mode: 'edit', cheque: chq })}
              onViewDetails={(chq) => setDetailTarget(chq)}
              onScheduleForDate={(dateISO) => openNewChequeDrawer({ defaultDate: dateISO })}
              onNavigateWithFilter={handleNavigateWithFilter}
            />
          )}

          {(activeView === 'pending' || activeView === 'cleared') && (
            <ChequeRegister
              key={activeView}
              viewMode={activeView}
              cheques={cheques}
              isComplete={isComplete}
              isLoadingMore={isLoadingMore}
              totalActiveCount={totalActiveCount}
              todayISO={todayISO}
              filters={filters}
              onChangeFilters={setFilters}
              onResetFilters={() => setFilters(DEFAULT_FILTERS)}
              onOpenNew={() => openNewChequeDrawer()}
              onEdit={(chq) => setDrawerState({ mode: 'edit', cheque: chq })}
              onDuplicate={(chq) => setDrawerState({ mode: 'duplicate', cheque: chq })}
              onViewPhoto={(chq) => setPhotoTarget(chq)}
              onViewDetails={(chq) => setDetailTarget(chq)}
              onMarkCleared={(chq) => setClearTarget({ cheques: [chq] })}
              onMarkBounced={(chq) => setBounceTarget(chq)}
              onRequestBulkClear={(targetCheques, onDone) =>
                setClearTarget({ cheques: targetCheques, onDone })
              }
              onArchive={(chq) => setArchiveTarget(chq)}
              onLoadMore={loadMoreCheques}
              onLoadAllForExport={loadAllChequesForExport}
            />
          )}

          {activeView === 'parties' && (
            <PartyLedger
              cheques={cheques}
              onNewChequeForParty={(payeeName) => openNewChequeDrawer({ defaultPayee: payeeName })}
              onEditCheque={(chq) => setDrawerState({ mode: 'edit', cheque: chq })}
              onViewPhoto={(chq) => setPhotoTarget(chq)}
              onViewDetails={(chq) => setDetailTarget(chq)}
            />
          )}

          {activeView === 'reports' && (
            <ReportsView
              cheques={cheques}
              isComplete={isComplete}
              isLoadingMore={isLoadingMore}
              totalActiveCount={totalActiveCount}
              todayISO={todayISO}
              status={reportStatus}
              dateBasis={reportDateBasis}
              onChangeStatus={setReportStatus}
              onChangeDateBasis={setReportDateBasis}
              onLoadAllForExport={loadAllChequesForExport}
              onViewDetails={(chq) => setDetailTarget(chq)}
            />
          )}
        </>
      )}

      {/* Fast Entry / Edit / Duplicate Slide-Over */}
      {drawerState && (
        <ChequeFormDrawer
          key={`${drawerState.mode}-${drawerState.cheque?.id ?? 'new'}-${drawerState.defaultDate ?? ''}-${drawerState.defaultPayee ?? ''}`}
          mode={drawerState.mode}
          initialCheque={drawerState.cheque}
          defaultChequeDate={drawerState.defaultDate}
          defaultPayee={drawerState.defaultPayee}
          todayISO={todayISO}
          existingCheques={cheques}
          knownParties={knownParties}
          onLoadPhoto={loadChequePhoto}
          onSave={saveCheque}
          onClose={() => setDrawerState(null)}
        />
      )}

      {/* Bounce Reason Modal */}
      {bounceTarget && (
        <BounceModal
          cheque={bounceTarget}
          todayISO={todayISO}
          onConfirm={markChequeBounced}
          onClose={() => setBounceTarget(null)}
        />
      )}

      {/* Clear Reconciliation Choice Modal */}
      {clearTarget && (
        <ClearReconcileModal
          cheques={clearTarget.cheques}
          bankBalance={bankBalance}
          todayISO={todayISO}
          onConfirm={handleConfirmClearReconcile}
          onCancel={() => {
            if (clearTarget.onDone) {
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
          }}
          onClose={() => setClearTarget(null)}
        />
      )}

      {/* Archive / Void Confirmation Modal */}
      {archiveTarget && (
        <ConfirmArchiveModal
          cheque={archiveTarget}
          onConfirm={archiveCheque}
          onClose={() => setArchiveTarget(null)}
        />
      )}

      {/* Cheque Full Details Modal */}
      {detailTarget && (
        <ChequeDetailModal
          key={detailTarget.id}
          cheque={detailTarget}
          events={eventsByChequeId[detailTarget.id] ?? []}
          todayISO={todayISO}
          onLoadDetail={loadChequePhoto}
          onMarkCleared={(chq) => setClearTarget({ cheques: [chq] })}
          onMarkBounced={(chq) => setBounceTarget(chq)}
          onMarkCancelled={(chq) => void markChequeCancelled(chq)}
          onEdit={(chq) => setDrawerState({ mode: 'edit', cheque: chq })}
          onDuplicate={(chq) => setDrawerState({ mode: 'duplicate', cheque: chq })}
          onRequestArchive={(chq) => setArchiveTarget(chq)}
          onClose={() => setDetailTarget(null)}
        />
      )}

      {/* Cheque Leaf Photo Preview */}
      {photoTarget && (
        <PhotoPreviewModal
          key={photoTarget.id}
          cheque={photoTarget}
          onLoadPhoto={loadChequePhoto}
          onClose={() => setPhotoTarget(null)}
        />
      )}

      {/* Account & Business Profile Editor */}
      {profileModalOpen && (
        <AccountProfileModal
          profile={{
            fullName: profile?.fullName ?? user.fullName,
            businessName: profile?.businessName ?? user.businessName,
          }}
          email={user.email}
          onSave={updateProfile}
          onClose={() => setProfileModalOpen(false)}
        />
      )}

      {/* Daily Opening Balance Prompt (once per day on open) */}
      {shouldPromptOpeningBalance && (
        <OpeningBalanceModal
          currentBalance={bankBalance}
          balanceConfirmedAt={balanceConfirmedAt}
          todayISO={todayISO}
          dueTodayAmount={todayCoverage.scheduledForDayAmount}
          dueTodayCount={todayCoverage.scheduledForDayCount}
          overdueAmount={todayCoverage.overdueAmount}
          overdueCount={todayCoverage.overdueCount}
          onSave={(nextBalance) => updateBankBalance(nextBalance, todayISO)}
          onConfirmUnchanged={() => confirmBankBalance(todayISO)}
          onDismiss={() => dismissOpeningBalancePrompt(todayISO)}
        />
      )}

      {/* Light-mode Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium shadow-sm sm:inset-x-auto sm:right-4 sm:max-w-sm lg:bottom-5 ${
            toast.kind === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-900'
              : toast.kind === 'info'
                ? 'border-[#CFD8E3] bg-white text-[#111827]'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="rounded p-0.5 text-current opacity-70 hover:opacity-100"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </LayoutShell>
  );
}

export default AuthenticatedWorkspace;
