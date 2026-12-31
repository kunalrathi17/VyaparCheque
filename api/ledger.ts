import type { Database } from '../server/databaseTypes.js';
import {
  VALID_STATUSES,
  createApiContext,
  ensureUserProfile,
  fetchUserCheques,
  getTodayISO,
  parseJsonBody,
  requireAuthenticatedUser,
  type ChequeRecordDto,
  type ChequeStatusDto,
} from '../server/supabaseServer.js';

type ChequeInsert = Database['public']['Tables']['cheques']['Insert'];

interface BalancePatchBody {
  bankBalance?: unknown;
}

interface LedgerPostBody {
  action?: 'clear' | 'import';
  rawJson?: string;
}

function isValidBalance(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isValidChequeRecord(item: unknown): item is ChequeRecordDto {
  if (!item || typeof item !== 'object') return false;
  const c = item as Record<string, unknown>;
  return (
    typeof c.chequeNumber === 'string' &&
    /^\d{6}$/.test(c.chequeNumber.trim()) &&
    typeof c.payeeName === 'string' &&
    c.payeeName.trim().length > 0 &&
    typeof c.amount === 'number' &&
    Number.isFinite(c.amount) &&
    c.amount > 0 &&
    typeof c.issueDate === 'string' &&
    typeof c.chequeDate === 'string' &&
    typeof c.status === 'string' &&
    VALID_STATUSES.has(c.status as ChequeStatusDto) &&
    typeof c.notes === 'string'
  );
}

function extractLegacyAccountsBalance(rawAccounts: unknown): number | null {
  if (!Array.isArray(rawAccounts) || rawAccounts.length === 0) return null;
  let total = 0;
  for (const item of rawAccounts) {
    if (!item || typeof item !== 'object') return null;
    const bal = (item as Record<string, unknown>).currentBalance;
    if (!isValidBalance(bal)) return null;
    total += bal;
  }
  return Math.round(total * 100) / 100;
}

export async function GET(request: Request) {
  try {
    const ctx = createApiContext(request);
    const auth = await requireAuthenticatedUser(ctx);
    if (auth.errorResponse) return auth.errorResponse;

    const [{ bankBalance, profile }, cheques] = await Promise.all([
      ensureUserProfile(ctx, auth.user.id),
      fetchUserCheques(ctx, auth.user.id),
    ]);

    return ctx.json({ bankBalance, cheques, profile });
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

    const body = await parseJsonBody<BalancePatchBody>(request);
    const rawBalance = body?.bankBalance;
    if (!isValidBalance(rawBalance)) {
      return ctx.json({ error: 'Bank balance must be ₹0 or greater.' }, 400);
    }

    await ensureUserProfile(ctx, auth.user.id);
    const rounded = Math.round(rawBalance * 100) / 100;

    const { data, error } = await ctx.supabase
      .from('profiles')
      .update({ bank_balance: rounded })
      .eq('id', auth.user.id)
      .select('bank_balance')
      .single();

    if (error) {
      return ctx.json({ error: error.message || 'Could not update bank balance.' }, 400);
    }

    return ctx.json({ bankBalance: Number(data.bank_balance ?? rounded) });
  } catch (err) {
    console.error('Bank balance update failed:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'Could not update bank balance.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const ctx = createApiContext(request);
    const auth = await requireAuthenticatedUser(ctx);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await parseJsonBody<LedgerPostBody>(request);

    if (body?.action === 'clear') {
      await ensureUserProfile(ctx, auth.user.id);

      const [{ error: delError }, { error: balError }] = await Promise.all([
        ctx.supabase.from('cheques').delete().eq('user_id', auth.user.id),
        ctx.supabase
          .from('profiles')
          .update({ bank_balance: 0 })
          .eq('id', auth.user.id),
      ]);

      if (delError) {
        return ctx.json({ error: delError.message || 'Could not clear cheques.' }, 400);
      }
      if (balError) {
        return ctx.json({ error: balError.message || 'Could not reset bank balance.' }, 400);
      }

      return ctx.json({ bankBalance: 0, cheques: [] });
    }

    if (body?.action === 'import') {
      if (typeof body.rawJson !== 'string') {
        return ctx.json({ error: 'Backup JSON content is required.' }, 400);
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(body.rawJson);
      } catch {
        return ctx.json({ error: 'The selected file does not contain valid JSON.' }, 400);
      }

      if (!parsed || typeof parsed !== 'object') {
        return ctx.json({ error: 'Invalid backup format.' }, 400);
      }

      const obj = parsed as Record<string, unknown>;
      if (obj.app !== 'VyaparCheque' || (obj.version !== 1 && obj.version !== 2)) {
        return ctx.json(
          { error: 'Unrecognized backup file. Choose a VyaparCheque JSON export.' },
          400
        );
      }

      let nextBalance: number | null = null;
      if (obj.version === 2) {
        if (!isValidBalance(obj.bankBalance)) {
          return ctx.json({ error: 'Backup contains an invalid bank balance.' }, 400);
        }
        nextBalance = Math.round(obj.bankBalance * 100) / 100;
      } else {
        nextBalance = extractLegacyAccountsBalance(obj.bankAccounts);
        if (nextBalance === null) {
          return ctx.json({ error: 'Backup contains invalid or missing balance data.' }, 400);
        }
      }

      if (!Array.isArray(obj.cheques) || !obj.cheques.every(isValidChequeRecord)) {
        return ctx.json({ error: 'Backup contains invalid cheque records.' }, 400);
      }

      const profileMeta = await ensureUserProfile(ctx, auth.user.id);

      const { error: delError } = await ctx.supabase
        .from('cheques')
        .delete()
        .eq('user_id', auth.user.id);
      if (delError) {
        return ctx.json({ error: delError.message || 'Could not replace existing cheques.' }, 400);
      }

      const { error: balError } = await ctx.supabase
        .from('profiles')
        .update({ bank_balance: nextBalance })
        .eq('id', auth.user.id);
      if (balError) {
        return ctx.json({ error: balError.message || 'Could not restore bank balance.' }, 400);
      }

      if (obj.cheques.length > 0) {
        const rowsToInsert: ChequeInsert[] = obj.cheques.map((c) => {
          const status = VALID_STATUSES.has(c.status) ? c.status : 'pending';
          return {
            user_id: auth.user.id,
            cheque_number: c.chequeNumber.trim(),
            payee_name: c.payeeName.trim(),
            amount: Math.round(c.amount * 100) / 100,
            issue_date: c.issueDate,
            cheque_date: c.chequeDate,
            status,
            notes: c.notes.trim(),
            photo_data_url: c.photoDataUrl ?? null,
            photo_name: c.photoName ?? null,
            cleared_date: status === 'cleared' ? c.clearedDate ?? getTodayISO() : null,
            bounce_reason: status === 'bounced' ? c.bounceReason?.trim() ?? null : null,
            bounce_date: status === 'bounced' ? c.bounceDate ?? getTodayISO() : null,
          };
        });

        const chunkSize = 100;
        for (let i = 0; i < rowsToInsert.length; i += chunkSize) {
          const chunk = rowsToInsert.slice(i, i + chunkSize);
          const { error: insError } = await ctx.supabase.from('cheques').insert(chunk);
          if (insError) {
            return ctx.json(
              { error: insError.message || 'Could not import all cheque records.' },
              400
            );
          }
        }
      }

      const cheques = await fetchUserCheques(ctx, auth.user.id);
      return ctx.json({
        bankBalance: nextBalance,
        cheques,
        profile: profileMeta.profile,
      });
    }

    return ctx.json({ error: 'Invalid ledger action.' }, 400);
  } catch (err) {
    console.error('Ledger operation failed:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'Ledger operation failed.' },
      { status: 500 }
    );
  }
}
