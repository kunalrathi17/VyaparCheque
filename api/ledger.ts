import type { Database } from '../server/databaseTypes.js';
import {
  createApiContext,
  ensureUserProfile,
  fetchUserCheques,
  parseJsonBody,
  requireAuthenticatedUser,
} from '../server/supabaseServer.js';

type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

interface LedgerPatchBody {
  bankBalance?: unknown;
  balancePromptDate?: unknown;
}

function isValidBalance(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export async function GET(request: Request) {
  try {
    const ctx = createApiContext(request);
    const auth = await requireAuthenticatedUser(ctx);
    if (auth.errorResponse) return auth.errorResponse;

    const [{ bankBalance, lastBalancePromptDate, profile }, cheques] = await Promise.all([
      ensureUserProfile(ctx, auth.user.id),
      fetchUserCheques(ctx, auth.user.id),
    ]);

    return ctx.json({ bankBalance, lastBalancePromptDate, cheques, profile });
  } catch (err) {
    console.error('Ledger load failed:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'Failed to load ledger.' },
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
      if (!isValidBalance(body.bankBalance)) {
        return ctx.json({ error: 'Bank balance must be ₹0 or greater.' }, 400);
      }
      updatePayload.bank_balance = Math.round(body.bankBalance * 100) / 100;
    }

    if (body?.balancePromptDate !== undefined) {
      if (!isValidIsoDate(body.balancePromptDate)) {
        return ctx.json({ error: 'Invalid prompt date.' }, 400);
      }
      updatePayload.balance_prompt_date = body.balancePromptDate.trim();
    }

    if (
      updatePayload.bank_balance === undefined &&
      updatePayload.balance_prompt_date === undefined
    ) {
      return ctx.json({ error: 'Bank balance or prompt date is required.' }, 400);
    }

    await ensureUserProfile(ctx, auth.user.id);

    const { data, error } = await ctx.supabase
      .from('profiles')
      .update(updatePayload)
      .eq('id', auth.user.id)
      .select('bank_balance, balance_prompt_date')
      .single();

    if (error) {
      return ctx.json({ error: error.message || 'Could not update bank balance.' }, 400);
    }

    return ctx.json({
      bankBalance: Number(data.bank_balance ?? 0),
      lastBalancePromptDate: data.balance_prompt_date ?? null,
    });
  } catch (err) {
    console.error('Bank balance update failed:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'Could not update bank balance.' },
      { status: 500 }
    );
  }
}
