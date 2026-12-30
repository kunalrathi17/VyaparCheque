import type {
  AccountCoverage,
  BankAccount,
  ChequeFilterState,
  ChequeRecord,
  DailyPayoutSlot,
  KpiSummary,
  MonthlyReportRow,
  PartySummary,
  TimingCategory,
  TotalCoverageSummary,
  ValidityState,
} from '../types/cheque';

const MONTH_NAMES_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const WEEKDAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function getTodayISO(): string {
  const now = new Date();
  return formatLocalDateISO(now);
}

export function formatLocalDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODateParts(iso: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function addDaysISO(iso: string, deltaDays: number): string {
  const parts = parseISODateParts(iso);
  if (!parts) return iso;
  const dt = new Date(parts.year, parts.month - 1, parts.day + deltaDays);
  return formatLocalDateISO(dt);
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const p1 = parseISODateParts(fromISO);
  const p2 = parseISODateParts(toISO);
  if (!p1 || !p2) return 0;
  const utc1 = Date.UTC(p1.year, p1.month - 1, p1.day);
  const utc2 = Date.UTC(p2.year, p2.month - 1, p2.day);
  return Math.round((utc2 - utc1) / 86_400_000);
}

export function formatDateIN(iso?: string): string {
  if (!iso) return '—';
  const parts = parseISODateParts(iso);
  if (!parts) return iso;
  const monthLabel = MONTH_NAMES_SHORT[parts.month - 1] ?? '';
  return `${String(parts.day).padStart(2, '0')} ${monthLabel} ${parts.year}`;
}

export function formatShortDateIN(iso: string): string {
  const parts = parseISODateParts(iso);
  if (!parts) return iso;
  const monthLabel = MONTH_NAMES_SHORT[parts.month - 1] ?? '';
  return `${String(parts.day).padStart(2, '0')} ${monthLabel}`;
}

export function formatWeekdayShort(iso: string): string {
  const parts = parseISODateParts(iso);
  if (!parts) return '';
  const dt = new Date(parts.year, parts.month - 1, parts.day);
  return WEEKDAY_NAMES_SHORT[dt.getDay()] ?? '';
}

export function formatMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  return `${MONTH_NAMES_SHORT[monthIdx] ?? match[2]} ${year}`;
}

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  const hasPaise = Math.round(Math.abs(amount) * 100) % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatSignedVarianceINR(variance: number): string {
  if (!Number.isFinite(variance) || variance === 0) return '₹0';
  const absFormatted = formatINR(Math.abs(variance));
  return variance > 0 ? `+${absFormatted}` : `-${absFormatted}`;
}

export interface TimingInfo {
  category: TimingCategory;
  daysOffset: number;
  label: string;
}

export function getTimingStatus(cheque: ChequeRecord, todayISO: string): TimingInfo {
  if (cheque.status !== 'pending') {
    return {
      category: 'settled',
      daysOffset: 0,
      label: cheque.status === 'cleared' ? 'Cleared' : cheque.status === 'bounced' ? 'Bounced' : 'Cancelled',
    };
  }
  const offset = diffDaysISO(todayISO, cheque.chequeDate);
  if (offset < 0) {
    const daysOverdue = Math.abs(offset);
    return {
      category: 'overdue',
      daysOffset: daysOverdue,
      label: `Overdue · ${daysOverdue}d`,
    };
  }
  if (offset === 0) {
    return {
      category: 'due_today',
      daysOffset: 0,
      label: 'Due Today',
    };
  }
  return {
    category: 'post_dated',
    daysOffset: offset,
    label: `Post-dated · in ${offset}d`,
  };
}

export interface ValidityInfo {
  state: ValidityState;
  ageDays: number;
  daysRemaining: number;
  daysPastExpiry: number;
  label: string;
}

export function getChequeValidityInfo(cheque: ChequeRecord, todayISO: string): ValidityInfo {
  const ageDays = diffDaysISO(cheque.chequeDate, todayISO);
  if (ageDays < 0) {
    return {
      state: 'not_due',
      ageDays,
      daysRemaining: 90,
      daysPastExpiry: 0,
      label: 'Post-dated',
    };
  }
  if (ageDays >= 90) {
    const past = ageDays - 90;
    return {
      state: 'expired',
      ageDays,
      daysRemaining: 0,
      daysPastExpiry: past,
      label: past === 0 ? 'Expires today (90d)' : `Expired · ${past}d past 90d`,
    };
  }
  const remaining = 90 - ageDays;
  if (ageDays >= 75) {
    return {
      state: 'expiring_soon',
      ageDays,
      daysRemaining: remaining,
      daysPastExpiry: 0,
      label: `Expires in ${remaining}d`,
    };
  }
  if (ageDays >= 60) {
    return {
      state: 'watch',
      ageDays,
      daysRemaining: remaining,
      daysPastExpiry: 0,
      label: `${ageDays}d old · ${remaining}d left`,
    };
  }
  return {
    state: 'fresh',
    ageDays,
    daysRemaining: remaining,
    daysPastExpiry: 0,
    label: `${ageDays}d old`,
  };
}

export function isExpiringOrExpiredPending(cheque: ChequeRecord, todayISO: string): boolean {
  if (cheque.status !== 'pending') return false;
  const age = diffDaysISO(cheque.chequeDate, todayISO);
  return age >= 75;
}

export function computeKpiSummary(cheques: ChequeRecord[], todayISO: string): KpiSummary {
  const day6ISO = addDaysISO(todayISO, 6);
  const currentMonth = todayISO.slice(0, 7);

  let dueTodayAmount = 0;
  let dueTodayCount = 0;
  let next7DaysAmount = 0;
  let next7DaysCount = 0;
  let overdueAmount = 0;
  let overdueCount = 0;
  let clearedThisMonthAmount = 0;
  let clearedThisMonthCount = 0;
  let bouncedAmount = 0;
  let bouncedCount = 0;
  let expiringSoonCount = 0;
  let expiredPendingCount = 0;

  for (const cheque of cheques) {
    if (cheque.status === 'pending') {
      if (cheque.chequeDate === todayISO) {
        dueTodayAmount += cheque.amount;
        dueTodayCount += 1;
      }
      if (cheque.chequeDate >= todayISO && cheque.chequeDate <= day6ISO) {
        next7DaysAmount += cheque.amount;
        next7DaysCount += 1;
      }
      if (cheque.chequeDate < todayISO) {
        overdueAmount += cheque.amount;
        overdueCount += 1;
      }
      const age = diffDaysISO(cheque.chequeDate, todayISO);
      if (age >= 90) {
        expiredPendingCount += 1;
      } else if (age >= 75) {
        expiringSoonCount += 1;
      }
    } else if (cheque.status === 'cleared') {
      const effectiveMonth = (cheque.clearedDate || cheque.chequeDate).slice(0, 7);
      if (effectiveMonth === currentMonth) {
        clearedThisMonthAmount += cheque.amount;
        clearedThisMonthCount += 1;
      }
    } else if (cheque.status === 'bounced') {
      bouncedAmount += cheque.amount;
      bouncedCount += 1;
    }
  }

  return {
    dueTodayAmount,
    dueTodayCount,
    next7DaysAmount,
    next7DaysCount,
    overdueAmount,
    overdueCount,
    clearedThisMonthAmount,
    clearedThisMonthCount,
    bouncedAmount,
    bouncedCount,
    expiringSoonCount,
    expiredPendingCount,
  };
}

export function computeBankCoverage(
  accounts: BankAccount[],
  cheques: ChequeRecord[],
  todayISO: string
): TotalCoverageSummary {
  const day2ISO = addDaysISO(todayISO, 2);
  const day6ISO = addDaysISO(todayISO, 6);

  const accountCoverages: AccountCoverage[] = accounts.map((account) => {
    let threeDayCommitment = 0;
    let threeDayCount = 0;
    let sevenDayCommitment = 0;
    let sevenDayCount = 0;
    let overdueCommitment = 0;
    let overdueCount = 0;

    for (const cheque of cheques) {
      if (cheque.bankAccountId !== account.id || cheque.status !== 'pending') continue;
      if (cheque.chequeDate < todayISO) {
        overdueCommitment += cheque.amount;
        overdueCount += 1;
      } else {
        if (cheque.chequeDate <= day2ISO) {
          threeDayCommitment += cheque.amount;
          threeDayCount += 1;
        }
        if (cheque.chequeDate <= day6ISO) {
          sevenDayCommitment += cheque.amount;
          sevenDayCount += 1;
        }
      }
    }

    return {
      account,
      threeDayCommitment,
      threeDayCount,
      threeDayVariance: account.currentBalance - threeDayCommitment,
      sevenDayCommitment,
      sevenDayCount,
      sevenDayVariance: account.currentBalance - sevenDayCommitment,
      overdueCommitment,
      overdueCount,
    };
  });

  const totalBalance = accountCoverages.reduce((sum, item) => sum + item.account.currentBalance, 0);
  const threeDayCommitment = accountCoverages.reduce((sum, item) => sum + item.threeDayCommitment, 0);
  const threeDayCount = accountCoverages.reduce((sum, item) => sum + item.threeDayCount, 0);
  const sevenDayCommitment = accountCoverages.reduce((sum, item) => sum + item.sevenDayCommitment, 0);
  const sevenDayCount = accountCoverages.reduce((sum, item) => sum + item.sevenDayCount, 0);
  const overdueCommitment = accountCoverages.reduce((sum, item) => sum + item.overdueCommitment, 0);
  const overdueCount = accountCoverages.reduce((sum, item) => sum + item.overdueCount, 0);

  return {
    totalBalance,
    threeDayCommitment,
    threeDayCount,
    threeDayVariance: totalBalance - threeDayCommitment,
    sevenDayCommitment,
    sevenDayCount,
    sevenDayVariance: totalBalance - sevenDayCommitment,
    overdueCommitment,
    overdueCount,
    accounts: accountCoverages,
  };
}

export function computeDailyPayoutWindow(
  cheques: ChequeRecord[],
  startISO: string,
  daysCount: number
): DailyPayoutSlot[] {
  const byDate = new Map<string, ChequeRecord[]>();
  for (const cheque of cheques) {
    const existing = byDate.get(cheque.chequeDate);
    if (existing) {
      existing.push(cheque);
    } else {
      byDate.set(cheque.chequeDate, [cheque]);
    }
  }

  const slots: DailyPayoutSlot[] = [];
  for (let i = 0; i < daysCount; i += 1) {
    const date = addDaysISO(startISO, i);
    const items = (byDate.get(date) ?? []).slice().sort((a, b) => b.amount - a.amount);
    const totalAmount = items.reduce((sum, c) => sum + c.amount, 0);
    const pendingAmount = items
      .filter((c) => c.status === 'pending')
      .reduce((sum, c) => sum + c.amount, 0);

    slots.push({
      date,
      totalAmount,
      pendingAmount,
      cheques: items,
    });
  }
  return slots;
}

export function getPayoutSlotForDate(cheques: ChequeRecord[], dateISO: string): DailyPayoutSlot {
  const items = cheques
    .filter((c) => c.chequeDate === dateISO)
    .slice()
    .sort((a, b) => b.amount - a.amount);
  const totalAmount = items.reduce((sum, c) => sum + c.amount, 0);
  const pendingAmount = items
    .filter((c) => c.status === 'pending')
    .reduce((sum, c) => sum + c.amount, 0);
  return {
    date: dateISO,
    totalAmount,
    pendingAmount,
    cheques: items,
  };
}

export function filterCheques(
  cheques: ChequeRecord[],
  filters: ChequeFilterState,
  accountsMap: Map<string, BankAccount>,
  todayISO: string
): ChequeRecord[] {
  const query = filters.search.trim().toLowerCase();

  return cheques.filter((cheque) => {
    if (filters.status !== 'all' && cheque.status !== filters.status) {
      return false;
    }
    if (filters.bankAccountId !== 'all' && cheque.bankAccountId !== filters.bankAccountId) {
      return false;
    }
    if (filters.dateFrom && cheque.chequeDate < filters.dateFrom) {
      return false;
    }
    if (filters.dateTo && cheque.chequeDate > filters.dateTo) {
      return false;
    }
    if (filters.expiringSoonOnly && !isExpiringOrExpiredPending(cheque, todayISO)) {
      return false;
    }
    if (filters.overdueOnly && !(cheque.status === 'pending' && cheque.chequeDate < todayISO)) {
      return false;
    }
    if (query) {
      const bankName = accountsMap.get(cheque.bankAccountId)?.name ?? '';
      const haystack = [
        cheque.chequeNumber,
        cheque.payeeName,
        bankName,
        cheque.notes,
        cheque.bounceReason ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });
}

export function computePartyLedgers(cheques: ChequeRecord[]): PartySummary[] {
  const map = new Map<string, PartySummary>();

  const sortedByDateDesc = cheques
    .slice()
    .sort((a, b) => b.chequeDate.localeCompare(a.chequeDate) || b.createdAt.localeCompare(a.createdAt));

  for (const cheque of sortedByDateDesc) {
    const cleanName = cheque.payeeName.trim();
    const partyKey = cleanName.toLowerCase();
    let summary = map.get(partyKey);

    if (!summary) {
      summary = {
        partyKey,
        payeeName: cleanName,
        totalIssuedAmount: 0,
        totalCount: 0,
        clearedAmount: 0,
        clearedCount: 0,
        pendingAmount: 0,
        pendingCount: 0,
        bouncedAmount: 0,
        bouncedCount: 0,
        cancelledCount: 0,
        lastChequeDate: cheque.chequeDate,
        cheques: [],
      };
      map.set(partyKey, summary);
    }

    summary.totalCount += 1;
    if (cheque.status !== 'cancelled') {
      summary.totalIssuedAmount += cheque.amount;
    }

    if (cheque.status === 'cleared') {
      summary.clearedAmount += cheque.amount;
      summary.clearedCount += 1;
    } else if (cheque.status === 'pending') {
      summary.pendingAmount += cheque.amount;
      summary.pendingCount += 1;
    } else if (cheque.status === 'bounced') {
      summary.bouncedAmount += cheque.amount;
      summary.bouncedCount += 1;
    } else if (cheque.status === 'cancelled') {
      summary.cancelledCount += 1;
    }

    if (cheque.chequeDate > summary.lastChequeDate) {
      summary.lastChequeDate = cheque.chequeDate;
    }
    summary.cheques.push(cheque);
  }

  return Array.from(map.values()).sort(
    (a, b) => b.pendingAmount - a.pendingAmount || b.lastChequeDate.localeCompare(a.lastChequeDate)
  );
}

export function computeMonthlyReport(cheques: ChequeRecord[]): MonthlyReportRow[] {
  const byMonth = new Map<string, MonthlyReportRow>();

  for (const cheque of cheques) {
    const monthKey = cheque.chequeDate.slice(0, 7);
    let row = byMonth.get(monthKey);
    if (!row) {
      row = {
        monthKey,
        monthLabel: formatMonthLabel(monthKey),
        totalCount: 0,
        totalIssuedAmount: 0,
        clearedAmount: 0,
        clearedCount: 0,
        pendingAmount: 0,
        pendingCount: 0,
        bouncedAmount: 0,
        bouncedCount: 0,
        cancelledAmount: 0,
        cancelledCount: 0,
      };
      byMonth.set(monthKey, row);
    }

    row.totalCount += 1;
    if (cheque.status !== 'cancelled') {
      row.totalIssuedAmount += cheque.amount;
    }

    if (cheque.status === 'cleared') {
      row.clearedAmount += cheque.amount;
      row.clearedCount += 1;
    } else if (cheque.status === 'pending') {
      row.pendingAmount += cheque.amount;
      row.pendingCount += 1;
    } else if (cheque.status === 'bounced') {
      row.bouncedAmount += cheque.amount;
      row.bouncedCount += 1;
    } else if (cheque.status === 'cancelled') {
      row.cancelledAmount += cheque.amount;
      row.cancelledCount += 1;
    }
  }

  return Array.from(byMonth.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
}

function sanitizeCsvCell(value: string | number): string {
  const str = String(value);
  const formulaSafe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replaceAll('"', '""')}"`;
  }
  return formulaSafe;
}

export function generateChequesCSV(
  cheques: ChequeRecord[],
  accountsMap: Map<string, BankAccount>,
  options?: { includeMonthlySummary?: boolean }
): string {
  const headers = [
    'Cheque No',
    'Bank Account',
    'Payee Name',
    'Amount (INR)',
    'Issue Date',
    'Cheque Date',
    'Status',
    'Cleared Date',
    'Bounce Date',
    'Bounce Reason',
    'Invoice / Note',
  ];

  const rows = cheques.map((cheque) => [
    cheque.chequeNumber,
    accountsMap.get(cheque.bankAccountId)?.name ?? cheque.bankAccountId,
    cheque.payeeName,
    cheque.amount.toFixed(2),
    cheque.issueDate,
    cheque.chequeDate,
    cheque.status.toUpperCase(),
    cheque.clearedDate ?? '',
    cheque.bounceDate ?? '',
    cheque.bounceReason ?? '',
    cheque.notes,
  ]);

  const lines = [headers, ...rows].map((row) => row.map(sanitizeCsvCell).join(','));

  if (options?.includeMonthlySummary) {
    const monthlyRows = computeMonthlyReport(cheques);
    lines.push('');
    lines.push(
      [
        'Monthly Summary',
        'Cheques',
        'Total Issued (INR)',
        'Cleared (INR)',
        'Pending (INR)',
        'Bounced (INR)',
        'Cancelled (INR)',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
    for (const m of monthlyRows) {
      lines.push(
        [
          m.monthLabel,
          m.totalCount,
          m.totalIssuedAmount.toFixed(2),
          m.clearedAmount.toFixed(2),
          m.pendingAmount.toFixed(2),
          m.bouncedAmount.toFixed(2),
          m.cancelledAmount.toFixed(2),
        ]
          .map(sanitizeCsvCell)
          .join(',')
      );
    }
  }

  // UTF-8 BOM ensures Excel opens INR symbols and Indian names cleanly
  return `\uFEFF${lines.join('\r\n')}`;
}

export function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
