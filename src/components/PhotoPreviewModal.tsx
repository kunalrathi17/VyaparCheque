import { useEffect } from 'react';
import { Download, X } from 'lucide-react';
import type { ChequeRecord } from '../types/cheque';
import { formatDateIN, formatINR } from '../utils/cashflow';
import { StatusPill } from './StatusPill';

interface PhotoPreviewModalProps {
  cheque: ChequeRecord;
  onClose: () => void;
}

export function PhotoPreviewModal({ cheque, onClose }: PhotoPreviewModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!cheque.photoDataUrl) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4">
      <div
        className="fixed inset-0 bg-[#111827]/35"
        aria-hidden="true"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="photo-preview-title"
        className="relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#E5E7EB] bg-white"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="photo-preview-title" className="text-base font-semibold text-[#111827] tabular-nums">
                Cheque #{cheque.chequeNumber}
              </h2>
              <StatusPill status={cheque.status} />
            </div>
            <p className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
              {cheque.payeeName} · {formatINR(cheque.amount)} · Due {formatDateIN(cheque.chequeDate)}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <a
              href={cheque.photoDataUrl}
              download={`cheque-${cheque.chequeNumber}.jpg`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#111827] hover:bg-[#F8F9FA] sm:h-8"
            >
              <Download className="size-3.5 text-[#4B5563]" />
              <span className="hidden sm:inline">Save image</span>
              <span className="sm:hidden">Save</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="relative rounded-md p-2 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] sm:p-1.5"
            >
              <span
                className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
                aria-hidden="true"
              />
              <X className="size-4.5" />
            </button>
          </div>
        </div>

        <div className="overflow-auto bg-[#F8F9FA] p-4">
          <img
            src={cheque.photoDataUrl}
            alt={`Scanned leaf for cheque #${cheque.chequeNumber} issued to ${cheque.payeeName}`}
            className="mx-auto max-h-[68dvh] w-auto rounded border border-[#E5E7EB] bg-white object-contain"
          />
          {cheque.photoName && (
            <div className="mt-2 text-center text-xs text-[#4B5563]">{cheque.photoName}</div>
          )}
        </div>
      </div>
    </div>
  );
}
