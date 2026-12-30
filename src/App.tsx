import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { BounceModal } from './components/BounceModal';
import { CashflowOverview } from './components/CashflowOverview';
import { ChequeFormDrawer, type DrawerMode } from './components/ChequeFormDrawer';
import { ChequeRegister } from './components/ChequeRegister';
import { DataBackupModal } from './components/DataBackupModal';
import { LayoutShell } from './components/LayoutShell';
import { PartyLedger } from './components/PartyLedger';
import { PhotoPreviewModal } from './components/PhotoPreviewModal';
import { ReportsView } from './components/ReportsView';
import { ValidityAlerts } from './components/ValidityAlerts';
import { useChequeLedger } from './hooks/useChequeLedger';
import type { AppView, ChequeFilterState, ChequeRecord } from './types/cheque';
import { getTodayISO, isExpiringOrExpiredPending } from './utils/cashflow';

const DEFAULT_FILTERS: ChequeFilterState = {
  search: '',
  status: 'all',
  bankAccountId: 'all',
  dateFrom: '',
  dateTo: '',
  expiringSoonOnly: false,
  overdueOnly: false,
};

interface DrawerState {
  mode: DrawerMode;
  cheque?: ChequeRecord;
  defaultDate?: string;
  defaultPayee?: string;
}

export function App() {
  const {
    bankAccounts,
    accountsMap,
    cheques,
    knownParties,
    isLoading,
    toast,
    dismissToast,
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
  } = useChequeLedger();

  const todayISO = getTodayISO();

  const [activeView, setActiveView] = useState<AppView>('overview');
  const [filters, setFilters] = useState<ChequeFilterState>(DEFAULT_FILTERS);
  const [drawerState, setDrawerState] = useState<DrawerState | null>(null);
  const [bounceTarget, setBounceTarget] = useState<ChequeRecord | null>(null);
  const [photoTarget, setPhotoTarget] = useState<ChequeRecord | null>(null);
  const [dataModalOpen, setDataModalOpen] = useState(false);

  const pendingCount = useMemo(
    () => cheques.filter((c) => c.status === 'pending').length,
    [cheques]
  );

  const validityAlertCount = useMemo(
    () => cheques.filter((c) => isExpiringOrExpiredPending(c, todayISO)).length,
    [cheques, todayISO]
  );

  const bouncedCount = useMemo(
    () => cheques.filter((c) => c.status === 'bounced').length,
    [cheques]
  );

  const handleNavigateWithFilter = (
    view: AppView,
    partialFilter?: Partial<ChequeFilterState>
  ) => {
    if (partialFilter) {
      setFilters({ ...DEFAULT_FILTERS, ...partialFilter });
    }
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
      onChangeView={setActiveView}
      onOpenNewCheque={() => openNewChequeDrawer()}
      onOpenDataModal={() => setDataModalOpen(true)}
      todayISO={todayISO}
      pendingCount={pendingCount}
      validityAlertCount={validityAlertCount}
      bouncedCount={bouncedCount}
    >
      {isLoading ? (
        <div className="rounded-lg border border-[#E5E7EB] bg-white px-6 py-12 text-center text-sm text-[#4B5563]">
          Loading ledger…
        </div>
      ) : (
        <>
          {activeView === 'overview' && (
            <CashflowOverview
              bankAccounts={bankAccounts}
              accountsMap={accountsMap}
              cheques={cheques}
              todayISO={todayISO}
              onUpdateBalance={updateBankBalance}
              onMarkCleared={(chq) => void markChequeCleared(chq)}
              onMarkBounced={(chq) => setBounceTarget(chq)}
              onMarkCancelled={(chq) => void markChequeCancelled(chq)}
              onEditCheque={(chq) => setDrawerState({ mode: 'edit', cheque: chq })}
              onScheduleForDate={(dateISO) => openNewChequeDrawer({ defaultDate: dateISO })}
              onNavigateWithFilter={handleNavigateWithFilter}
            />
          )}

          {activeView === 'register' && (
            <ChequeRegister
              bankAccounts={bankAccounts}
              accountsMap={accountsMap}
              cheques={cheques}
              todayISO={todayISO}
              filters={filters}
              onChangeFilters={setFilters}
              onResetFilters={() => setFilters(DEFAULT_FILTERS)}
              onOpenNew={() => openNewChequeDrawer()}
              onEdit={(chq) => setDrawerState({ mode: 'edit', cheque: chq })}
              onDuplicate={(chq) => setDrawerState({ mode: 'duplicate', cheque: chq })}
              onViewPhoto={(chq) => setPhotoTarget(chq)}
              onMarkCleared={(chq) => void markChequeCleared(chq)}
              onMarkBounced={(chq) => setBounceTarget(chq)}
              onMarkClearedBulk={markChequesClearedBulk}
              onDelete={deleteCheque}
            />
          )}

          {activeView === 'parties' && (
            <PartyLedger
              cheques={cheques}
              accountsMap={accountsMap}
              onNewChequeForParty={(payeeName) => openNewChequeDrawer({ defaultPayee: payeeName })}
              onEditCheque={(chq) => setDrawerState({ mode: 'edit', cheque: chq })}
              onViewPhoto={(chq) => setPhotoTarget(chq)}
            />
          )}

          {activeView === 'validity' && (
            <ValidityAlerts
              cheques={cheques}
              accountsMap={accountsMap}
              todayISO={todayISO}
              onMarkCleared={(chq) => void markChequeCleared(chq)}
              onMarkCancelled={(chq) => void markChequeCancelled(chq)}
              onReissue={(chq) => setDrawerState({ mode: 'reissue', cheque: chq })}
              onEdit={(chq) => setDrawerState({ mode: 'edit', cheque: chq })}
            />
          )}

          {activeView === 'reports' && (
            <ReportsView
              bankAccounts={bankAccounts}
              accountsMap={accountsMap}
              cheques={cheques}
              todayISO={todayISO}
            />
          )}
        </>
      )}

      {/* Fast Entry / Edit / Duplicate / Re-issue Slide-Over */}
      {drawerState && (
        <ChequeFormDrawer
          mode={drawerState.mode}
          initialCheque={drawerState.cheque}
          defaultChequeDate={drawerState.defaultDate}
          defaultPayee={drawerState.defaultPayee}
          todayISO={todayISO}
          bankAccounts={bankAccounts}
          existingCheques={cheques}
          knownParties={knownParties}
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

      {/* Cheque Leaf Photo Preview */}
      {photoTarget && (
        <PhotoPreviewModal
          cheque={photoTarget}
          bankAccount={accountsMap.get(photoTarget.bankAccountId)}
          onClose={() => setPhotoTarget(null)}
        />
      )}

      {/* JSON Backup / Import / Reset Demo Modal */}
      {dataModalOpen && (
        <DataBackupModal
          totalCheques={cheques.length}
          totalAccounts={bankAccounts.length}
          onExportJson={exportBackupJson}
          onImportJson={importBackupJson}
          onResetDemo={resetDemoData}
          onClose={() => setDataModalOpen(false)}
        />
      )}

      {/* Light-mode Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print fixed right-4 bottom-20 z-50 flex max-w-sm items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium lg:bottom-5 ${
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

export default App;
