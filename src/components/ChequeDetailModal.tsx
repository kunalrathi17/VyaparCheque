import { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Copy,
  Download,
  Pencil,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { ChequePhotoResult } from '../services/chequeStore';
import type { ChequeRecord } from '../types/cheque';
import { formatDateIN, formatINR, getTimingStatus } from '../utils/cashflow';
import { StatusPill, TimingPill } from './StatusPill';

interface ChequeDetailModalProps {
  cheque: ChequeRecord;
  todayISO: string;
  onLoadPhoto: (chequeId: string) => Promise<ChequePhotoResult>;
  onMarkCleared: (cheque: ChequeRecord) => void;
  onMarkBounced: (cheque: ChequeRecord) => void;
  onMarkCancelled: (cheque: ChequeRecord) => void;
  onEdit: (cheque: ChequeRecord) => void;
  onDuplicate: (cheque: ChequeRecord) => void;
  onDelete: (cheque: ChequeRecord) => Promise<void>;
  onClose: () => void;
}

export function ChequeDetailModal({
  cheque,
  todayISO,
  onLoadPhoto,
  onMarkCleared,
  onMarkBounced,
  onMarkCancelled,
  onEdit,
  onDuplicate,
  onDelete,
  onClose,
}: ChequeDetailModalProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [loadedPhotoUrl, setLoadedPhotoUrl] = useState<string | null>(null);
  const [photoLoading, setPhotoLoading] = useState(
    Boolean(cheque.hasPhoto && !cheque.photoDataUrl)
  );
  const [photoError, setPhotoError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (cheque.photoDataUrl || !cheque.hasPhoto) return;

    let active = true;
    onLoadPhoto(cheque.id)
      .then((res) => {
        if (!active) return;
        setLoadedPhotoUrl(res.photoDataUrl);
      })
      .catch((err) => {
        if (!active) return;
        setPhotoError(err instanceof Error ? err.message : 'Could not load cheque photo.');
      })
      .finally(() => {
        if (active) setPhotoLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cheque.hasPhoto, cheque.id, cheque.photoDataUrl, onLoadPhoto]);

  const photoUrl = cheque.photoDataUrl ?? loadedPhotoUrl;
  const isPhotoLoading = photoLoading && !photoUrl && !photoError;

  const timing = getTimingStatus(cheque, todayISO);

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-[#111827]/35"
        aria-hidden="true"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cheque-detail-title"
        className="relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-xl border border-[#E5E7EB] bg-white sm:max-w-lg sm:rounded-lg"
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="cheque-detail-title"
                className="text-base font-semibold text-[#111827] tabular-nums"
              >
                Cheque #{cheque.chequeNumber}
              </h2>
              <StatusPill status={cheque.status} />
              {cheque.status === 'pending' && (
                <TimingPill category={timing.category} label={timing.label} />
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close cheque details"
            className="relative shrink-0 rounded-md p-2 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] sm:p-1.5"
          >
            <span
              className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
              aria-hidden="true"
            />
            <X className="size-5" />
          </button>
        </div>

        {/* Scrollable Details Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          {/* Primary Summary Card */}
          <div className="flex flex-col gap-2 rounded-md bg-[#F8F9FA] p-3.5 ring-1 ring-inset ring-[#E5E7EB] sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#4B5563]">Payee / Vendor</div>
              <div className="mt-0.5 break-words text-base font-semibold text-[#111827]">
                {cheque.payeeName}
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-xs font-medium text-[#4B5563]">Amount</div>
              <div className="mt-0.5 text-xl font-semibold text-[#111827] tabular-nums">
                {formatINR(cheque.amount)}
              </div>
            </div>
          </div>

          {/* Dates Grid */}
          <dl className="grid grid-cols-2 gap-3 rounded-md border border-[#E5E7EB] p-3.5 text-sm">
            <div>
              <dt className="text-xs text-[#4B5563]">Cheque Date (Due)</dt>
              <dd className="mt-0.5 font-medium text-[#111827] tabular-nums">
                {formatDateIN(cheque.chequeDate)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#4B5563]">Issue Date</dt>
              <dd className="mt-0.5 font-medium text-[#111827] tabular-nums">
                {formatDateIN(cheque.issueDate)}
              </dd>
            </div>
            {cheque.status === 'cleared' && cheque.clearedDate && (
              <div>
                <dt className="text-xs text-[#4B5563]">Cleared Date</dt>
                <dd className="mt-0.5 font-medium text-emerald-800 tabular-nums">
                  {formatDateIN(cheque.clearedDate)}
                </dd>
              </div>
            )}
            {cheque.status === 'bounced' && cheque.bounceDate && (
              <div>
                <dt className="text-xs text-[#4B5563]">Bounce Date</dt>
                <dd className="mt-0.5 font-medium text-rose-800 tabular-nums">
                  {formatDateIN(cheque.bounceDate)}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-xs text-[#4B5563]">Last Updated</dt>
              <dd className="mt-0.5 font-medium text-[#111827] tabular-nums">
                {formatDateIN(cheque.updatedAt.slice(0, 10))}
              </dd>
            </div>
          </dl>

          {/* Bounce Reason */}
          {cheque.status === 'bounced' && cheque.bounceReason && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5">
              <div className="text-xs font-medium text-rose-800">Bounce Reason</div>
              <p className="mt-0.5 break-words text-sm font-medium text-rose-900">
                {cheque.bounceReason}
              </p>
            </div>
          )}

          {/* Notes / Invoice Purpose */}
          <div className="rounded-md border border-[#E5E7EB] px-3.5 py-3">
            <div className="text-xs font-medium text-[#4B5563]">Invoice / Purpose Note</div>
            {cheque.notes ? (
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#111827]">
                {cheque.notes}
              </p>
            ) : (
              <p className="mt-1 text-sm text-[#6B7280]">No notes recorded for this cheque.</p>
            )}
          </div>

          {/* Attached Cheque Leaf Photo */}
          {(cheque.hasPhoto || photoUrl) && (
            <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FA] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#4B5563]">
                  {cheque.photoName || 'Cheque Leaf Photo'}
                </span>
                {photoUrl && (
                  <a
                    href={photoUrl}
                    download={`cheque-${cheque.chequeNumber}.jpg`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#264182] hover:underline"
                  >
                    <Download className="size-3.5" />
                    <span>Save image</span>
                  </a>
                )}
              </div>
              {isPhotoLoading ? (
                <div className="py-6 text-center text-xs text-[#4B5563]">
                  Loading cheque photo…
                </div>
              ) : photoError ? (
                <div className="rounded bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {photoError}
                </div>
              ) : photoUrl ? (
                <img
                  src={photoUrl}
                  alt={`Scanned leaf for cheque #${cheque.chequeNumber}`}
                  className="mx-auto max-h-56 w-auto rounded border border-[#E5E7EB] bg-white object-contain"
                />
              ) : null}
            </div>
          )}
        </div>

        {/* Pinned Action Footer */}
        <div className="shrink-0 space-y-2 border-t border-[#E5E7EB] bg-[#F8F9FA] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          {confirmDelete ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-rose-800">
                Delete cheque #{cheque.chequeNumber}?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="h-10 rounded-md border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#4B5563] sm:h-9"
                >
                  Keep
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    void onDelete(cheque);
                  }}
                  className="h-10 rounded-md bg-rose-700 px-3.5 text-sm font-medium text-white hover:bg-rose-800 sm:h-9"
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          ) : (
            <>
              {cheque.status === 'pending' && (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onMarkCleared(cheque);
                    }}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 sm:h-9"
                  >
                    <CheckCircle2 className="size-3.5 shrink-0" />
                    <span>Clear</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onMarkBounced(cheque);
                    }}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-800 hover:bg-rose-100 sm:h-9"
                  >
                    <XCircle className="size-3.5 shrink-0" />
                    <span>Bounce</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onMarkCancelled(cheque);
                    }}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#4B5563] hover:bg-[#F3F4F6] sm:h-9"
                  >
                    <Ban className="size-3.5 shrink-0" />
                    <span>Cancel</span>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md border border-rose-200 bg-white px-3 text-xs font-medium text-rose-700 hover:bg-rose-50 sm:h-9"
                >
                  <Trash2 className="size-3.5" />
                  <span>Delete</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onDuplicate(cheque);
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6] sm:h-9"
                  >
                    <Copy className="size-3.5 text-[#4B5563]" />
                    <span>Duplicate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEdit(cheque);
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#264182] px-3.5 text-xs font-medium text-white hover:bg-[#1E3469] sm:h-9"
                  >
                    <Pencil className="size-3.5" />
                    <span>Edit</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
