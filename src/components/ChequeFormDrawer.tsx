import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, Camera, Trash2, X } from 'lucide-react';
import type { SaveChequeResult } from '../hooks/useChequeLedger';
import type { ChequePhotoResult } from '../services/chequeStore';
import type { ChequeInput, ChequeRecord, ChequeStatus } from '../types/cheque';
import { formatINR, getTimingStatus } from '../utils/cashflow';
import { compressChequePhoto } from '../utils/imageCompression';
import { TimingPill } from './StatusPill';

export type DrawerMode = 'create' | 'edit' | 'duplicate';

interface ChequeFormDrawerProps {
  mode: DrawerMode;
  initialCheque?: ChequeRecord;
  defaultChequeDate?: string;
  defaultPayee?: string;
  todayISO: string;
  existingCheques: ChequeRecord[];
  knownParties: string[];
  onLoadPhoto: (chequeId: string) => Promise<ChequePhotoResult>;
  onSave: (input: ChequeInput, existingId?: string) => Promise<SaveChequeResult>;
  onClose: () => void;
}

function suggestNextChequeNumber(raw: string): string {
  if (/^\d{6}$/.test(raw)) {
    const next = Number(raw) + 1;
    if (next <= 999999) {
      return String(next).padStart(6, '0');
    }
  }
  return '';
}

export function ChequeFormDrawer({
  mode,
  initialCheque,
  defaultChequeDate,
  defaultPayee,
  todayISO,
  existingCheques,
  knownParties,
  onLoadPhoto,
  onSave,
  onClose,
}: ChequeFormDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialChequeNo =
    mode === 'edit'
      ? initialCheque?.chequeNumber ?? ''
      : mode === 'duplicate'
        ? suggestNextChequeNumber(initialCheque?.chequeNumber ?? '')
        : '';

  const [chequeNumber, setChequeNumber] = useState(initialChequeNo);
  const [payeeName, setPayeeName] = useState(
    initialCheque?.payeeName ?? defaultPayee ?? ''
  );
  const [showPartySuggestions, setShowPartySuggestions] = useState(false);
  const [amountInput, setAmountInput] = useState(
    initialCheque ? String(initialCheque.amount) : ''
  );
  const [issueDate, setIssueDate] = useState(
    mode === 'edit' ? initialCheque?.issueDate ?? todayISO : todayISO
  );
  const [chequeDate, setChequeDate] = useState(
    mode === 'edit'
      ? initialCheque?.chequeDate ?? todayISO
      : defaultChequeDate ?? todayISO
  );
  const [status, setStatus] = useState<ChequeStatus>(
    mode === 'edit' ? initialCheque?.status ?? 'pending' : 'pending'
  );
  const [clearedDate, setClearedDate] = useState(
    initialCheque?.clearedDate ?? todayISO
  );
  const [bounceDate, setBounceDate] = useState(
    initialCheque?.bounceDate ?? todayISO
  );
  const [bounceReason, setBounceReason] = useState(initialCheque?.bounceReason ?? '');
  const [notes, setNotes] = useState(initialCheque?.notes ?? '');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(
    mode === 'edit' ? initialCheque?.photoDataUrl : undefined
  );
  const [photoName, setPhotoName] = useState<string | undefined>(
    mode === 'edit' ? initialCheque?.photoName : undefined
  );
  const [photoTouched, setPhotoTouched] = useState(false);
  const [loadingExistingPhoto, setLoadingExistingPhoto] = useState(
    Boolean(mode === 'edit' && initialCheque?.hasPhoto && !initialCheque.photoDataUrl)
  );

  const [photoBusy, setPhotoBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSubmitting, onClose]);

  useEffect(() => {
    if (
      mode !== 'edit' ||
      !initialCheque?.id ||
      !initialCheque.hasPhoto ||
      initialCheque.photoDataUrl ||
      photoTouched
    ) {
      return;
    }

    let active = true;
    onLoadPhoto(initialCheque.id)
      .then((res) => {
        if (!active || photoTouched) return;
        setPhotoDataUrl(res.photoDataUrl ?? undefined);
        setPhotoName(res.photoName ?? initialCheque.photoName);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingExistingPhoto(false);
      });

    return () => {
      active = false;
    };
  }, [
    initialCheque?.hasPhoto,
    initialCheque?.id,
    initialCheque?.photoDataUrl,
    initialCheque?.photoName,
    mode,
    onLoadPhoto,
    photoTouched,
  ]);

  const parsedAmount = Number(amountInput);
  const isAmountValid = amountInput.trim() !== '' && Number.isFinite(parsedAmount) && parsedAmount > 0;
  const isChequeNoSixDigits = /^\d{6}$/.test(chequeNumber.trim());

  const duplicateMatch = useMemo(() => {
    const clean = chequeNumber.trim();
    if (!clean) return null;
    return existingCheques.find(
      (c) =>
        c.chequeNumber === clean &&
        (mode !== 'edit' || c.id !== initialCheque?.id)
    );
  }, [chequeNumber, existingCheques, initialCheque?.id, mode]);

  const filteredParties = useMemo(() => {
    const q = payeeName.trim().toLowerCase();
    if (!q) return knownParties.slice(0, 8);
    return knownParties
      .filter((p) => p.toLowerCase().includes(q) && p.toLowerCase() !== q)
      .slice(0, 8);
  }, [knownParties, payeeName]);

  const previewTiming = useMemo(() => {
    if (status !== 'pending' || !chequeDate) return null;
    return getTimingStatus(
      {
        id: 'preview',
        chequeNumber: chequeNumber || '000000',
        payeeName: payeeName || 'Party',
        amount: 1,
        issueDate,
        chequeDate,
        status,
        notes,
        createdAt: '',
        updatedAt: '',
      },
      todayISO
    );
  }, [chequeDate, chequeNumber, issueDate, notes, payeeName, status, todayISO]);

  const handlePhotoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFormError(null);
    setPhotoBusy(true);
    try {
      const result = await compressChequePhoto(file);
      setPhotoDataUrl(result.dataUrl);
      setPhotoName(file.name);
      setPhotoTouched(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to attach photo.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanChequeNo = chequeNumber.trim();
    if (!/^\d{6}$/.test(cleanChequeNo)) {
      setFormError('Cheque number must be exactly 6 digits (e.g. 418205).');
      return;
    }
    if (!payeeName.trim()) {
      setFormError('Enter a payee or vendor name.');
      return;
    }
    if (!isAmountValid) {
      setFormError('Enter a valid amount greater than ₹0.');
      return;
    }
    if (!issueDate || !chequeDate) {
      setFormError('Issue date and cheque date are both required.');
      return;
    }
    if (status === 'bounced' && !bounceReason.trim()) {
      setFormError('Enter a bounce reason when recording a bounced cheque.');
      return;
    }

    const preserveExistingPhoto =
      mode === 'edit' && Boolean(initialCheque?.hasPhoto) && !photoTouched;

    setIsSubmitting(true);
    const result = await onSave(
      {
        chequeNumber: cleanChequeNo,
        payeeName: payeeName.trim(),
        amount: parsedAmount,
        issueDate,
        chequeDate,
        status,
        notes: notes.trim(),
        photoDataUrl: preserveExistingPhoto ? undefined : photoDataUrl,
        photoName: preserveExistingPhoto ? undefined : photoName,
        preserveExistingPhoto,
        clearedDate: status === 'cleared' ? clearedDate : undefined,
        bounceDate: status === 'bounced' ? bounceDate : undefined,
        bounceReason: status === 'bounced' ? bounceReason.trim() : undefined,
      },
      mode === 'edit' ? initialCheque?.id : undefined
    );
    setIsSubmitting(false);

    if (result.cheque) {
      onClose();
    } else if (result.error) {
      setFormError(result.error);
    }
  };

  const titleByMode: Record<DrawerMode, string> = {
    create: 'Record New Cheque',
    edit: `Edit Cheque #${initialCheque?.chequeNumber ?? ''}`,
    duplicate: 'Duplicate Cheque Entry',
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#111827]/30"
        aria-hidden="true"
        onClick={onClose}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="cheque-drawer-title"
        className="relative z-10 flex h-dvh w-full max-w-lg flex-col border-l border-[#E5E7EB] bg-white"
      >
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0 pr-2">
            <h2 id="cheque-drawer-title" className="truncate text-base font-semibold text-[#111827]">
              {titleByMode[mode]}
            </h2>
            <p className="mt-0.5 text-xs text-[#4B5563]">
              Fast ledger entry · synced to your account
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close entry panel"
            className="relative shrink-0 rounded-md p-2 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] sm:p-1.5"
          >
            <span
              className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
              aria-hidden="true"
            />
            <X className="size-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            {/* Row 1: Cheque Number */}
            <div>
              <label
                htmlFor="cheque-number-field"
                className="block text-sm font-medium text-[#111827]"
              >
                Cheque No. (6 digits)
              </label>
              <input
                id="cheque-number-field"
                name="chequeNumber"
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                required
                value={chequeNumber}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setChequeNumber(digitsOnly);
                }}
                placeholder="e.g. 418205"
                className="mt-1.5 h-11 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-base text-[#111827] tabular-nums placeholder:text-[#6B7280] focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
              />
              {chequeNumber.length > 0 && !isChequeNoSixDigits && (
                <p className="mt-1 text-xs text-amber-800">
                  Enter {6 - chequeNumber.length} more{' '}
                  {6 - chequeNumber.length === 1 ? 'digit' : 'digits'} (6 digits required).
                </p>
              )}
            </div>

            {/* Duplicate warning */}
            {duplicateMatch && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" />
                <div>
                  Duplicate warning: Cheque #{duplicateMatch.chequeNumber} is already recorded for{' '}
                  <span className="font-semibold">{duplicateMatch.payeeName}</span> (
                  {formatINR(duplicateMatch.amount)}). Verify leaf number before saving.
                </div>
              </div>
            )}

            {/* Payee Name with party autocomplete */}
            <div className="relative">
              <label
                htmlFor="payee-name-field"
                className="block text-sm font-medium text-[#111827]"
              >
                Payee / Vendor Name
              </label>
              <input
                id="payee-name-field"
                name="payeeName"
                type="text"
                autoComplete="off"
                required
                value={payeeName}
                onFocus={() => setShowPartySuggestions(true)}
                onBlur={() => {
                  // Small delay so suggestion click fires cleanly
                  window.setTimeout(() => setShowPartySuggestions(false), 150);
                }}
                onChange={(e) => {
                  setPayeeName(e.target.value);
                  setShowPartySuggestions(true);
                }}
                placeholder="Start typing vendor or party name"
                className="mt-1.5 h-11 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-base text-[#111827] placeholder:text-[#6B7280] focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
              />

              {showPartySuggestions && filteredParties.length > 0 && (
                <ul
                  role="listbox"
                  aria-label="Existing party suggestions"
                  className="absolute z-20 mt-1 max-h-44 w-full overflow-y-auto rounded-md border border-[#E5E7EB] bg-white py-1"
                >
                  {filteredParties.map((party) => (
                    <li key={party}>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setPayeeName(party);
                          setShowPartySuggestions(false);
                        }}
                        className="flex min-h-10 w-full items-center justify-between px-3 py-2 text-left text-base text-[#111827] hover:bg-[#EEF2FA] hover:text-[#264182] sm:min-h-0 sm:py-1.5 sm:text-sm"
                      >
                        <span>{party}</span>
                        <span className="text-xs text-[#4B5563]">Existing party</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Amount */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="amount-field" className="block text-sm font-medium text-[#111827]">
                  Amount (₹)
                </label>
                {isAmountValid && (
                  <span className="text-xs font-medium text-[#264182] tabular-nums">
                    {formatINR(parsedAmount)}
                  </span>
                )}
              </div>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-[#4B5563]">
                  ₹
                </span>
                <input
                  id="amount-field"
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0.00"
                  className="h-11 w-full rounded-md border border-[#E5E7EB] bg-white pr-3 pl-7 text-base font-medium text-[#111827] tabular-nums placeholder:text-[#6B7280] focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
                />
              </div>
              {amountInput.trim() !== '' && !isAmountValid && (
                <p className="mt-1 text-xs text-rose-700">
                  Amount must be a positive number greater than ₹0.
                </p>
              )}
            </div>

            {/* Dates */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="issue-date-field"
                  className="block text-sm font-medium text-[#111827]"
                >
                  Issue Date
                </label>
                <input
                  id="issue-date-field"
                  name="issueDate"
                  type="date"
                  required
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-base text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="cheque-date-field"
                    className="block text-sm font-medium text-[#111827]"
                  >
                    Cheque Date (Due)
                  </label>
                  {previewTiming && (
                    <TimingPill category={previewTiming.category} label={previewTiming.label} />
                  )}
                </div>
                <input
                  id="cheque-date-field"
                  name="chequeDate"
                  type="date"
                  required
                  value={chequeDate}
                  onChange={(e) => setChequeDate(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-base text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
                />
              </div>
            </div>

            {/* Status + conditional fields */}
            <div>
              <label htmlFor="status-field" className="block text-sm font-medium text-[#111827]">
                Status
              </label>
              <select
                id="status-field"
                name="status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ChequeStatus)}
                className="mt-1.5 h-11 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-base text-[#111827] focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
              >
                <option value="pending">Pending (Issued / Uncleared)</option>
                <option value="cleared">Cleared</option>
                <option value="bounced">Bounced</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {status === 'cleared' && (
              <div className="rounded-md bg-[#F8F9FA] p-3 ring-1 ring-inset ring-[#E5E7EB]">
                <label
                  htmlFor="cleared-date-field"
                  className="block text-xs font-medium text-[#111827]"
                >
                  Cleared Date
                </label>
                <input
                  id="cleared-date-field"
                  name="clearedDate"
                  type="date"
                  value={clearedDate}
                  onChange={(e) => setClearedDate(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-base text-[#111827] tabular-nums focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
                />
              </div>
            )}

            {status === 'bounced' && (
              <div className="grid grid-cols-1 gap-3 rounded-md bg-rose-50/70 p-3 ring-1 ring-inset ring-rose-200 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="drawer-bounce-date"
                    className="block text-xs font-medium text-[#111827]"
                  >
                    Bounce Date
                  </label>
                  <input
                    id="drawer-bounce-date"
                    name="bounceDate"
                    type="date"
                    value={bounceDate}
                    onChange={(e) => setBounceDate(e.target.value)}
                    className="mt-1 h-11 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-base text-[#111827] tabular-nums sm:h-9 sm:text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="drawer-bounce-reason"
                    className="block text-xs font-medium text-[#111827]"
                  >
                    Bounce Reason
                  </label>
                  <input
                    id="drawer-bounce-reason"
                    name="bounceReason"
                    type="text"
                    required
                    value={bounceReason}
                    onChange={(e) => setBounceReason(e.target.value)}
                    placeholder="e.g. Insufficient Funds"
                    className="mt-1 h-11 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-base text-[#111827] sm:h-9 sm:text-sm"
                  />
                </div>
              </div>
            )}

            {/* Notes */}
            <div>
              <label htmlFor="notes-field" className="block text-sm font-medium text-[#111827]">
                Invoice / Purpose Note
              </label>
              <input
                id="notes-field"
                name="notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. INV-2026/914 — Raw material bill"
                className="mt-1.5 h-11 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-base text-[#111827] placeholder:text-[#6B7280] focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
              />
            </div>

            {/* Optional Cheque Leaf Photo */}
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-sm font-medium text-[#111827]">
                  Cheque Leaf Photo (Optional)
                </label>
                <span className="text-xs text-[#4B5563]">Auto-compressed for fast upload</span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                aria-label="Upload cheque leaf photo"
                onChange={(e) => void handlePhotoSelect(e)}
                className="sr-only"
              />

              {photoDataUrl ? (
                <div className="mt-1.5 rounded-md border border-[#E5E7EB] bg-[#F8F9FA] p-2.5">
                  <img
                    src={photoDataUrl}
                    alt="Cheque leaf preview"
                    className="max-h-40 w-full rounded border border-[#E5E7EB] bg-white object-contain"
                  />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-[#4B5563]">
                      {photoName || 'Attached cheque leaf'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={photoBusy}
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] hover:bg-[#F8F9FA]"
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoDataUrl(undefined);
                          setPhotoName(undefined);
                          setPhotoTouched(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 hover:bg-rose-100"
                      >
                        <Trash2 className="size-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : loadingExistingPhoto ? (
                <div className="mt-1.5 rounded-md border border-[#E5E7EB] bg-[#F8F9FA] px-4 py-4 text-center text-xs text-[#4B5563]">
                  Loading attached cheque leaf photo…
                </div>
              ) : (
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-1.5 flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-[#D1D5DB] bg-[#F8F9FA] px-4 py-4 text-sm text-[#4B5563] transition-colors hover:border-[#264182] hover:bg-[#EEF2FA]/50 hover:text-[#111827]"
                >
                  <Camera className="size-4 shrink-0" />
                  <span>{photoBusy ? 'Compressing photo…' : 'Attach cheque leaf photo (JPG / PNG)'}</span>
                </button>
              )}
            </div>

            {formError && (
              <div role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {formError}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#E5E7EB] bg-[#F8F9FA] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-md border border-[#E5E7EB] bg-white px-3.5 text-sm font-medium text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] sm:h-9 sm:flex-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || photoBusy}
              className="h-11 flex-1 rounded-md bg-[#264182] px-4 text-sm font-medium text-white hover:bg-[#1E3469] disabled:opacity-50 sm:h-9 sm:flex-none"
            >
              {isSubmitting
                ? 'Saving…'
                : mode === 'edit'
                  ? 'Save Changes'
                  : 'Save Cheque'}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
