import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { BounceModal } from './components/BounceModal';
import { CashflowOverview } from './components/CashflowOverview';
import { ChequeDetailModal } from './components/ChequeDetailModal';
import { ChequeFormDrawer, type DrawerMode } from './components/ChequeFormDrawer';
import { ChequeRegister } from './components/ChequeRegister';
import { DataBackupModal } from './components/DataBackupModal';
import { LayoutShell } from './components/LayoutShell';
import { PartyLedger } from './components/PartyLedger';
import { PhotoPreviewModal } from './components/PhotoPreviewModal';
import { ReportsView } from './components/ReportsView';
import { useChequeLedger } from './hooks/useChequeLedger';
import type { AppView, ChequeFilterState, ChequeRecord, ChequeStatus } from './types/cheque';
import { getTodayISO } from './utils/cashflow';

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

export function App() {
  const {
    bankBalance,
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
    loadTestData,
    clearLedgerData,
    exportBackupJson,
    importBackupJson,
  } = useChequeLedger();

  const todayISO = getTodayISO();

  const [activeView, setActiveView] = useState<AppView>('overview');
  const [filters, setFilters] = useState<ChequeFilterState>(DEFAULT_FILTERS);
  const [reportStatus, setReportStatus] = useState<ChequeStatus | 'all'>('all');
  const [drawerState, setDrawerState] = useState<DrawerState | null>(null);
  const [bounceTarget, setBounceTarget] = useState<ChequeRecord | null>(null);
  const [detailTarget, setDetailTarget] = useState<ChequeRecord | null>(null);
  const [photoTarget, setPhotoTarget] = useState<ChequeRecord | null>(null);
  const [dataModalOpen, setDataModalOpen] = useState(false);

  const pendingCount = useMemo(
    () => cheques.filter((c) => c.status === 'pending').length,
    [cheques]
  );

  const clearedCount = useMemo(
    () => cheques.filter((c) => c.status === 'cleared').length,
    [cheques]
  );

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
      onOpenDataModal={() => setDataModalOpen(true)}
      todayISO={todayISO}
      pendingCount={pendingCount}
      clearedCount={clearedCount}
    >
      {isLoading ? (
        <div className="rounded-lg border border-[#E5E7EB] bg-white px-6 py-12 text-center text-sm text-[#4B5563]">
          Loading ledger…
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
          mode={drawerState.mode}
          initialCheque={drawerState.cheque}
          defaultChequeDate={drawerState.defaultDate}
          defaultPayee={drawerState.defaultPayee}
          todayISO={todayISO}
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

      {/* Cheque Full Details Modal */}
      {detailTarget && (
        <ChequeDetailModal
          cheque={detailTarget}
          todayISO={todayISO}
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
          cheque={photoTarget}
          onClose={() => setPhotoTarget(null)}
        />
      )}

      {/* JSON Backup / Import / Clear Data Modal */}
      {dataModalOpen && (
        <DataBackupModal
          totalCheques={cheques.length}
          onExportJson={exportBackupJson}
          onImportJson={importBackupJson}
          onLoadTestData={loadTestData}
          onClearData={clearLedgerData}
          onClose={() => setDataModalOpen(false)}
        />
      )}

      {/* Light-mode Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium sm:inset-x-auto sm:right-4 sm:max-w-sm lg:bottom-5 ${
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
