import {
  getCoverageVarianceStatus,
  getDateForBasis,
  isReversedDateRange,
  paiseToRupeesNumber,
  parseCurrencyToPaise,
  parseISODateParts,
} from '../../shared/ledgerRules.js';
import type {
  BankCoverageSummary,
  ChequeFilterState,
  ChequeRecord,
  DailyPayoutSlot,
  DateBasis,
  KpiSummary,
  LedgerSummary,
  MonthlyReportRow,
  PartySummary,
  TimingCategory,
} from '../types/cheque.js';

export { parseISODateParts };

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

const INR_FORMATTER_WHOLE = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const INR_FORMATTER_PAISE = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function toPaise(amount: number): bigint {
  const parsed = parseCurrencyToPaise(amount, { allowZero: true });
  if (parsed !== null) return parsed;
  if (!Number.isFinite(amount)) return 0n;
  return BigInt(Math.round(amount * 100));
}

function parseServerPaise(value?: string): bigint {
  if (!value || !/^-?\d+$/.test(value)) return 0n;
  return BigInt(value);
}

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

export function formatDateTimeIN(iso?: string | null): string {
  if (!iso) return 'Not yet confirmed';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Not yet confirmed';
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatMonthLabel(monthKey: string): string {
  if (monthKey === 'unknown') return 'Unknown clearance date';
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  return `${MONTH_NAMES_SHORT[monthIdx] ?? match[2]} ${year}`;
}

export function formatDateBasisLabel(basis: DateBasis): string {
  if (basis === 'issueDate') return 'Issue Date';
  if (basis === 'clearedDate') return 'Cleared Date';
  return 'Cheque Date';
}

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  const roundedPaise = Math.round(Math.abs(amount) * 100);
  if (roundedPaise === 0) return '₹0';
  const hasPaise = roundedPaise % 100 !== 0;
  return hasPaise ? INR_FORMATTER_PAISE.format(amount) : INR_FORMATTER_WHOLE.format(amount);
}

export function formatPaiseINR(paise: bigint): string {
  if (paise === 0n) return '₹0';
  const absPaise = paise < 0n ? -paise : paise;
  if (absPaise <= BigInt(Number.MAX_SAFE_INTEGER)) {
    const hasPaise = absPaise % 100n !== 0n;
    const val = Number(paise) / 100;
    return hasPaise ? INR_FORMATTER_PAISE.format(val) : INR_FORMATTER_WHOLE.format(val);
  }
  const sign = paise < 0n ? '-' : '';
  const whole = absPaise / 100n;
  const frac = absPaise % 100n;
  const formattedWhole = INR_FORMATTER_WHOLE.format(whole);
  return frac === 0n
    ? `${sign}${formattedWhole}`
    : `${sign}${formattedWhole}.${frac.toString().padStart(2, '0')}`;
}

export function formatSignedVarianceINR(variance: number): string {
  if (!Number.isFinite(variance) || Math.round(Math.abs(variance) * 100) === 0) return '₹0';
  const absFormatted = formatINR(Math.abs(variance));
  return variance > 0 ? `+${absFormatted}` : `-${absFormatted}`;
}

export function formatSignedPaiseVarianceINR(paise: bigint): string {
  if (paise === 0n) return '₹0';
  const absFormatted = formatPaiseINR(paise < 0n ? -paise : paise);
  return paise > 0n ? `+${absFormatted}` : `-${absFormatted}`;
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
      label:
        cheque.status === 'cleared'
          ? 'Cleared'
          : cheque.status === 'bounced'
            ? 'Bounced'
            : 'Cancelled',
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
    label: `Due in ${offset}d`,
  };
}

export function computeKpiSummary(
  cheques: ChequeRecord[],
  todayISO: string,
  serverSummary?: LedgerSummary | null
): KpiSummary {
  if (serverSummary && serverSummary.totalActiveCount > cheques.length) {
    return {
      dueTodayAmount: paiseToRupeesNumber(parseServerPaise(serverSummary.dueTodayPaise)),
      dueTodayCount: serverSummary.dueTodayCount,
      pendingAmount: paiseToRupeesNumber(parseServerPaise(serverSummary.pendingPaise)),
      pendingCount: serverSummary.pendingCount,
      overdueAmount: paiseToRupeesNumber(parseServerPaise(serverSummary.overduePaise)),
      overdueCount: serverSummary.overdueCount,
      clearedThisMonthAmount: paiseToRupeesNumber(
        parseServerPaise(serverSummary.clearedMonthPaise)
      ),
      clearedThisMonthCount: serverSummary.clearedMonthCount,
      bouncedAmount: paiseToRupeesNumber(parseServerPaise(serverSummary.bouncedPaise)),
      bouncedCount: serverSummary.bouncedCount,
      isServerAggregated: true,
    };
  }

  const currentMonth = todayISO.slice(0, 7);

  let dueTodayPaise = 0n;
  let dueTodayCount = 0;
  let pendingPaise = 0n;
  let pendingCount = 0;
  let overduePaise = 0n;
  let overdueCount = 0;
  let clearedThisMonthPaise = 0n;
  let clearedThisMonthCount = 0;
  let bouncedPaise = 0n;
  let bouncedCount = 0;

  for (const cheque of cheques) {
    const amountPaise = toPaise(cheque.amount);
    if (cheque.status === 'pending') {
      pendingPaise += amountPaise;
      pendingCount += 1;
      if (cheque.chequeDate === todayISO) {
        dueTodayPaise += amountPaise;
        dueTodayCount += 1;
      }
      if (cheque.chequeDate < todayISO) {
        overduePaise += amountPaise;
        overdueCount += 1;
      }
    } else if (cheque.status === 'cleared') {
      const effectiveMonth = cheque.clearedDate ? cheque.clearedDate.slice(0, 7) : '';
      if (effectiveMonth === currentMonth) {
        clearedThisMonthPaise += amountPaise;
        clearedThisMonthCount += 1;
      }
    } else if (cheque.status === 'bounced') {
      bouncedPaise += amountPaise;
      bouncedCount += 1;
    }
  }

  return {
    dueTodayAmount: paiseToRupeesNumber(dueTodayPaise),
    dueTodayCount,
    pendingAmount: paiseToRupeesNumber(pendingPaise),
    pendingCount,
    overdueAmount: paiseToRupeesNumber(overduePaise),
    overdueCount,
    clearedThisMonthAmount: paiseToRupeesNumber(clearedThisMonthPaise),
    clearedThisMonthCount,
    bouncedAmount: paiseToRupeesNumber(bouncedPaise),
    bouncedCount,
    isServerAggregated: false,
  };
}

export function computeBankCoverage(
  bankBalance: number,
  cheques: ChequeRecord[],
  todayISO: string,
  selectedDate: string,
  serverSummary?: LedgerSummary | null
): BankCoverageSummary {
  const safeBalance = Number.isFinite(bankBalance) && bankBalance >= 0 ? bankBalance : 0;
  const currentBalancePaise = toPaise(safeBalance);

  if (serverSummary && serverSummary.totalActiveCount > cheques.length) {
    const scheduledForDayPaise = parseServerPaise(serverSummary.selectedDayOnlyPaise);
    const overduePaise = parseServerPaise(serverSummary.overduePaise);
    const chequesGivenPaise = parseServerPaise(serverSummary.dayPlusOverduePaise);
    const balanceAfterChequesPaise = currentBalancePaise - chequesGivenPaise;

    const throughDatePaise = parseServerPaise(serverSummary.throughDatePaise);
    const throughDateAfterBalancePaise = currentBalancePaise - throughDatePaise;

    return {
      selectedDate,
      currentBalance: paiseToRupeesNumber(currentBalancePaise),
      currentBalancePaise,
      scheduledForDayAmount: paiseToRupeesNumber(scheduledForDayPaise),
      scheduledForDayPaise,
      scheduledForDayCount: serverSummary.selectedDayOnlyCount,
      overdueAmount: paiseToRupeesNumber(overduePaise),
      overduePaise,
      overdueCount: serverSummary.overdueCount,
      chequesGivenAmount: paiseToRupeesNumber(chequesGivenPaise),
      chequesGivenPaise,
      chequesGivenCount: serverSummary.dayPlusOverdueCount,
      balanceAfterCheques: paiseToRupeesNumber(balanceAfterChequesPaise),
      balanceAfterChequesPaise,
      varianceStatus: getCoverageVarianceStatus(balanceAfterChequesPaise),
      throughDateAmount: paiseToRupeesNumber(throughDatePaise),
      throughDatePaise,
      throughDateCount: serverSummary.throughDateCount,
      throughDateAfterBalance: paiseToRupeesNumber(throughDateAfterBalancePaise),
      throughDateAfterBalancePaise,
      throughDateVarianceStatus: getCoverageVarianceStatus(throughDateAfterBalancePaise),
      isServerAggregated: true,
    };
  }

  let scheduledForDayPaise = 0n;
  let scheduledForDayCount = 0;
  let overduePaise = 0n;
  let overdueCount = 0;
  let chequesGivenPaise = 0n;
  let chequesGivenCount = 0;
  let throughDatePaise = 0n;
  let throughDateCount = 0;

  for (const cheque of cheques) {
    if (cheque.status !== 'pending') continue;
    const amountPaise = toPaise(cheque.amount);
    const isForSelectedDay = cheque.chequeDate === selectedDate;
    const isOverdue = cheque.chequeDate < todayISO;
    const isThroughDate = cheque.chequeDate <= selectedDate;

    if (isForSelectedDay) {
      scheduledForDayPaise += amountPaise;
      scheduledForDayCount += 1;
    }
    if (isOverdue) {
      overduePaise += amountPaise;
      overdueCount += 1;
    }
    if (isForSelectedDay || isOverdue) {
      chequesGivenPaise += amountPaise;
      chequesGivenCount += 1;
    }
    if (isThroughDate) {
      throughDatePaise += amountPaise;
      throughDateCount += 1;
    }
  }

  const balanceAfterChequesPaise = currentBalancePaise - chequesGivenPaise;
  const throughDateAfterBalancePaise = currentBalancePaise - throughDatePaise;

  return {
    selectedDate,
    currentBalance: paiseToRupeesNumber(currentBalancePaise),
    currentBalancePaise,
    scheduledForDayAmount: paiseToRupeesNumber(scheduledForDayPaise),
    scheduledForDayPaise,
    scheduledForDayCount,
    overdueAmount: paiseToRupeesNumber(overduePaise),
    overduePaise,
    overdueCount,
    chequesGivenAmount: paiseToRupeesNumber(chequesGivenPaise),
    chequesGivenPaise,
    chequesGivenCount,
    balanceAfterCheques: paiseToRupeesNumber(balanceAfterChequesPaise),
    balanceAfterChequesPaise,
    varianceStatus: getCoverageVarianceStatus(balanceAfterChequesPaise),
    throughDateAmount: paiseToRupeesNumber(throughDatePaise),
    throughDatePaise,
    throughDateCount,
    throughDateAfterBalance: paiseToRupeesNumber(throughDateAfterBalancePaise),
    throughDateAfterBalancePaise,
    throughDateVarianceStatus: getCoverageVarianceStatus(throughDateAfterBalancePaise),
    isServerAggregated: false,
  };
}

export function computeDailyPayoutWindow(
  cheques: ChequeRecord[],
  startISO: string,
  daysCount: number,
  serverSummary?: LedgerSummary | null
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

  const serverBuckets = new Map<string, { count: number; amountPaise: bigint }>();
  if (serverSummary && serverSummary.totalActiveCount > cheques.length) {
    for (const bucket of serverSummary.payoutWindow) {
      serverBuckets.set(bucket.date, {
        count: bucket.count,
        amountPaise: parseServerPaise(bucket.amountPaise),
      });
    }
  }

  const slots: DailyPayoutSlot[] = [];
  for (let i = 0; i < daysCount; i += 1) {
    const date = addDaysISO(startISO, i);
    const items = (byDate.get(date) ?? []).slice().sort((a, b) => b.amount - a.amount);
    const totalPaise = items.reduce((sum, c) => sum + toPaise(c.amount), 0n);
    const pendingItems = items.filter((c) => c.status === 'pending');
    const localPendingPaise = pendingItems.reduce((sum, c) => sum + toPaise(c.amount), 0n);

    const serverBucket = serverBuckets.get(date);
    const pendingAmount = serverBucket
      ? paiseToRupeesNumber(serverBucket.amountPaise)
      : paiseToRupeesNumber(localPendingPaise);
    const pendingCount = serverBucket ? serverBucket.count : pendingItems.length;

    slots.push({
      date,
      totalAmount: serverBucket
        ? Math.max(pendingAmount, paiseToRupeesNumber(totalPaise))
        : paiseToRupeesNumber(totalPaise),
      pendingAmount,
      pendingCount,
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
  const totalPaise = items.reduce((sum, c) => sum + toPaise(c.amount), 0n);
  const pendingItems = items.filter((c) => c.status === 'pending');
  const pendingPaise = pendingItems.reduce((sum, c) => sum + toPaise(c.amount), 0n);
  return {
    date: dateISO,
    totalAmount: paiseToRupeesNumber(totalPaise),
    pendingAmount: paiseToRupeesNumber(pendingPaise),
    pendingCount: pendingItems.length,
    cheques: items,
  };
}

export function filterCheques(
  cheques: ChequeRecord[],
  filters: ChequeFilterState,
  todayISO: string
): ChequeRecord[] {
  if (isReversedDateRange(filters.dateFrom, filters.dateTo)) {
    return [];
  }

  const query = filters.search.trim().toLowerCase();
  const hasDateFilter = Boolean(filters.dateFrom || filters.dateTo);

  return cheques.filter((cheque) => {
    if (filters.status !== 'all' && cheque.status !== filters.status) {
      return false;
    }

    if (hasDateFilter) {
      const comparisonDate = getDateForBasis(cheque, filters.dateBasis);
      if (!comparisonDate) {
        return false;
      }
      if (filters.dateFrom && comparisonDate < filters.dateFrom) {
        return false;
      }
      if (filters.dateTo && comparisonDate > filters.dateTo) {
        return false;
      }
    }

    if (filters.overdueOnly && !(cheque.status === 'pending' && cheque.chequeDate < todayISO)) {
      return false;
    }
    if (query) {
      const haystack = [
        cheque.chequeNumber,
        cheque.payeeName,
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
  const map = new Map<
    string,
    {
      partyKey: string;
      payeeName: string;
      totalIssuedPaise: bigint;
      totalCount: number;
      clearedPaise: bigint;
      clearedCount: number;
      pendingPaise: bigint;
      pendingCount: number;
      bouncedPaise: bigint;
      bouncedCount: number;
      cancelledCount: number;
      lastChequeDate: string;
      cheques: ChequeRecord[];
    }
  >();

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
        totalIssuedPaise: 0n,
        totalCount: 0,
        clearedPaise: 0n,
        clearedCount: 0,
        pendingPaise: 0n,
        pendingCount: 0,
        bouncedPaise: 0n,
        bouncedCount: 0,
        cancelledCount: 0,
        lastChequeDate: cheque.chequeDate,
        cheques: [],
      };
      map.set(partyKey, summary);
    }

    const amountPaise = toPaise(cheque.amount);
    summary.totalCount += 1;
    if (cheque.status !== 'cancelled') {
      summary.totalIssuedPaise += amountPaise;
    }

    if (cheque.status === 'cleared') {
      summary.clearedPaise += amountPaise;
      summary.clearedCount += 1;
    } else if (cheque.status === 'pending') {
      summary.pendingPaise += amountPaise;
      summary.pendingCount += 1;
    } else if (cheque.status === 'bounced') {
      summary.bouncedPaise += amountPaise;
      summary.bouncedCount += 1;
    } else if (cheque.status === 'cancelled') {
      summary.cancelledCount += 1;
    }

    if (cheque.chequeDate > summary.lastChequeDate) {
      summary.lastChequeDate = cheque.chequeDate;
    }
    summary.cheques.push(cheque);
  }

  return Array.from(map.values())
    .map((item) => ({
      partyKey: item.partyKey,
      payeeName: item.payeeName,
      totalIssuedAmount: paiseToRupeesNumber(item.totalIssuedPaise),
      totalCount: item.totalCount,
      clearedAmount: paiseToRupeesNumber(item.clearedPaise),
      clearedCount: item.clearedCount,
      pendingAmount: paiseToRupeesNumber(item.pendingPaise),
      pendingCount: item.pendingCount,
      bouncedAmount: paiseToRupeesNumber(item.bouncedPaise),
      bouncedCount: item.bouncedCount,
      cancelledCount: item.cancelledCount,
      lastChequeDate: item.lastChequeDate,
      cheques: item.cheques,
    }))
    .sort((a, b) => b.pendingAmount - a.pendingAmount || b.lastChequeDate.localeCompare(a.lastChequeDate));
}

export function computeMonthlyReport(
  cheques: ChequeRecord[],
  dateBasis: DateBasis = 'chequeDate'
): MonthlyReportRow[] {
  const byMonth = new Map<
    string,
    {
      monthKey: string;
      monthLabel: string;
      totalCount: number;
      totalIssuedPaise: bigint;
      clearedPaise: bigint;
      clearedCount: number;
      pendingPaise: bigint;
      pendingCount: number;
      bouncedPaise: bigint;
      bouncedCount: number;
      cancelledPaise: bigint;
      cancelledCount: number;
    }
  >();

  for (const cheque of cheques) {
    const basisDate = getDateForBasis(cheque, dateBasis);
    const monthKey = basisDate ? basisDate.slice(0, 7) : 'unknown';
    let row = byMonth.get(monthKey);
    if (!row) {
      row = {
        monthKey,
        monthLabel: formatMonthLabel(monthKey),
        totalCount: 0,
        totalIssuedPaise: 0n,
        clearedPaise: 0n,
        clearedCount: 0,
        pendingPaise: 0n,
        pendingCount: 0,
        bouncedPaise: 0n,
        bouncedCount: 0,
        cancelledPaise: 0n,
        cancelledCount: 0,
      };
      byMonth.set(monthKey, row);
    }

    const amountPaise = toPaise(cheque.amount);
    row.totalCount += 1;
    if (cheque.status !== 'cancelled') {
      row.totalIssuedPaise += amountPaise;
    }

    if (cheque.status === 'cleared') {
      row.clearedPaise += amountPaise;
      row.clearedCount += 1;
    } else if (cheque.status === 'pending') {
      row.pendingPaise += amountPaise;
      row.pendingCount += 1;
    } else if (cheque.status === 'bounced') {
      row.bouncedPaise += amountPaise;
      row.bouncedCount += 1;
    } else if (cheque.status === 'cancelled') {
      row.cancelledPaise += amountPaise;
      row.cancelledCount += 1;
    }
  }

  return Array.from(byMonth.values())
    .map((item) => ({
      monthKey: item.monthKey,
      monthLabel: item.monthLabel,
      totalCount: item.totalCount,
      totalIssuedAmount: paiseToRupeesNumber(item.totalIssuedPaise),
      clearedAmount: paiseToRupeesNumber(item.clearedPaise),
      clearedCount: item.clearedCount,
      pendingAmount: paiseToRupeesNumber(item.pendingPaise),
      pendingCount: item.pendingCount,
      bouncedAmount: paiseToRupeesNumber(item.bouncedPaise),
      bouncedCount: item.bouncedCount,
      cancelledAmount: paiseToRupeesNumber(item.cancelledPaise),
      cancelledCount: item.cancelledCount,
    }))
    .sort((a, b) => {
      if (a.monthKey === 'unknown' && b.monthKey !== 'unknown') return 1;
      if (b.monthKey === 'unknown' && a.monthKey !== 'unknown') return -1;
      return b.monthKey.localeCompare(a.monthKey);
    });
}

function sanitizeCsvCell(value: string | number): string {
  const str = String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replaceAll('"', '""')}"`;
  }
  return formulaSafe;
}

export function generateChequesCSV(
  cheques: ChequeRecord[],
  options?: {
    includeMonthlySummary?: boolean;
    dateBasis?: DateBasis;
    dateFrom?: string;
    dateTo?: string;
    scopeLabel?: string;
  }
): string {
  const dateBasis = options?.dateBasis ?? 'chequeDate';
  const headers = [
    'Cheque No',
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
    cheque.payeeName,
    cheque.amount.toFixed(2),
    cheque.issueDate,
    cheque.chequeDate,
    cheque.status.toUpperCase(),
    cheque.clearedDate ?? (dateBasis === 'clearedDate' ? 'Unknown' : ''),
    cheque.bounceDate ?? '',
    cheque.bounceReason ?? '',
    cheque.notes,
  ]);

  const lines = [headers, ...rows].map((row) => row.map(sanitizeCsvCell).join(','));

  const rangeText =
    options?.dateFrom || options?.dateTo
      ? `${options?.dateFrom || 'Start'} to ${options?.dateTo || 'Latest'}`
      : 'All dates';

  lines.push('');
  lines.push(['Scope', options?.scopeLabel || 'Filtered ledger'].map(sanitizeCsvCell).join(','));
  lines.push(['Date Basis', formatDateBasisLabel(dateBasis)].map(sanitizeCsvCell).join(','));
  lines.push(['Date Range', rangeText].map(sanitizeCsvCell).join(','));

  if (options?.includeMonthlySummary) {
    const monthlyRows = computeMonthlyReport(cheques, dateBasis);
    lines.push('');
    lines.push(
      [
        `Monthly Summary (${formatDateBasisLabel(dateBasis)})`,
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
