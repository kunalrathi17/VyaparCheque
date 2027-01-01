import { useMemo, useState } from 'react';
import { FileSpreadsheet, X } from 'lucide-react';
import { AccountProfileModal } from './components/AccountProfileModal';
import { AuthPage } from './components/AuthPage';
import { BounceModal } from './components/BounceModal';
import { CashflowOverview } from './components/CashflowOverview';
import { ChequeDetailModal } from './components/ChequeDetailModal';
import { ChequeFormDrawer, type DrawerMode } from './components/ChequeFormDrawer';
import { ChequeRegister } from './components/ChequeRegister';
import { LayoutShell } from './components/LayoutShell';
import { OpeningBalanceModal } from './components/OpeningBalanceModal';
import { PartyLedger } from './components/PartyLedger';
import { PhotoPreviewModal } from './components/PhotoPreviewModal';
import { ReportsView } from './components/ReportsView';
import { useAuth } from './hooks/useAuth';
import { useChequeLedger } from './hooks/useChequeLedger';
import type {
  AppView,
  AuthUser,
  ChequeFilterState,
  ChequeRecord,
  ChequeStatus,
} from './types/cheque';
import { computeBankCoverage, getTodayISO } from './utils/cashflow';

const DEFAULT_FILTERS: ChequeFilterState = {
  search: '',
  status: 'all',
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

interface AuthenticatedLedgerProps {
  user: AuthUser;
  onSignOut: () => Promise<void>;
}

function AuthenticatedLedger({ user, onSignOut }: AuthenticatedLedgerProps) {
  const {
    bankBalance,
    cheques,
    profile,
    knownParties,
    isLoading,
    shouldPromptOpeningBalance,
    toast,
    dismissToast,
    loadChequePhoto,
    saveCheque,
    markChequeCleared,
    markChequeBounced,
    markChequeCancelled,
    markChequesClearedBulk,
    deleteCheque,
    updateBankBalance,
    dismissOpeningBalancePrompt,
    updateProfile,
  } = useChequeLedger(user.id);

  const todayISO = getTodayISO();

  const todayCoverage = useMemo(
    () => computeBankCoverage(bankBalance, cheques, todayISO, todayISO),
    [bankBalance, cheques, todayISO]
  );

  const [activeView, setActiveView] = useState<AppView>('overview');
  const [filters, setFilters] = useState<ChequeFilterState>(DEFAULT_FILTERS);
  const [reportStatus, setReportStatus] = useState<ChequeStatus | 'all'>('all');
  const [drawerState, setDrawerState] = useState<DrawerState | null>(null);
  const [bounceTarget, setBounceTarget] = useState<ChequeRecord | null>(null);
  const [detailTarget, setDetailTarget] = useState<ChequeRecord | null>(null);
  const [photoTarget, setPhotoTarget] = useState<ChequeRecord | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const pendingCount = useMemo(
    () => cheques.filter((c) => c.status === 'pending').length,
    [cheques]
  );

  const clearedCount = useMemo(
    () => cheques.filter((c) => c.status === 'cleared').length,
    [cheques]
  );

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
    setActiveView(view);
  };

  const handleNavigateWithFilter = (
    view: AppView,
    partialFilter?: Partial<ChequeFilterState>
  ) => {
    if (view === 'reports') {
      setReportStatus(partialFilter?.status ?? 'all');
      setActiveView('reports');
      return;
    }
    setFilters({ ...DEFAULT_FILTERS, ...partialFilter });
    setActiveView(view);
  };

  const openNewChequeDrawer = (opts?: { defaultDate?: string; defaultPayee?: string }) => {
    setDrawerState({
      mode: 'create',
      defaultDate: opts?.defaultDate,
      defaultPayee: opts?.defaultPayee,
    });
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
    >
      {isLoading ? (
        <div className="rounded-lg border border-[#CFD8E3] bg-white px-6 py-12 text-center text-sm text-[#4B5563] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          Loading ledger for {accountName}…
        </div>
      ) : (
        <>
          {activeView === 'overview' && (
            <CashflowOverview
              bankBalance={bankBalance}
              cheques={cheques}
              todayISO={todayISO}
              onUpdateBalance={updateBankBalance}
              onMarkCleared={(chq) => void markChequeCleared(chq)}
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
              todayISO={todayISO}
              filters={filters}
              onChangeFilters={setFilters}
              onResetFilters={() => setFilters(DEFAULT_FILTERS)}
              onOpenNew={() => openNewChequeDrawer()}
              onEdit={(chq) => setDrawerState({ mode: 'edit', cheque: chq })}
              onDuplicate={(chq) => setDrawerState({ mode: 'duplicate', cheque: chq })}
              onViewPhoto={(chq) => setPhotoTarget(chq)}
              onViewDetails={(chq) => setDetailTarget(chq)}
              onMarkCleared={(chq) => void markChequeCleared(chq)}
              onMarkBounced={(chq) => setBounceTarget(chq)}
              onMarkClearedBulk={markChequesClearedBulk}
              onDelete={deleteCheque}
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
              todayISO={todayISO}
              status={reportStatus}
              onChangeStatus={setReportStatus}
              onViewDetails={(chq) => setDetailTarget(chq)}
            />
          )}
        </>
      )}

      {/* Fast Entry / Edit / Duplicate / Re-issue Slide-Over */}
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

      {/* Cheque Full Details Modal */}
      {detailTarget && (
        <ChequeDetailModal
          key={detailTarget.id}
          cheque={detailTarget}
          todayISO={todayISO}
          onLoadPhoto={loadChequePhoto}
          onMarkCleared={(chq) => void markChequeCleared(chq)}
          onMarkBounced={(chq) => setBounceTarget(chq)}
          onMarkCancelled={(chq) => void markChequeCancelled(chq)}
          onEdit={(chq) => setDrawerState({ mode: 'edit', cheque: chq })}
          onDuplicate={(chq) => setDrawerState({ mode: 'duplicate', cheque: chq })}
          onDelete={deleteCheque}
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
          todayISO={todayISO}
          dueTodayAmount={todayCoverage.scheduledForDayAmount}
          dueTodayCount={todayCoverage.scheduledForDayCount}
          overdueAmount={todayCoverage.overdueAmount}
          overdueCount={todayCoverage.overdueCount}
          onSave={(nextBalance) => updateBankBalance(nextBalance, todayISO)}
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
                ? 'border-[#E5E7EB] bg-white text-[#111827]'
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

export function App() {
  const {
    user,
    authLoading,
    passwordRecoveryMode,
    authUrlError,
    clearAuthUrlError,
    signInWithEmail,
    signUpWithEmail,
    resendConfirmationEmail,
    signInWithGoogle,
    sendPasswordReset,
    updatePassword,
    cancelPasswordRecovery,
    signOut,
  } = useAuth();

  if (authLoading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#EDF1F7] px-4 text-[#4B5563]">
        <div className="flex size-10 items-center justify-center rounded-lg bg-[#264182] text-white">
          <FileSpreadsheet className="size-5" />
        </div>
        <p className="mt-3 text-sm font-medium text-[#111827]">Checking session…</p>
      </div>
    );
  }

  if (passwordRecoveryMode) {
    return (
      <AuthPage
        key="recovery"
        initialMode="recovery"
        initialError={authUrlError}
        onClearInitialError={clearAuthUrlError}
        onSignIn={signInWithEmail}
        onSignUp={signUpWithEmail}
        onResendConfirmation={resendConfirmationEmail}
        onSignInWithGoogle={signInWithGoogle}
        onSendPasswordReset={sendPasswordReset}
        onUpdatePassword={updatePassword}
        onCancelRecovery={cancelPasswordRecovery}
      />
    );
  }

  if (!user) {
    return (
      <AuthPage
        key="guest"
        initialMode="login"
        initialError={authUrlError}
        onClearInitialError={clearAuthUrlError}
        onSignIn={signInWithEmail}
        onSignUp={signUpWithEmail}
        onResendConfirmation={resendConfirmationEmail}
        onSignInWithGoogle={signInWithGoogle}
        onSendPasswordReset={sendPasswordReset}
        onUpdatePassword={updatePassword}
      />
    );
  }

  return <AuthenticatedLedger key={user.id} user={user} onSignOut={signOut} />;
}

export default App;
