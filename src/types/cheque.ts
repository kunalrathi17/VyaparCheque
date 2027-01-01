import type {
  ChequeStatus,
  CoverageMode,
  CoverageVarianceStatus,
  DateBasis,
} from '../../shared/ledgerRules.js';

export type { ChequeStatus, CoverageMode, CoverageVarianceStatus, DateBasis };

export type AppView = 'overview' | 'pending' | 'cleared' | 'parties' | 'reports';

export interface ChequeEventRecord {
  id: string;
  chequeId: string;
  action: 'created' | 'updated' | 'cleared' | 'bounced' | 'cancelled' | 'archived';
  reason?: string;
  createdAt: string;
}

export interface ChequeRecord {
  id: string;
  chequeNumber: string;
  payeeName: string;
  amount: number;
  issueDate: string; // YYYY-MM-DD
  chequeDate: string; // YYYY-MM-DD (printed date / due date)
  status: ChequeStatus;
  notes: string;
  hasPhoto?: boolean;
  photoDataUrl?: string;
  photoName?: string;
  clearedDate?: string; // YYYY-MM-DD
  bounceReason?: string;
  bounceDate?: string; // YYYY-MM-DD
  operationId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChequeInput {
  chequeNumber: string;
  payeeName: string;
  amount: number;
  issueDate: string;
  chequeDate: string;
  status: ChequeStatus;
  notes: string;
  photoDataUrl?: string;
  photoName?: string;
  preserveExistingPhoto?: boolean;
  clearedDate?: string;
  bounceReason?: string;
  bounceDate?: string;
  operationId?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  businessName: string;
}

export interface UserAccountProfile {
  fullName: string;
  businessName: string;
}

export interface PayoutWindowBucket {
  date: string;
  count: number;
  amountPaise: string;
}

export interface LedgerSummary {
  totalActiveCount: number;
  pendingCount: number;
  pendingPaise: string;
  overdueCount: number;
  overduePaise: string;
  dueTodayCount: number;
  dueTodayPaise: string;
  clearedMonthCount: number;
  clearedMonthPaise: string;
  bouncedCount: number;
  bouncedPaise: string;
  cancelledCount: number;
  cancelledPaise: string;
  selectedDayOnlyCount: number;
  selectedDayOnlyPaise: string;
  dayPlusOverdueCount: number;
  dayPlusOverduePaise: string;
  throughDateCount: number;
  throughDatePaise: string;
  payoutWindow: PayoutWindowBucket[];
  snapshotAt: string;
}

export interface LedgerCursor {
  createdAt: string;
  id: string;
}

export interface LedgerPagination {
  hasMore: boolean;
  nextCursor: LedgerCursor | null;
  pageSize: number;
  totalActiveCount: number;
  loadedCount: number;
  isComplete: boolean;
  snapshotAt: string;
}

export interface LedgerData {
  bankBalance: number;
  balanceConfirmedAt?: string | null;
  lastBalancePromptDate?: string | null;
  cheques: ChequeRecord[];
  profile?: UserAccountProfile;
  summary?: LedgerSummary;
  pagination?: LedgerPagination;
}

export type LedgerState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready' };

export interface ChequeFilterState {
  search: string;
  status: ChequeStatus | 'all';
  dateBasis: DateBasis;
  dateFrom: string;
  dateTo: string;
  overdueOnly: boolean;
}

export type TimingCategory = 'overdue' | 'due_today' | 'post_dated' | 'settled';

export interface KpiSummary {
  dueTodayAmount: number;
  dueTodayCount: number;
  pendingAmount: number;
  pendingCount: number;
  overdueAmount: number;
  overdueCount: number;
  clearedThisMonthAmount: number;
  clearedThisMonthCount: number;
  bouncedAmount: number;
  bouncedCount: number;
  isServerAggregated: boolean;
}

export interface BankCoverageSummary {
  selectedDate: string;
  currentBalance: number;
  currentBalancePaise: bigint;
  scheduledForDayAmount: number;
  scheduledForDayPaise: bigint;
  scheduledForDayCount: number;
  overdueAmount: number;
  overduePaise: bigint;
  overdueCount: number;
  chequesGivenAmount: number;
  chequesGivenPaise: bigint;
  chequesGivenCount: number;
  balanceAfterCheques: number;
  balanceAfterChequesPaise: bigint;
  varianceStatus: CoverageVarianceStatus;
  throughDateAmount: number;
  throughDatePaise: bigint;
  throughDateCount: number;
  throughDateAfterBalance: number;
  throughDateAfterBalancePaise: bigint;
  throughDateVarianceStatus: CoverageVarianceStatus;
  isServerAggregated: boolean;
}

export interface DailyPayoutSlot {
  date: string; // YYYY-MM-DD
  totalAmount: number;
  pendingAmount: number;
  pendingCount: number;
  cheques: ChequeRecord[];
}

export interface PartySummary {
  partyKey: string;
  payeeName: string;
  totalIssuedAmount: number;
  totalCount: number;
  clearedAmount: number;
  clearedCount: number;
  pendingAmount: number;
  pendingCount: number;
  bouncedAmount: number;
  bouncedCount: number;
  cancelledCount: number;
  lastChequeDate: string;
  cheques: ChequeRecord[];
}

export interface MonthlyReportRow {
  monthKey: string; // YYYY-MM or 'unknown'
  monthLabel: string; // e.g. Dec 2026 or Unknown clearance date
  totalCount: number;
  totalIssuedAmount: number;
  clearedAmount: number;
  clearedCount: number;
  pendingAmount: number;
  pendingCount: number;
  bouncedAmount: number;
  bouncedCount: number;
  cancelledAmount: number;
  cancelledCount: number;
}
