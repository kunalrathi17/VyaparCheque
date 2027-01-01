import type { Database } from '../server/databaseTypes.js';
import {
  DEFAULT_LEDGER_PAGE_SIZE,
  MAX_LEDGER_PAGE_SIZE,
  paiseToRupeesNumber,
  parseCurrencyToPaise,
} from '../shared/ledgerRules.js';
import {
  createApiContext,
  ensureUserProfile,
  fetchLedgerSummary,
  fetchUserChequesPage,
  getTodayISO,
  isValidIsoDate,
  isValidIsoTimestamp,
  isValidUuid,
  parseJsonBody,
  requireAuthenticatedUser,
} from '../server/supabaseServer.js';

type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

interface LedgerPatchBody {
  bankBalance?: unknown;
  confirmBalance?: unknown;
  balancePromptDate?: unknown;
  fullName?: unknown;
  businessName?: unknown;
}

export async function GET(request: Request) {
  try {
    const ctx = createApiContext(request);
    const auth = await requireAuthenticatedUser(ctx);
    if (auth.errorResponse) return auth.errorResponse;

    const searchParams = new URL(request.url).searchParams;
    const rawToday = searchParams.get('today')?.trim();
    const rawSelectedDate = searchParams.get('selectedDate')?.trim();
    const rawLimit = searchParams.get('limit')?.trim();
    const cursorCreatedAt = searchParams.get('cursorCreatedAt')?.trim();
    const cursorId = searchParams.get('cursorId')?.trim();
    const snapshotAt = searchParams.get('snapshotAt')?.trim();

    if (rawToday && !isValidIsoDate(rawToday)) {
      return ctx.json({ error: 'Invalid today date parameter.' }, 400);
    }
    if (rawSelectedDate && !isValidIsoDate(rawSelectedDate)) {
      return ctx.json({ error: 'Invalid selectedDate parameter.' }, 400);
    }
    if ((cursorCreatedAt && !cursorId) || (!cursorCreatedAt && cursorId)) {
      return ctx.json({ error: 'Both cursorCreatedAt and cursorId are required for pagination.' }, 400);
    }
    if (cursorCreatedAt && !isValidIsoTimestamp(cursorCreatedAt)) {
      return ctx.json({ error: 'Invalid cursorCreatedAt timestamp.' }, 400);
    }
    if (cursorId && !isValidUuid(cursorId)) {
      return ctx.json({ error: 'Invalid cursorId.' }, 400);
    }
    if (snapshotAt && !isValidIsoTimestamp(snapshotAt)) {
      return ctx.json({ error: 'Invalid snapshotAt timestamp.' }, 400);
    }

    const parsedLimit = rawLimit ? Number(rawLimit) : DEFAULT_LEDGER_PAGE_SIZE;
    if (
      rawLimit &&
      (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > MAX_LEDGER_PAGE_SIZE)
    ) {
      return ctx.json(
        { error: `Page limit must be an integer between 1 and ${MAX_LEDGER_PAGE_SIZE}.` },
        400
      );
    }

    const todayISO = rawToday || getTodayISO();
    const selectedDateISO = rawSelectedDate || todayISO;

    const [profileResult, summary, pageResult] = await Promise.all([
      ensureUserProfile(ctx, auth.user.id),
      fetchLedgerSummary(ctx, todayISO, selectedDateISO),
      fetchUserChequesPage(ctx, auth.user.id, {
        cursorCreatedAt,
        cursorId,
        limit: parsedLimit,
        snapshotAt,
      }),
    ]);

    return ctx.json({
      bankBalance: profileResult.bankBalance,
      balanceConfirmedAt: profileResult.balanceConfirmedAt,
      lastBalancePromptDate: profileResult.lastBalancePromptDate,
      profile: profileResult.profile,
      cheques: pageResult.cheques,
      summary,
      pagination: {
        hasMore: pageResult.hasMore,
        nextCursor: pageResult.nextCursor,
        pageSize: pageResult.pageSize,
        totalActiveCount: summary.totalActiveCount,
        loadedCount: pageResult.cheques.length,
        isComplete: !pageResult.hasMore && pageResult.cheques.length >= summary.totalActiveCount,
        snapshotAt: snapshotAt || summary.snapshotAt,
      },
    });
  } catch (err) {
    console.error('Ledger load failed:', err);
    return Response.json(
      { error: 'Failed to load ledger.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = createApiContext(request);
    const auth = await requireAuthenticatedUser(ctx);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await parseJsonBody<LedgerPatchBody>(request);
    const updatePayload: ProfileUpdate = {};

    if (body?.bankBalance !== undefined) {
      const paise =
        typeof body.bankBalance === 'number' || typeof body.bankBalance === 'string'
          ? parseCurrencyToPaise(body.bankBalance, { allowZero: true })
          : null;
      if (paise === null) {
        return ctx.json(
          { error: 'Bank balance must be between ₹0 and ₹99,999,999,999.99.' },
          400
        );
      }
      updatePayload.bank_balance = paiseToRupeesNumber(paise);
      updatePayload.balance_confirmed_at = new Date().toISOString();
    } else if (body?.confirmBalance === true) {
      updatePayload.balance_confirmed_at = new Date().toISOString();
    }

    if (body?.balancePromptDate !== undefined) {
      if (!isValidIsoDate(body.balancePromptDate)) {
        return ctx.json({ error: 'Invalid prompt date.' }, 400);
      }
      updatePayload.balance_prompt_date = body.balancePromptDate.trim();
    }

    if (body?.fullName !== undefined) {
      if (typeof body.fullName !== 'string') {
        return ctx.json({ error: 'Full name must be text.' }, 400);
      }
      updatePayload.full_name = body.fullName.trim().slice(0, 120);
    }

    if (body?.businessName !== undefined) {
      if (typeof body.businessName !== 'string') {
        return ctx.json({ error: 'Business name must be text.' }, 400);
      }
      updatePayload.business_name = body.businessName.trim().slice(0, 160);
    }

    if (
      updatePayload.bank_balance === undefined &&
      updatePayload.balance_confirmed_at === undefined &&
      updatePayload.balance_prompt_date === undefined &&
      updatePayload.full_name === undefined &&
      updatePayload.business_name === undefined
    ) {
      return ctx.json({ error: 'No profile or balance updates provided.' }, 400);
    }

    await ensureUserProfile(ctx, auth.user.id);

    const { data, error } = await ctx.supabase
      .from('profiles')
      .update(updatePayload)
      .eq('id', auth.user.id)
      .select('bank_balance, balance_confirmed_at, balance_prompt_date, full_name, business_name')
      .single();

    if (error) {
      console.error('Ledger profile update error:', error);
      return ctx.json({ error: 'Could not update ledger profile.' }, 400);
    }

    return ctx.json({
      bankBalance: Number(data.bank_balance ?? 0),
      balanceConfirmedAt: data.balance_confirmed_at ?? null,
      lastBalancePromptDate: data.balance_prompt_date ?? null,
      profile: {
        fullName: data.full_name ?? '',
        businessName: data.business_name ?? '',
      },
    });
  } catch (err) {
    console.error('Ledger update failed:', err);
    return Response.json(
      { error: 'Could not update ledger profile.' },
      { status: 500 }
    );
  }
}
