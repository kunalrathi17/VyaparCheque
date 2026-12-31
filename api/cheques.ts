import type { Database } from '../server/databaseTypes.js';
import {
  VALID_STATUSES,
  createApiContext,
  fetchUserCheques,
  getTodayISO,
  mapRowToCheque,
  parseJsonBody,
  requireAuthenticatedUser,
  type ChequeInputDto,
  type ChequeRecordDto,
  type ChequeStatusDto,
} from '../server/supabaseServer.js';

type ChequeInsert = Database['public']['Tables']['cheques']['Insert'];
type ChequeUpdate = Database['public']['Tables']['cheques']['Update'];

interface SaveChequeBody {
  input?: ChequeInputDto;
  existingId?: string;
}

interface BulkPatchBody {
  ids?: string[];
  patch?: Partial<ChequeRecordDto>;
}

interface DeleteChequeBody {
  id?: string;
}

export async function POST(request: Request) {
  try {
    const ctx = createApiContext(request);
    const auth = await requireAuthenticatedUser(ctx);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await parseJsonBody<SaveChequeBody>(request);
    const input = body?.input;
    if (!input || typeof input !== 'object') {
      return ctx.json({ error: 'Cheque details are required.' }, 400);
    }

    const sanitizedChequeNumber =
      typeof input.chequeNumber === 'string' ? input.chequeNumber.trim() : '';
    const sanitizedPayee =
      typeof input.payeeName === 'string' ? input.payeeName.trim() : '';
    const sanitizedAmount = Math.round(Number(input.amount) * 100) / 100;
    const status = VALID_STATUSES.has(input.status) ? input.status : 'pending';

    if (!/^\d{6}$/.test(sanitizedChequeNumber)) {
      return ctx.json({ error: 'Cheque number must be exactly 6 digits.' }, 400);
    }
    if (!sanitizedPayee) {
      return ctx.json({ error: 'Payee name is required.' }, 400);
    }
    if (!Number.isFinite(sanitizedAmount) || sanitizedAmount <= 0) {
      return ctx.json({ error: 'Amount must be greater than ₹0.' }, 400);
    }

    const clearedDate = status === 'cleared' ? input.clearedDate || getTodayISO() : null;
    const bounceReason =
      status === 'bounced' ? input.bounceReason?.trim() || null : null;
    const bounceDate = status === 'bounced' ? input.bounceDate || getTodayISO() : null;
    const notes = typeof input.notes === 'string' ? input.notes.trim() : '';

    if (typeof body?.existingId === 'string' && body.existingId.trim()) {
      const updatePayload: ChequeUpdate = {
        cheque_number: sanitizedChequeNumber,
        payee_name: sanitizedPayee,
        amount: sanitizedAmount,
        issue_date: input.issueDate,
        cheque_date: input.chequeDate,
        status,
        notes,
        photo_data_url: input.photoDataUrl ?? null,
        photo_name: input.photoName ?? null,
        cleared_date: clearedDate,
        bounce_reason: bounceReason,
        bounce_date: bounceDate,
      };

      const { data, error } = await ctx.supabase
        .from('cheques')
        .update(updatePayload)
        .eq('id', body.existingId)
        .eq('user_id', auth.user.id)
        .select('*')
        .single();

      if (error) {
        return ctx.json({ error: error.message || 'Could not update cheque.' }, 400);
      }
      return ctx.json({ cheque: mapRowToCheque(data) });
    }

    const insertPayload: ChequeInsert = {
      user_id: auth.user.id,
      cheque_number: sanitizedChequeNumber,
      payee_name: sanitizedPayee,
      amount: sanitizedAmount,
      issue_date: input.issueDate,
      cheque_date: input.chequeDate,
      status,
      notes,
      photo_data_url: input.photoDataUrl ?? null,
      photo_name: input.photoName ?? null,
      cleared_date: clearedDate,
      bounce_reason: bounceReason,
      bounce_date: bounceDate,
    };

    const { data, error } = await ctx.supabase
      .from('cheques')
      .insert(insertPayload)
      .select('*')
      .single();

    if (error) {
      return ctx.json({ error: error.message || 'Could not record cheque.' }, 400);
    }
    return ctx.json({ cheque: mapRowToCheque(data) });
  } catch (err) {
    console.error('Save cheque failed:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'Could not save cheque.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = createApiContext(request);
    const auth = await requireAuthenticatedUser(ctx);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await parseJsonBody<BulkPatchBody>(request);
    const ids = Array.isArray(body?.ids) ? body.ids.filter((x) => typeof x === 'string') : [];
    const patch = body?.patch ?? {};

    if (ids.length > 0) {
      const dbPatch: ChequeUpdate = {};
      if (patch.status !== undefined && VALID_STATUSES.has(patch.status as ChequeStatusDto)) {
        dbPatch.status = patch.status;
      }
      if ('clearedDate' in patch) dbPatch.cleared_date = patch.clearedDate ?? null;
      if ('bounceReason' in patch) dbPatch.bounce_reason = patch.bounceReason ?? null;
      if ('bounceDate' in patch) dbPatch.bounce_date = patch.bounceDate ?? null;
      if (typeof patch.payeeName === 'string') dbPatch.payee_name = patch.payeeName.trim();
      if (typeof patch.chequeNumber === 'string') dbPatch.cheque_number = patch.chequeNumber.trim();
      if (typeof patch.amount === 'number') dbPatch.amount = patch.amount;
      if (typeof patch.issueDate === 'string') dbPatch.issue_date = patch.issueDate;
      if (typeof patch.chequeDate === 'string') dbPatch.cheque_date = patch.chequeDate;
      if (typeof patch.notes === 'string') dbPatch.notes = patch.notes;

      const { error } = await ctx.supabase
        .from('cheques')
        .update(dbPatch)
        .in('id', ids)
        .eq('user_id', auth.user.id);

      if (error) {
        return ctx.json({ error: error.message || 'Could not update selected cheques.' }, 400);
      }
    }

    const cheques = await fetchUserCheques(ctx, auth.user.id);
    return ctx.json({ cheques });
  } catch (err) {
    console.error('Bulk update failed:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'Could not update cheques.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = createApiContext(request);
    const auth = await requireAuthenticatedUser(ctx);
    if (auth.errorResponse) return auth.errorResponse;

    const url = new URL(request.url);
    let id = url.searchParams.get('id')?.trim() ?? '';
    if (!id) {
      const body = await parseJsonBody<DeleteChequeBody>(request);
      if (typeof body?.id === 'string') {
        id = body.id.trim();
      }
    }

    if (!id) {
      return ctx.json({ error: 'Cheque ID is required.' }, 400);
    }

    const { error } = await ctx.supabase
      .from('cheques')
      .delete()
      .eq('id', id)
      .eq('user_id', auth.user.id);

    if (error) {
      return ctx.json({ error: error.message || 'Could not delete cheque.' }, 400);
    }

    return ctx.json({ ok: true });
  } catch (err) {
    console.error('Delete cheque failed:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'Could not delete cheque.' },
      { status: 500 }
    );
  }
}
