import { useRef, useState, type ChangeEvent } from 'react';
import { Download, RotateCcw, Upload, X } from 'lucide-react';
import { getTodayISO, triggerDownload } from '../utils/cashflow';

interface DataBackupModalProps {
  totalCheques: number;
  onExportJson: () => Promise<string | null>;
  onImportJson: (rawJson: string) => Promise<boolean>;
  onLoadTestData: () => Promise<void>;
  onClearData: () => Promise<void>;
  onClose: () => void;
}

export function DataBackupModal({
  totalCheques,
  onExportJson,
  onImportJson,
  onLoadTestData,
  onClearData,
  onClose,
}: DataBackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleExport = async () => {
    setError(null);
    setBusy(true);
    const json = await onExportJson();
    setBusy(false);
    if (json) {
      triggerDownload(
        `vyaparcheque-backup-${getTodayISO()}.json`,
        json,
        'application/json;charset=utf-8'
      );
    }
  };

  const handleFileImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setBusy(true);
    try {
      const text = await file.text();
      const ok = await onImportJson(text);
      if (ok) {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read selected backup file.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadTestData = async () => {
    setError(null);
    setBusy(true);
    await onLoadTestData();
    setBusy(false);
    onClose();
  };

  const handleConfirmClear = async () => {
    setError(null);
    setBusy(true);
    await onClearData();
    setBusy(false);
    setConfirmClear(false);
    onClose();
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-[#111827]/30"
        aria-hidden="true"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-modal-title"
        className="relative z-10 max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-xl border border-[#E5E7EB] bg-white pb-[env(safe-area-inset-bottom)] sm:max-w-lg sm:rounded-lg"
      >
        <div className="flex items-start justify-between border-b border-[#E5E7EB] px-4 py-4 sm:px-5">
          <div>
            <h2 id="backup-modal-title" className="text-base font-semibold text-[#111827]">
              Backup, Restore &amp; Clear Data
            </h2>
            <p className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
              Currently storing {totalCheques} {totalCheques === 1 ? 'cheque' : 'cheques'} in localStorage.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="relative rounded-md p-2 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] sm:p-1.5"
          >
            <span
              className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
              aria-hidden="true"
            />
            <X className="size-4.5" />
          </button>
        </div>

        <div className="space-y-3.5 px-4 py-4 sm:space-y-4 sm:px-5">
          {error && (
            <div role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {error}
            </div>
          )}

          {/* Export JSON */}
          <div className="flex flex-col gap-3 rounded-md border border-[#E5E7EB] p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div>
              <h3 className="text-sm font-semibold text-[#111827]">Export JSON Backup</h3>
              <p className="mt-0.5 text-xs text-[#4B5563]">
                Download your entire ledger, bank balance, and attached cheque photos as one portable file.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleExport()}
              className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#264182] px-3 text-sm font-medium text-white hover:bg-[#1E3469] disabled:opacity-50 sm:h-9 sm:w-auto"
            >
              <Download className="size-4" />
              <span>Export JSON</span>
            </button>
          </div>

          {/* Import JSON */}
          <div className="flex flex-col gap-3 rounded-md border border-[#E5E7EB] p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div>
              <h3 className="text-sm font-semibold text-[#111827]">Import JSON Backup</h3>
              <p className="mt-0.5 text-xs text-[#4B5563]">
                Restore a previously exported VyaparCheque JSON file. Replaces current browser data.
              </p>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                aria-label="Choose JSON backup file"
                onChange={(e) => void handleFileImport(e)}
                className="sr-only"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-50 sm:h-9 sm:w-auto"
              >
                <Upload className="size-4 text-[#4B5563]" />
                <span>Choose JSON</span>
              </button>
            </div>
          </div>

          {/* Load 10 Test Cheques */}
          <div className="flex flex-col gap-3 rounded-md border border-[#E5E7EB] p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div>
              <h3 className="text-sm font-semibold text-[#111827]">Load Test Data</h3>
              <p className="mt-0.5 text-xs text-[#4B5563]">
                Reload 10 sample cheques (pending, cleared, overdue, and bounced) for testing.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleLoadTestData()}
              className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-50 sm:h-9 sm:w-auto"
            >
              <RotateCcw className="size-4 text-[#4B5563]" />
              <span>Load 10 Cheques</span>
            </button>
          </div>

          {/* Clear Ledger Data */}
          <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FA] p-3.5 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#111827]">Clear Ledger Data</h3>
                <p className="mt-0.5 text-xs text-[#4B5563]">
                  Remove all recorded cheques and reset the bank balance to ₹0.
                </p>
              </div>
              {!confirmClear ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#4B5563] hover:bg-white hover:text-[#111827] sm:h-9 sm:w-auto"
                >
                  <RotateCcw className="size-4" />
                  <span>Clear All Data</span>
                </button>
              ) : (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmClear(false)}
                    className="h-10 flex-1 rounded-md border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#4B5563] sm:h-8 sm:flex-none sm:px-2.5"
                  >
                    Keep current
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleConfirmClear()}
                    className="h-10 flex-1 rounded-md bg-rose-700 px-3 text-xs font-medium text-white hover:bg-rose-800 sm:h-8 sm:flex-none"
                  >
                    Confirm Clear
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
