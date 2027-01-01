import { useEffect, useState, type FormEvent } from 'react';
import { User, X } from 'lucide-react';
import type { ActionResult } from '../hooks/useChequeLedger';
import type { UserAccountProfile } from '../types/cheque';

interface AccountProfileModalProps {
  profile: UserAccountProfile;
  email: string;
  onSave: (nextProfile: UserAccountProfile) => Promise<ActionResult>;
  onClose: () => void;
}

export function AccountProfileModal({
  profile,
  email,
  onSave,
  onClose,
}: AccountProfileModalProps) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [businessName, setBusinessName] = useState(profile.businessName);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanFull = fullName.trim();
    const cleanBusiness = businessName.trim();

    if (!cleanFull && !cleanBusiness) {
      setError('Enter your name or business name.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    const result = await onSave({
      fullName: cleanFull,
      businessName: cleanBusiness,
    });
    setIsSubmitting(false);

    if (!result.ok) {
      setError(result.error || 'Could not update profile.');
      return;
    }
    onClose();
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-[#111827]/30"
        aria-hidden="true"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-profile-title"
        className="relative z-10 max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-xl border border-[#E5E7EB] bg-white pb-[env(safe-area-inset-bottom)] shadow-lg sm:max-w-md sm:rounded-lg"
      >
        <div className="flex items-start justify-between border-b border-[#E5E7EB] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-[#EEF2FA] text-[#264182] ring-1 ring-inset ring-[#C7D2FE]">
              <User className="size-4" />
            </span>
            <div className="min-w-0">
              <h2 id="account-profile-title" className="text-base font-semibold text-[#111827]">
                Account &amp; Business Profile
              </h2>
              {email && (
                <p className="mt-0.5 truncate text-xs text-[#4B5563]">{email}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close modal"
            className="relative shrink-0 rounded-md p-2 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] disabled:opacity-50 sm:p-1.5"
          >
            <span
              className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
              aria-hidden="true"
            />
            <X className="size-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-4 py-4 sm:px-5">
          <div>
            <label
              htmlFor="profile-business-name"
              className="block text-sm font-medium text-[#111827]"
            >
              Business / Firm Name
            </label>
            <input
              id="profile-business-name"
              name="businessName"
              type="text"
              maxLength={160}
              autoFocus
              value={businessName}
              onChange={(e) => {
                setBusinessName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Shree Ganesh Enterprises"
              className="mt-1.5 h-11 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-base text-[#111827] placeholder:text-[#6B7280] focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
            />
            <p className="mt-1 text-xs text-[#4B5563]">
              Shown in your ledger sidebar and account summary.
            </p>
          </div>

          <div>
            <label
              htmlFor="profile-full-name"
              className="block text-sm font-medium text-[#111827]"
            >
              Full Name
            </label>
            <input
              id="profile-full-name"
              name="fullName"
              type="text"
              maxLength={120}
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Your name"
              className="mt-1.5 h-11 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-base text-[#111827] placeholder:text-[#6B7280] focus:border-[#264182] focus:outline-none sm:h-9 sm:text-sm"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] pt-4">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="h-11 flex-1 rounded-md border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] disabled:opacity-50 sm:h-9 sm:flex-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 flex-1 rounded-md bg-[#264182] px-4 text-sm font-medium text-white hover:bg-[#1E3469] disabled:opacity-50 sm:h-9 sm:flex-none"
            >
              {isSubmitting ? 'Saving…' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
