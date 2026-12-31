export type ChequeStatus = 'pending' | 'cleared' | 'bounced' | 'cancelled';

export type AppView = 'overview' | 'pending' | 'cleared' | 'parties' | 'reports';

export interface ChequeRecord {
  id: string;
  chequeNumber: string;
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
  clearedDate?: string;
  bounceReason?: string;
  bounceDate?: string;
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

export interface LedgerData {
  bankBalance: number;
  cheques: ChequeRecord[];
  profile?: UserAccountProfile;
}

export interface LedgerBackupPayload {
  app: 'VyaparCheque';
  version: 2;
  exportedAt: string;
  bankBalance: number;
  cheques: ChequeRecord[];
}

export interface ChequeFilterState {
  search: string;
  status: ChequeStatus | 'all';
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
}

export interface BankCoverageSummary {
  selectedDate: string;
  currentBalance: number;
  scheduledForDayAmount: number;
  scheduledForDayCount: number;
  overdueAmount: number;
  overdueCount: number;
  chequesGivenAmount: number;
  chequesGivenCount: number;
  balanceAfterCheques: number;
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
