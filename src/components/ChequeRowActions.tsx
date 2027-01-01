import { CheckCircle2, Copy, Image as ImageIcon, Pencil, Trash2, XCircle } from 'lucide-react';
import type { ChequeRecord } from '../types/cheque';

interface ChequeRowActionsProps {
  cheque: ChequeRecord;
  variant: 'table' | 'card';
  onMarkCleared: (cheque: ChequeRecord) => void;
  onMarkBounced: (cheque: ChequeRecord) => void;
  onViewPhoto: (cheque: ChequeRecord) => void;
  onEdit: (cheque: ChequeRecord) => void;
  onDuplicate: (cheque: ChequeRecord) => void;
  onArchive: (cheque: ChequeRecord) => void;
}

export function ChequeRowActions({
  cheque,
  variant,
  onMarkCleared,
  onMarkBounced,
  onViewPhoto,
  onEdit,
  onDuplicate,
  onArchive,
}: ChequeRowActionsProps) {
  const hasPhoto = Boolean(cheque.hasPhoto || cheque.photoDataUrl);

  if (variant === 'table') {
    return (
      <div className="inline-flex items-center justify-end gap-1">
        {cheque.status === 'pending' && (
          <>
            <button
              type="button"
              onClick={() => onMarkCleared(cheque)}
              title="Mark Cleared"
              aria-label={`Mark cheque #${cheque.chequeNumber} cleared`}
              className="rounded-md border border-emerald-200 bg-emerald-50 p-1 text-emerald-800 hover:bg-emerald-100"
            >
              <CheckCircle2 className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onMarkBounced(cheque)}
              title="Mark Bounced"
              aria-label={`Mark cheque #${cheque.chequeNumber} bounced`}
              className="rounded-md border border-rose-200 bg-rose-50 p-1 text-rose-800 hover:bg-rose-100"
            >
              <XCircle className="size-3.5" />
            </button>
          </>
        )}
        {hasPhoto && (
          <button
            type="button"
            onClick={() => onViewPhoto(cheque)}
            title="View Cheque Photo"
            aria-label={`View photo for cheque #${cheque.chequeNumber}`}
            className="rounded-md border border-[#CFD8E3] bg-white p-1 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
          >
            <ImageIcon className="size-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onEdit(cheque)}
          title="Edit Cheque"
          aria-label={`Edit cheque #${cheque.chequeNumber}`}
          className="rounded-md border border-[#CFD8E3] bg-white p-1 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
        >
          <Pencil className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onDuplicate(cheque)}
          title="Duplicate Cheque"
          aria-label={`Duplicate cheque #${cheque.chequeNumber}`}
          className="rounded-md border border-[#CFD8E3] bg-white p-1 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
        >
          <Copy className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onArchive(cheque)}
          title="Archive / Void Cheque"
          aria-label={`Archive cheque #${cheque.chequeNumber}`}
          className="rounded-md border border-[#CFD8E3] bg-white p-1 text-[#4B5563] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-800"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2.5"
    >
      <div className="flex items-center gap-1.5">
        {cheque.status === 'pending' && (
          <>
            <button
              type="button"
              onClick={() => onMarkCleared(cheque)}
              className="inline-flex h-9 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-800"
            >
              <CheckCircle2 className="size-3.5" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              onClick={() => onMarkBounced(cheque)}
              className="inline-flex h-9 items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-800"
            >
              <XCircle className="size-3.5" />
              <span>Bounce</span>
            </button>
          </>
        )}
        {hasPhoto && (
          <button
            type="button"
            onClick={() => onViewPhoto(cheque)}
            aria-label={`View photo for cheque #${cheque.chequeNumber}`}
            className="relative inline-flex h-9 items-center gap-1 rounded-md border border-[#CFD8E3] bg-white px-2.5 text-xs font-medium text-[#111827]"
          >
            <ImageIcon className="size-3.5 text-[#4B5563]" />
            <span className="hidden sm:inline">Photo</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onEdit(cheque)}
          aria-label={`Edit cheque #${cheque.chequeNumber}`}
          className="relative inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-md border border-[#CFD8E3] px-2 text-xs font-medium text-[#4B5563] sm:px-2.5"
        >
          <Pencil className="size-3.5" />
          <span className="hidden sm:inline">Edit</span>
        </button>
        <button
          type="button"
          onClick={() => onDuplicate(cheque)}
          aria-label={`Duplicate cheque #${cheque.chequeNumber}`}
          className="relative inline-flex size-9 items-center justify-center rounded-md border border-[#CFD8E3] text-[#4B5563]"
        >
          <Copy className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onArchive(cheque)}
          aria-label={`Archive cheque #${cheque.chequeNumber}`}
          className="relative inline-flex size-9 items-center justify-center rounded-md border border-[#CFD8E3] text-[#4B5563] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-800"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
