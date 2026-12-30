export type ChequeStatus = 'pending' | 'cleared' | 'bounced' | 'cancelled';

export type AppView = 'overview' | 'register' | 'parties' | 'validity' | 'reports';

export type AccountType = 'current' | 'od';

export interface BankAccount {
  id: string;
  name: string;
  bankName: string;
  accountMask: string;
  accountType: AccountType;
  currentBalance: number;
  updatedAt: string;
}

export interface ChequeRecord {
  id: string;
  chequeNumber: string;
  bankAccountId: string;
  payeeName: string;
  amount: number;
  issueDate: string; // YYYY-MM-DD
  chequeDate: string; // YYYY-MM-DD (printed date / due date)
  status: ChequeStatus;
  notes: string;
  photoDataUrl?: string;
  photoName?: string;
  clearedDate?: string; // YYYY-MM-DD
  bounceReason?: string;
  bounceDate?: string; // YYYY-MM-DD
  reissuedFromChequeId?: string;
  replacedByChequeId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChequeInput {
  chequeNumber: string;
  bankAccountId: string;
  payeeName: string;
  amount: number;
  issueDate: string;
  chequeDate: string;
  status: ChequeStatus;
  notes: string;
  photoDataUrl?: string;
  photoName?: string;
  clearedDate?: string;
  bounceReason?: string;
  bounceDate?: string;
  reissuedFromChequeId?: string;
}

export interface LedgerData {
  bankAccounts: BankAccount[];
  cheques: ChequeRecord[];
}

export interface LedgerBackupPayload {
  app: 'VyaparCheque';
  version: 1;
  exportedAt: string;
  bankAccounts: BankAccount[];
  cheques: ChequeRecord[];
}

export interface ChequeFilterState {
  search: string;
  status: ChequeStatus | 'all';
  bankAccountId: string | 'all';
  dateFrom: string;
  dateTo: string;
  expiringSoonOnly: boolean;
  overdueOnly: boolean;
}

export type TimingCategory = 'overdue' | 'due_today' | 'post_dated' | 'settled';

export type ValidityState = 'not_due' | 'fresh' | 'watch' | 'expiring_soon' | 'expired';

export interface KpiSummary {
  dueTodayAmount: number;
  dueTodayCount: number;
  next7DaysAmount: number;
  next7DaysCount: number;
  overdueAmount: number;
  overdueCount: number;
  clearedThisMonthAmount: number;
  clearedThisMonthCount: number;
  bouncedAmount: number;
  bouncedCount: number;
  expiringSoonCount: number;
  expiredPendingCount: number;
}

export interface AccountCoverage {
  account: BankAccount;
  threeDayCommitment: number;
  threeDayCount: number;
  threeDayVariance: number; // positive = surplus, negative = shortfall
  sevenDayCommitment: number;
  sevenDayCount: number;
  sevenDayVariance: number;
  overdueCommitment: number;
  overdueCount: number;
}

export interface TotalCoverageSummary {
  totalBalance: number;
  threeDayCommitment: number;
  threeDayCount: number;
  threeDayVariance: number;
  sevenDayCommitment: number;
  sevenDayCount: number;
  sevenDayVariance: number;
  overdueCommitment: number;
  overdueCount: number;
  accounts: AccountCoverage[];
}

export interface DailyPayoutSlot {
  date: string; // YYYY-MM-DD
  totalAmount: number;
  pendingAmount: number;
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
  monthKey: string; // YYYY-MM
  monthLabel: string; // e.g. Dec 2026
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
