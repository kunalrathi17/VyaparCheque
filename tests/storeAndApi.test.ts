import assert from 'node:assert/strict';
import test from 'node:test';
import * as chequesApi from '../api/cheques.js';
import * as ledgerApi from '../api/ledger.js';
import {
  ApiError,
  createChequeStore,
  validateLedgerResponse,
} from '../src/services/chequeStore.js';
import type { ChequeRecord, LedgerSummary } from '../src/types/cheque.js';
import { computeBankCoverage, computeKpiSummary, formatINR } from '../src/utils/cashflow.js';

function makeCheque(i: number, overrides: Partial<ChequeRecord> = {}): ChequeRecord {
  return {
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    chequeNumber: String(100000 + i).slice(-6),
    payeeName: `Vendor ${i}`,
    amount: 100,
    issueDate: '2027-01-01',
    chequeDate: '2027-01-01',
    status: 'pending',
    notes: '',
    createdAt: '2027-01-01T09:00:00.000Z',
    updatedAt: '2027-01-01T09:00:00.000Z',
    ...overrides,
  };
}

test('T26: runtime validator rejects malformed 200 JSON payloads instead of defaulting to zero', async () => {
  assert.throws(() => validateLedgerResponse({}), /Malformed ledger payload/);
  assert.throws(() => validateLedgerResponse(null), /Malformed ledger response/);
  assert.throws(
    () => validateLedgerResponse({ bankBalance: 1000, cheques: [{ bad: true }] }),
    /Malformed cheque fields/
  );

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({}), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

  try {
    const store = createChequeStore('user-1');
    await assert.rejects(() => store.loadLedger(), /Malformed ledger payload/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('T25 & S01: 503 API error throws clean error without returning empty ledger', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: 'Database unavailable' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });

  try {
    const store = createChequeStore('user-1');
    await assert.rejects(
      () => store.loadLedger(),
      (err: unknown) => err instanceof ApiError && err.status === 503 && err.message === 'Database unavailable'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('T32 & S04: 1,001-row cap simulation computes complete server-aggregated shortfall even from page 1', () => {
  // Newest 1,000 rows loaded in client page are ₹100 each due today (total ₹1,00,000)
  const firstPage = Array.from({ length: 1000 }, (_, idx) =>
    makeCheque(idx + 1, { amount: 100, chequeDate: '2027-01-15' })
  );

  // Server summary aggregates all 1,001 rows including the unpaged ₹15,000 overdue cheque
  const serverSummary: LedgerSummary = {
    totalActiveCount: 1001,
    pendingCount: 1001,
    pendingPaise: '11500000', // ₹1,15,000
    overdueCount: 1,
    overduePaise: '1500000', // ₹15,000
    dueTodayCount: 1000,
    dueTodayPaise: '10000000', // ₹1,00,000
    clearedMonthCount: 0,
    clearedMonthPaise: '0',
    bouncedCount: 0,
    bouncedPaise: '0',
    cancelledCount: 0,
    cancelledPaise: '0',
    selectedDayOnlyCount: 1000,
    selectedDayOnlyPaise: '10000000',
    dayPlusOverdueCount: 1001,
    dayPlusOverduePaise: '11500000',
    throughDateCount: 1001,
    throughDatePaise: '11500000',
    payoutWindow: [{ date: '2027-01-15', count: 1000, amountPaise: '10000000' }],
    snapshotAt: '2027-01-15T10:00:00.000Z',
  };

  const kpi = computeKpiSummary(firstPage, '2027-01-15', serverSummary);
  assert.equal(kpi.isServerAggregated, true);
  assert.equal(kpi.pendingAmount, 115000);
  assert.equal(kpi.overdueAmount, 15000);

  const coverage = computeBankCoverage(
    110000,
    firstPage,
    '2027-01-15',
    '2027-01-15',
    serverSummary
  );
  // Balance ₹1,10,000 vs ₹1,15,000 total => -₹5,000 shortfall (NOT +₹10,000 surplus)
  assert.equal(coverage.balanceAfterCheques, -5000);
  assert.equal(coverage.varianceStatus, 'shortfall');
});

test('T27, T28, T30 & S08: store preserves conflict details, partial bulk counts, and operationId payload', async () => {
  const originalFetch = globalThis.fetch;
  const sampleCheque = makeCheque(1, { status: 'cleared', clearedDate: '2027-01-01' });

  // Case 1: 409 Conflict with latest server row
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        error: 'This cheque was updated elsewhere.',
        code: 'CONFLICT',
        latest: sampleCheque,
      }),
      { status: 409, headers: { 'Content-Type': 'application/json' } }
    );

  try {
    const store = createChequeStore('user-1');
    await assert.rejects(
      () =>
        store.saveCheque(
          {
            chequeNumber: '100001',
            payeeName: 'Vendor 1',
            amount: 100,
            issueDate: '2027-01-01',
            chequeDate: '2027-01-01',
            status: 'pending',
            notes: 'stale edit',
          },
          sampleCheque.id,
          { expectedUpdatedAt: '2026-12-31T00:00:00.000Z' }
        ),
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 409 &&
        err.code === 'CONFLICT' &&
        err.latest?.status === 'cleared'
    );

    // Case 2: Partial bulk update returns updatedIds + conflictedIds cleanly
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          updatedIds: [sampleCheque.id],
          updatedCheques: [sampleCheque],
          conflicted: [{ id: '00000000-0000-4000-8000-000000000002', reason: 'not_pending' }],
          conflictedIds: ['00000000-0000-4000-8000-000000000002'],
          skippedIds: [],
          updatedBankBalance: null,
          balanceConfirmedAt: null,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    const bulk = await store.updateChequesBulk(
      [
        { id: sampleCheque.id, expectedUpdatedAt: sampleCheque.updatedAt },
        { id: '00000000-0000-4000-8000-000000000002', expectedUpdatedAt: sampleCheque.updatedAt },
      ],
      { status: 'cleared', clearedDate: '2027-01-01' }
    );
    assert.deepEqual(bulk.updatedIds, [sampleCheque.id]);
    assert.deepEqual(bulk.conflictedIds, ['00000000-0000-4000-8000-000000000002']);

    // Case 3: S08 idempotent replay flag propagates to caller
    globalThis.fetch = async (_url, init) => {
      const sent = JSON.parse(String(init?.body ?? '{}')) as { operationId?: string };
      assert.equal(sent.operationId, '11111111-1111-4111-8111-111111111111');
      return new Response(
        JSON.stringify({
          cheque: sampleCheque,
          idempotentReplay: true,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const replayed = await store.saveCheque(
      {
        chequeNumber: '100001',
        payeeName: 'Vendor 1',
        amount: 100,
        issueDate: '2027-01-01',
        chequeDate: '2027-01-01',
        status: 'pending',
        notes: '',
        operationId: '11111111-1111-4111-8111-111111111111',
      },
      undefined,
      { operationId: '11111111-1111-4111-8111-111111111111' }
    );
    assert.equal(replayed.idempotentReplay, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Node ESM API handlers export expected HTTP methods & cached formatter matches slow reference on mixed inputs', () => {
  assert.equal(typeof ledgerApi.GET, 'function');
  assert.equal(typeof ledgerApi.PATCH, 'function');
  assert.equal(typeof chequesApi.GET, 'function');
  assert.equal(typeof chequesApi.POST, 'function');
  assert.equal(typeof chequesApi.PATCH, 'function');
  assert.equal(typeof chequesApi.DELETE, 'function');

  // Verify cached two-formatter implementation matches reference behavior across 2,500 mixed values
  const samples = [0, -0, 0.01, 10.5, 1000, 123456.78, 999999999999.99, -54321.1];
  for (let i = 0; i < 2500; i += 1) {
    const val = i < samples.length ? samples[i] : Number(((i * 137.31) % 1000000).toFixed(i % 3 === 0 ? 0 : 2));
    const hasPaise = Math.round(Math.abs(val) * 100) % 100 !== 0;
    const ref =
      Math.round(Math.abs(val) * 100) === 0
        ? '₹0'
        : new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: hasPaise ? 2 : 0,
            maximumFractionDigits: 2,
          }).format(val);
    assert.equal(formatINR(val), ref);
  }
});
