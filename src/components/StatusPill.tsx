import type { ChequeStatus } from '../types/cheque';

const STATUS_STYLES: Record<ChequeStatus, { label: string; classes: string }> = {
  pending: {
    label: 'Pending',
    classes: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
  },
  cleared: {
    label: 'Cleared',
    classes: 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200',
  },
  bounced: {
    label: 'Bounced',
    classes: 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-200',
  },
  cancelled: {
    label: 'Cancelled',
    classes: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',
  },
};

export function StatusPill({ status }: { status: ChequeStatus }) {
  const config = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${config.classes}`}
    >
      {config.label}
    </span>
  );
}

export function ExpiryWarningPill({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-md bg-orange-50 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-orange-800 ring-1 ring-inset ring-orange-200 tabular-nums">
      {label}
    </span>
  );
}

export function TimingPill({
  category,
  label,
}: {
  category: 'overdue' | 'due_today' | 'post_dated' | 'settled';
  label: string;
}) {
  if (category === 'settled') return null;

  const styles =
    category === 'overdue'
      ? 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200'
      : category === 'due_today'
        ? 'bg-[#EEF2FA] text-[#264182] ring-1 ring-inset ring-[#C7D2FE]'
        : 'bg-slate-50 text-[#4B5563] ring-1 ring-inset ring-[#E5E7EB]';

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap tabular-nums ${styles}`}
    >
      {label}
    </span>
  );
}
