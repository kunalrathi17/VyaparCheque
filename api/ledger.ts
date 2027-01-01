import type { Database } from '../server/databaseTypes.js';
import {
  MAX_CURRENCY_AMOUNT,
  createApiContext,
  ensureUserProfile,
  fetchUserCheques,
  isValidIsoDate,
  parseJsonBody,
  requireAuthenticatedUser,
} from '../server/supabaseServer.js';

type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

interface LedgerPatchBody {
  bankBalance?: unknown;
  balancePromptDate?: unknown;
  fullName?: unknown;
  businessName?: unknown;
}

function isValidBalance(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_CURRENCY_AMOUNT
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
      .select('bank_balance, balance_prompt_date, full_name, business_name')
      .single();

    if (error) {
      console.error('Ledger profile update error:', error);
      return ctx.json({ error: 'Could not update ledger profile.' }, 400);
    }

    return ctx.json({
      bankBalance: Number(data.bank_balance ?? 0),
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
