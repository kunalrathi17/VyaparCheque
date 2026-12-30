import { useRef, useState, type ChangeEvent } from 'react';
import { Download, RotateCcw, Upload, X } from 'lucide-react';
import { getTodayISO, triggerDownload } from '../utils/cashflow';

interface DataBackupModalProps {
  totalCheques: number;
  totalAccounts: number;
  onExportJson: () => Promise<string | null>;
  onImportJson: (rawJson: string) => Promise<boolean>;
  onResetDemo: () => Promise<void>;
  onClose: () => void;
}

export function DataBackupModal({
  totalCheques,
  totalAccounts,
  onExportJson,
  onImportJson,
  onResetDemo,
  onClose,
}: DataBackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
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

  const handleConfirmReset = async () => {
    setError(null);
    setBusy(true);
    await onResetDemo();
    setBusy(false);
    setConfirmReset(false);
    onClose();
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#111827]/30"
        aria-hidden="true"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-modal-title"
        className="relative z-10 w-full max-w-lg rounded-lg border border-[#E5E7EB] bg-white"
      >
        <div className="flex items-start justify-between border-b border-[#E5E7EB] px-5 py-4">
          <div>
            <h2 id="backup-modal-title" className="text-base font-semibold text-[#111827]">
              Backup, Restore &amp; Demo Data
            </h2>
            <p className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
              Currently storing {totalCheques} cheques across {totalAccounts} bank accounts in localStorage.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1.5 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
          >
            <X className="size-4.5" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          {error && (
            <div role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {error}
            </div>
          )}

          {/* Export JSON */}
          <div className="flex flex-col gap-3 rounded-md border border-[#E5E7EB] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#111827]">Export JSON Backup</h3>
              <p className="mt-0.5 text-xs text-[#4B5563]">
                Download your entire ledger, bank balances, and attached cheque photos as one portable file.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleExport()}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#264182] px-3 text-sm font-medium text-white hover:bg-[#1E3469] disabled:opacity-50"
            >
              <Download className="size-4" />
              <span>Export JSON</span>
            </button>
          </div>

          {/* Import JSON */}
          <div className="flex flex-col gap-3 rounded-md border border-[#E5E7EB] p-4 sm:flex-row sm:items-center sm:justify-between">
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
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-50"
              >
                <Upload className="size-4 text-[#4B5563]" />
                <span>Choose JSON</span>
              </button>
            </div>
          </div>

          {/* Reset Demo Data */}
          <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FA] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#111827]">Reset Demo Data</h3>
                <p className="mt-0.5 text-xs text-[#4B5563]">
                  Restore realistic Indian business sample cheques and default bank balances.
                </p>
              </div>
              {!confirmReset ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#4B5563] hover:bg-white hover:text-[#111827]"
                >
                  <RotateCcw className="size-4" />
                  <span>Reset Demo Data</span>
                </button>
              ) : (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmReset(false)}
                    className="h-8 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#4B5563]"
                  >
                    Keep current
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleConfirmReset()}
                    className="h-8 rounded-md bg-rose-700 px-3 text-xs font-medium text-white hover:bg-rose-800"
                  >
                    Confirm Reset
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
