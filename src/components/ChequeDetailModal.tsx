import { useEffect, useState } from 'react';
import {
  Archive,
  Ban,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Pencil,
  X,
  XCircle,
} from 'lucide-react';
import type { ChequePhotoResult } from '../services/chequeStore';
import type { ChequeEventRecord, ChequeRecord } from '../types/cheque';
import { formatDateIN, formatDateTimeIN, formatINR, getTimingStatus } from '../utils/cashflow';
import { StatusPill, TimingPill } from './StatusPill';
import { useDialogFocus } from './useDialogFocus';

interface ChequeDetailModalProps {
  cheque: ChequeRecord;
  events: ChequeEventRecord[];
  todayISO: string;
  onLoadDetail: (chequeId: string) => Promise<ChequePhotoResult>;
  onMarkCleared: (cheque: ChequeRecord) => void;
  onMarkBounced: (cheque: ChequeRecord) => void;
  onMarkCancelled: (cheque: ChequeRecord) => void;
  onEdit: (cheque: ChequeRecord) => void;
  onDuplicate: (cheque: ChequeRecord) => void;
  onRequestArchive: (cheque: ChequeRecord) => void;
  onClose: () => void;
}

export function ChequeDetailModal({
  cheque,
  events,
  todayISO,
  onLoadDetail,
  onMarkCleared,
  onMarkBounced,
  onMarkCancelled,
  onEdit,
  onDuplicate,
  onRequestArchive,
  onClose,
}: ChequeDetailModalProps) {
  const [loadedPhotoUrl, setLoadedPhotoUrl] = useState<string | null>(null);
  const [photoLoading, setPhotoLoading] = useState(
    Boolean(cheque.hasPhoto && !cheque.photoDataUrl)
  );
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [loadedEvents, setLoadedEvents] = useState<ChequeEventRecord[]>(events);

  const dialogRef = useDialogFocus({
    open: true,
    onClose,
  });

  useEffect(() => {
    let active = true;
    onLoadDetail(cheque.id)
      .then((res) => {
        if (!active) return;
        if (res.photoDataUrl) {
          setLoadedPhotoUrl(res.photoDataUrl);
        }
        if (res.events.length > 0) {
          setLoadedEvents(res.events);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (cheque.hasPhoto && !cheque.photoDataUrl) {
          setPhotoError(err instanceof Error ? err.message : 'Could not load cheque photo.');
        }
      })
      .finally(() => {
        if (active) setPhotoLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cheque.hasPhoto, cheque.id, cheque.photoDataUrl, onLoadDetail]);

  const photoUrl = cheque.photoDataUrl ?? loadedPhotoUrl;
  const isPhotoLoading = photoLoading && cheque.hasPhoto && !photoUrl && !photoError;
  const timing = getTimingStatus(cheque, todayISO);
  const timelineEvents = loadedEvents.length > 0 ? loadedEvents : events;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-[#111827]/35"
        aria-hidden="true"
        onClick={onClose}
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cheque-detail-title"
        tabIndex={-1}
        className="relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-xl border border-[#CFD8E3] bg-white shadow-lg outline-none sm:max-w-lg sm:rounded-lg"
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#DCE3EC] px-4 py-3.5 sm:px-5">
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
            <X className="size-5" />
          </button>
        </div>

        {/* Scrollable Details Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          {/* Primary Summary Card */}
          <div className="flex flex-col gap-2 rounded-md bg-[#F8F9FA] p-3.5 ring-1 ring-inset ring-[#DCE3EC] sm:flex-row sm:items-center sm:justify-between">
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
          <dl className="grid grid-cols-2 gap-3 rounded-md border border-[#CFD8E3] p-3.5 text-sm">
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
            {cheque.status === 'cleared' && (
              <div>
                <dt className="text-xs text-[#4B5563]">Cleared Date</dt>
                <dd className="mt-0.5 font-medium text-emerald-800 tabular-nums">
                  {cheque.clearedDate ? formatDateIN(cheque.clearedDate) : 'Unknown'}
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
          <div className="rounded-md border border-[#CFD8E3] px-3.5 py-3">
            <div className="text-xs font-medium text-[#4B5563]">Invoice / Purpose Note</div>
            {cheque.notes ? (
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#111827]">
                {cheque.notes}
              </p>
            ) : (
              <p className="mt-1 text-sm text-[#4B5563]">No notes recorded for this cheque.</p>
            )}
          </div>

          {/* Attached Cheque Leaf Photo */}
          {(cheque.hasPhoto || photoUrl) && (
            <div className="rounded-md border border-[#CFD8E3] bg-[#F8F9FA] p-3">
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

          {/* Immutable Audit Event Timeline */}
          <div className="rounded-md border border-[#CFD8E3] px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#4B5563]">
              <Clock className="size-3.5" />
              <span>Audit History</span>
            </div>
            {timelineEvents.length === 0 ? (
              <p className="mt-1.5 text-xs text-[#4B5563]">
                Recorded on {formatDateTimeIN(cheque.createdAt)}
              </p>
            ) : (
              <ul role="list" className="mt-2 space-y-1.5">
                {timelineEvents.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex items-baseline justify-between gap-2 text-xs text-[#4B5563]"
                  >
                    <span>
                      <span className="font-semibold capitalize text-[#111827]">{ev.action}</span>
                      {ev.reason ? ` — ${ev.reason}` : ''}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatDateTimeIN(ev.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Pinned Action Footer */}
        <div className="shrink-0 space-y-2 border-t border-[#DCE3EC] bg-[#F8F9FA] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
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
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#8492A6] bg-white px-2.5 text-xs font-medium text-[#4B5563] hover:bg-[#F3F4F6] sm:h-9"
              >
                <Ban className="size-3.5 shrink-0" />
                <span>Cancel</span>
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestArchive(cheque);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-rose-200 bg-white px-3 text-xs font-medium text-rose-700 hover:bg-rose-50 sm:h-9"
            >
              <Archive className="size-3.5" />
              <span>Archive</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDuplicate(cheque);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#8492A6] bg-white px-3 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6] sm:h-9"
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
        </div>
      </div>
    </div>
  );
}
