import type { ChequeRecord, LedgerData } from '../types/cheque';
import { addDaysISO, getTodayISO } from '../utils/cashflow';

function safeDateInCurrentMonth(todayISO: string, daysAgo: number): string {
  const candidate = addDaysISO(todayISO, -daysAgo);
  if (candidate.slice(0, 7) === todayISO.slice(0, 7)) {
    return candidate;
  }
  return `${todayISO.slice(0, 7)}-01`;
}

export function buildTestLedgerData(referenceTodayISO = getTodayISO()): LedgerData {
  const nowStamp = new Date().toISOString();
  const today = referenceTodayISO;
  const bankBalance = 250000;

  const cheques: ChequeRecord[] = [
    {
      id: 'test-chq-01',
      chequeNumber: '418198',
      payeeName: 'Mahavir Steel Traders',
      amount: 42800,
      issueDate: addDaysISO(today, -14),
      chequeDate: addDaysISO(today, -4),
      status: 'pending',
      notes: 'INV-MST/407 — Angle & GI channels',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
    {
      id: 'test-chq-02',
      chequeNumber: '418199',
      payeeName: 'Kaveri Paper Mills',
      amount: 31500,
      issueDate: addDaysISO(today, -12),
      chequeDate: addDaysISO(today, -2),
      status: 'pending',
      notes: 'Balance settlement bill #318',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
    {
      id: 'test-chq-03',
      chequeNumber: '418200',
      payeeName: 'Sharma Electricals & Hardware',
      amount: 38000,
      issueDate: addDaysISO(today, -10),
      chequeDate: addDaysISO(today, -5),
      status: 'bounced',
      bounceDate: addDaysISO(today, -3),
      bounceReason: 'Insufficient Funds',
      notes: 'Godown switchgear & wiring bill',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
    {
      id: 'test-chq-04',
      chequeNumber: '418201',
      payeeName: 'Shri Ganesh Textiles',
      amount: 145000,
      issueDate: addDaysISO(today, -9),
      chequeDate: safeDateInCurrentMonth(today, 4),
      clearedDate: safeDateInCurrentMonth(today, 3),
      status: 'cleared',
      notes: 'INV-2026/812 — Poplin fabric lot',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
    {
      id: 'test-chq-05',
      chequeNumber: '418202',
      payeeName: 'Bharat Packaging Co.',
      amount: 52400,
      issueDate: addDaysISO(today, -6),
      chequeDate: safeDateInCurrentMonth(today, 2),
      clearedDate: safeDateInCurrentMonth(today, 1),
      status: 'cleared',
      notes: 'Corrugated cartons & tape rolls',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
    {
      id: 'test-chq-06',
      chequeNumber: '418203',
      payeeName: 'Shri Ganesh Textiles',
      amount: 112500,
      issueDate: addDaysISO(today, -5),
      chequeDate: today,
      status: 'pending',
      notes: 'INV-2026/884 — Cotton grey fabric lot',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
    {
      id: 'test-chq-07',
      chequeNumber: '418204',
      payeeName: 'Patel Logistics & Transport',
      amount: 48500,
      issueDate: addDaysISO(today, -4),
      chequeDate: today,
      status: 'pending',
      notes: 'Freight billing — Surat dispatch',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
    {
      id: 'test-chq-08',
      chequeNumber: '418205',
      payeeName: 'Bharat Packaging Co.',
      amount: 64200,
      issueDate: addDaysISO(today, -3),
      chequeDate: addDaysISO(today, 2),
      status: 'pending',
      notes: 'INV-BPC/1192 — 5-ply cartons',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
    {
      id: 'test-chq-09',
      chequeNumber: '418206',
      payeeName: 'Kaveri Paper Mills',
      amount: 185000,
      issueDate: addDaysISO(today, -2),
      chequeDate: addDaysISO(today, 4),
      status: 'pending',
      notes: 'Kraft reel batch #44A',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
    {
      id: 'test-chq-10',
      chequeNumber: '418207',
      payeeName: 'Surya Agro Commodities',
      amount: 54000,
      issueDate: addDaysISO(today, -1),
      chequeDate: addDaysISO(today, 6),
      status: 'pending',
      notes: 'Starch & sizing powder bulk order',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
  ];

  return { bankBalance, cheques };
}
