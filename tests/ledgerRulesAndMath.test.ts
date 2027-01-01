import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_CURRENCY_AMOUNT,
  getCoverageVarianceStatus,
  isReversedDateRange,
  isValidChequeNumber,
  isValidIsoDate,
  normalizeStatusFields,
  paiseToRupeesNumber,
  parseCurrencyToPaise,
  parseISODateParts,
} from '../shared/ledgerRules.js';
import type { ChequeRecord } from '../src/types/cheque.js';
import {
  computeBankCoverage,
  computeKpiSummary,
  computeMonthlyReport,
  computePartyLedgers,
  filterCheques,
  formatINR,
  formatPaiseINR,
  formatSignedPaiseVarianceINR,
  generateChequesCSV,
} from '../src/utils/cashflow.js';

function makeCheque(overrides: Partial<ChequeRecord>): ChequeRecord {
  return {
    id: overrides.id ?? '00000000-0000-4000-8000-000000000001',
    chequeNumber: overrides.chequeNumber ?? '000101',
    payeeName: overrides.payeeName ?? 'Lotus Paper',
    amount: overrides.amount ?? 1000,
    issueDate: overrides.issueDate ?? '2027-01-01',
    chequeDate: overrides.chequeDate ?? '2027-01-01',
    status: overrides.status ?? 'pending',
    notes: overrides.notes ?? '',
    createdAt: overrides.createdAt ?? '2027-01-01T09:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2027-01-01T09:00:00.000Z',
    ...overrides,
  };
}

test('T22: exact paise coverage math yields zero residual and exact variance state', () => {
  const c1 = makeCheque({ id: '1', amount: 12000.1, chequeDate: '2027-01-01' });
  const c2 = makeCheque({ id: '2', amount: 12000.2, chequeDate: '2027-01-01' });
  const coverage = computeBankCoverage(24000.3, [c1, c2], '2027-01-01', '2027-01-01');

  assert.equal(coverage.balanceAfterChequesPaise, 0n);
  assert.equal(coverage.balanceAfterCheques, 0);
  assert.equal(coverage.varianceStatus, 'exact');
  assert.equal(formatPaiseINR(coverage.balanceAfterChequesPaise), '₹0');
  assert.equal(formatSignedPaiseVarianceINR(coverage.balanceAfterChequesPaise), '₹0');
  assert.equal(formatINR(-0.00000000000364), '₹0');
});

test('S09: 10,000 exact-funding paise pairings produce zero false shortfalls or surpluses', () => {
  let exactCount = 0;
  for (let p1 = 0; p1 < 100; p1 += 1) {
    for (let p2 = 0; p2 < 100; p2 += 1) {
      const a1Paise = 1_200_000n + BigInt(p1);
      const a2Paise = 1_200_000n + BigInt(p2);
      const totalPaise = a1Paise + a2Paise;

      const coverage = computeBankCoverage(
        paiseToRupeesNumber(totalPaise),
        [
          makeCheque({ id: 'a', amount: paiseToRupeesNumber(a1Paise), chequeDate: '2027-01-01' }),
          makeCheque({ id: 'b', amount: paiseToRupeesNumber(a2Paise), chequeDate: '2027-01-01' }),
        ],
        '2027-01-01',
        '2027-01-01'
      );

      assert.equal(coverage.balanceAfterChequesPaise, 0n);
      assert.equal(getCoverageVarianceStatus(coverage.balanceAfterChequesPaise), 'exact');
      exactCount += 1;
    }
  }
  assert.equal(exactCount, 10_000);
});

test('T23: client & server share strict UTC calendar validation', () => {
  assert.equal(parseISODateParts('2027-02-29'), null);
  assert.equal(isValidIsoDate('2027-02-29'), false);
  assert.equal(parseISODateParts('2026-04-31'), null);
  assert.equal(parseISODateParts('1900-02-29'), null);

  assert.deepEqual(parseISODateParts('2028-02-29'), { year: 2028, month: 2, day: 29 });
  assert.equal(isValidIsoDate('2024-02-29'), true);
});

test('T24: currency ceiling matches PostgreSQL numeric(14,2)', () => {
  assert.equal(MAX_CURRENCY_AMOUNT, 999_999_999_999.99);
  assert.equal(parseCurrencyToPaise('999999999999.99'), 99_999_999_999_999n);
  assert.equal(parseCurrencyToPaise('1000000000000'), null);
  assert.equal(parseCurrencyToPaise(1_000_000_000_000), null);
  assert.equal(parseCurrencyToPaise('0', { allowZero: false }), null);
  assert.equal(parseCurrencyToPaise('0', { allowZero: true }), 0n);
  assert.equal(isValidChequeNumber('000101'), true);
  assert.equal(isValidChequeNumber('12345'), false);
});

test('T29 unit rule: normalizeStatusFields always strips stale metadata across transitions', () => {
  const bounced = normalizeStatusFields({
    status: 'bounced',
    bounceDate: '2027-01-01',
    bounceReason: 'Insufficient Funds',
    clearedDate: '2027-01-01',
  });
  assert.equal(bounced.ok, true);
  if (bounced.ok) {
    assert.equal(bounced.value.clearedDate, null);
    assert.equal(bounced.value.bounceDate, '2027-01-01');
    assert.equal(bounced.value.bounceReason, 'Insufficient Funds');
  }

  const cleared = normalizeStatusFields({
    status: 'cleared',
    clearedDate: '2027-01-02',
    bounceDate: '2027-01-01',
    bounceReason: 'Old bounce reason',
  });
  assert.equal(cleared.ok, true);
  if (cleared.ok) {
    assert.equal(cleared.value.clearedDate, '2027-01-02');
    assert.equal(cleared.value.bounceDate, null);
    assert.equal(cleared.value.bounceReason, null);
  }
});

test('S06: Day + overdue vs cumulative Through date calculations stay distinct', () => {
  const dueToday = makeCheque({ id: 'today', amount: 6000, chequeDate: '2027-01-01' });
  const dueTomorrow = makeCheque({ id: 'tomorrow', amount: 5000, chequeDate: '2027-01-02' });

  const coverageForTomorrow = computeBankCoverage(
    10000,
    [dueToday, dueTomorrow],
    '2027-01-01',
    '2027-01-02'
  );

  // Day + overdue on 02 Jan checks only 02 Jan + overdue before 01 Jan -> ₹10k - ₹5k = +₹5k
  assert.equal(coverageForTomorrow.balanceAfterCheques, 5000);
  assert.equal(coverageForTomorrow.varianceStatus, 'surplus');

  // Through 02 Jan sums both 01 Jan and 02 Jan -> ₹10k - ₹11k = -₹1k shortfall
  assert.equal(coverageForTomorrow.throughDateAmount, 11000);
  assert.equal(coverageForTomorrow.throughDateAfterBalance, -1000);
  assert.equal(coverageForTomorrow.throughDateVarianceStatus, 'shortfall');
});

test('S07 & CSV: year-boundary clearance agrees across KPI, filter, monthly report, and CSV', () => {
  const c1 = makeCheque({
    id: '1',
    chequeNumber: '000001',
    amount: 12000,
    status: 'cleared',
    issueDate: '2026-12-30',
    chequeDate: '2026-12-31',
    clearedDate: '2027-01-01',
  });
  const c2 = makeCheque({
    id: '2',
    chequeNumber: '000002',
    amount: 3000,
    status: 'cleared',
    issueDate: '2026-12-04',
    chequeDate: '2026-12-05',
    clearedDate: '2026-12-06',
  });

  const kpiJan = computeKpiSummary([c1, c2], '2027-01-15');
  assert.equal(kpiJan.clearedThisMonthAmount, 12000);
  assert.equal(kpiJan.clearedThisMonthCount, 1);

  const janCleared = filterCheques(
    [c1, c2],
    {
      search: '',
      status: 'cleared',
      dateBasis: 'clearedDate',
      dateFrom: '2027-01-01',
      dateTo: '2027-01-31',
      overdueOnly: false,
    },
    '2027-01-15'
  );
  assert.equal(janCleared.length, 1);
  assert.equal(janCleared[0].chequeNumber, '000001');

  const janChequeDate = filterCheques(
    [c1, c2],
    {
      search: '',
      status: 'cleared',
      dateBasis: 'chequeDate',
      dateFrom: '2027-01-01',
      dateTo: '2027-01-31',
      overdueOnly: false,
    },
    '2027-01-15'
  );
  assert.equal(janChequeDate.length, 0);

  const monthlyByCleared = computeMonthlyReport(janCleared, 'clearedDate');
  assert.equal(monthlyByCleared.length, 1);
  assert.equal(monthlyByCleared[0].monthKey, '2027-01');
  assert.equal(monthlyByCleared[0].clearedAmount, 12000);

  assert.equal(isReversedDateRange('2027-02-01', '2027-01-01'), true);
  assert.equal(isReversedDateRange('2027-01-01', '2027-02-01'), false);

  const formulaPayee = makeCheque({
    id: '3',
    payeeName: '=SUM(A1:A2)',
    clearedDate: undefined,
    status: 'pending',
  });
  const csv = generateChequesCSV([c1, formulaPayee], {
    includeMonthlySummary: true,
    dateBasis: 'clearedDate',
    dateFrom: '2027-01-01',
    dateTo: '2027-01-31',
    scopeLabel: 'Cleared statement',
  });
  assert.match(csv, /'=SUM\(A1:A2\)/);
  assert.match(csv, /Date Basis,Cleared Date/);
  assert.match(csv, /Unknown/);
  assert.match(csv, /Jan 2027,1,12000\.00,12000\.00/);
});

test('Core party ledgers & cached formatINR outputs remain exact', () => {
  const rows = [
    makeCheque({ id: '1', payeeName: 'Vendor A', amount: 123456.7, status: 'pending' }),
    makeCheque({ id: '2', payeeName: 'vendor a ', amount: 5000, status: 'cleared', clearedDate: '2027-01-05' }),
    makeCheque({ id: '3', payeeName: 'Vendor B', amount: 1000, status: 'cancelled' }),
  ];
  const parties = computePartyLedgers(rows);
  assert.equal(parties.length, 2);
  assert.equal(parties[0].payeeName, 'Vendor A');
  assert.equal(parties[0].pendingAmount, 123456.7);
  assert.equal(parties[0].clearedAmount, 5000);
  assert.equal(parties[1].totalIssuedAmount, 0);

  assert.equal(formatINR(123456789.9), '₹12,34,56,789.90');
  assert.equal(formatINR(1000), '₹1,000');
  assert.equal(formatINR(0), '₹0');
});
