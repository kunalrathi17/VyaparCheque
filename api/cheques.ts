import type { Database } from '../server/databaseTypes.js';
import {
  CHEQUE_LIST_COLUMNS,
  MAX_CURRENCY_AMOUNT,
  VALID_STATUSES,
  createApiContext,
  fetchUserCheques,
  getTodayISO,
  isValidIsoDate,
  isValidUuid,
  mapRowToCheque,
  parseJsonBody,
  requireAuthenticatedUser,
  type ChequeInputDto,
  type ChequeRecordDto,
  type ChequeStatusDto,
} from '../server/supabaseServer.js';

type ChequeInsert = Database['public']['Tables']['cheques']['Insert'];
type ChequeUpdate = Database['public']['Tables']['cheques']['Update'];

const MAX_PHOTO_DATA_URL_LENGTH = 450_000;
const MAX_BULK_UPDATE_IDS = 200;
const VALID_PHOTO_DATA_URL_REGEX =
  /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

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

function validatePhotoDataUrl(value: unknown): {
  valid: boolean;
  value: string | null;
  error?: string;
} {
  if (value === undefined || value === null || value === '') {
    return { valid: true, value: null };
  }
  if (typeof value !== 'string') {
    return { valid: false, value: null, error: 'Invalid cheque photo format.' };
  }
  if (value.length > MAX_PHOTO_DATA_URL_LENGTH) {
    return {
      valid: false,
      value: null,
      error: 'Cheque photo exceeds the 450 KB server size limit.',
    };
  }
  if (!VALID_PHOTO_DATA_URL_REGEX.test(value)) {
    return {
      valid: false,
      value: null,
      error: 'Cheque photo must be a valid base64 JPG, PNG, or WebP image.',
    };
  }
  return { valid: true, value };
}

function sanitizeOptionalText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

export async function GET(request: Request) {
  try {
    const ctx = createApiContext(request);
    const auth = await requireAuthenticatedUser(ctx);
    if (auth.errorResponse) return auth.errorResponse;

    const id = new URL(request.url).searchParams.get('id')?.trim() ?? '';
    if (!isValidUuid(id)) {
      return ctx.json({ error: 'Valid cheque ID is required.' }, 400);
    }

    const { data, error } = await ctx.supabase
      .from('cheques')
      .select('photo_data_url, photo_name')
      .eq('id', id)
      .eq('user_id', auth.user.id)
      .maybeSingle();

    if (error) {
      console.error('Cheque photo query error:', error);
      return ctx.json({ error: 'Could not load cheque photo.' }, 400);
    }
    if (!data) {
      return ctx.json({ error: 'Cheque not found.' }, 404);
    }

    return ctx.json({
      photoDataUrl: data.photo_data_url ?? null,
      photoName: data.photo_name ?? null,
    });
  } catch (err) {
    console.error('Load cheque photo failed:', err);
    return Response.json(
      { error: 'Could not load cheque photo.' },
      { status: 500 }
    );
  }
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
      typeof input.payeeName === 'string' ? input.payeeName.trim().slice(0, 160) : '';
    const sanitizedAmount = Math.round(Number(input.amount) * 100) / 100;
    const status = VALID_STATUSES.has(input.status) ? input.status : 'pending';

    if (!/^\d{6}$/.test(sanitizedChequeNumber)) {
      return ctx.json({ error: 'Cheque number must be exactly 6 digits.' }, 400);
    }
    if (!sanitizedPayee) {
      return ctx.json({ error: 'Payee name is required.' }, 400);
    }
    if (
      !Number.isFinite(sanitizedAmount) ||
      sanitizedAmount <= 0 ||
      sanitizedAmount > MAX_CURRENCY_AMOUNT
    ) {
      return ctx.json({ error: 'Enter a valid amount greater than ₹0.' }, 400);
    }
    if (!isValidIsoDate(input.issueDate) || !isValidIsoDate(input.chequeDate)) {
      return ctx.json({ error: 'Issue date and cheque date must be valid dates.' }, 400);
    }

    const issueDate = input.issueDate.trim();
    const chequeDate = input.chequeDate.trim();

    let clearedDate: string | null = null;
    if (status === 'cleared') {
      if (input.clearedDate !== undefined && input.clearedDate !== '') {
        if (!isValidIsoDate(input.clearedDate)) {
          return ctx.json({ error: 'Cleared date must be a valid date.' }, 400);
        }
        clearedDate = input.clearedDate.trim();
      } else {
        clearedDate = getTodayISO();
      }
    }

    let bounceDate: string | null = null;
    let bounceReason: string | null = null;
    if (status === 'bounced') {
      if (input.bounceDate !== undefined && input.bounceDate !== '') {
        if (!isValidIsoDate(input.bounceDate)) {
          return ctx.json({ error: 'Bounce date must be a valid date.' }, 400);
        }
        bounceDate = input.bounceDate.trim();
      } else {
        bounceDate = getTodayISO();
      }
      bounceReason = sanitizeOptionalText(input.bounceReason, 300);
    }

    const notes = typeof input.notes === 'string' ? input.notes.trim().slice(0, 1000) : '';
    const hasExistingId = body?.existingId !== undefined && body?.existingId !== '';
    const existingId =
      typeof body?.existingId === 'string' ? body.existingId.trim() : '';

    if (hasExistingId && !isValidUuid(existingId)) {
      return ctx.json({ error: 'Invalid cheque ID.' }, 400);
    }

    if (existingId) {
      const updatePayload: ChequeUpdate = {
        cheque_number: sanitizedChequeNumber,
        payee_name: sanitizedPayee,
        amount: sanitizedAmount,
        issue_date: issueDate,
        cheque_date: chequeDate,
        status,
        notes,
        cleared_date: clearedDate,
        bounce_reason: bounceReason,
        bounce_date: bounceDate,
      };

      if (!input.preserveExistingPhoto) {
        const photoCheck = validatePhotoDataUrl(input.photoDataUrl);
        if (!photoCheck.valid) {
          return ctx.json({ error: photoCheck.error || 'Invalid cheque photo.' }, 400);
        }
        updatePayload.photo_data_url = photoCheck.value;
        updatePayload.photo_name =
          photoCheck.value ? sanitizeOptionalText(input.photoName, 255) : null;
      }

      const { data, error } = await ctx.supabase
        .from('cheques')
        .update(updatePayload)
        .eq('id', existingId)
        .eq('user_id', auth.user.id)
        .select(CHEQUE_LIST_COLUMNS)
        .maybeSingle();

      if (error) {
        console.error('Cheque update error:', error);
        return ctx.json({ error: 'Could not update cheque.' }, 400);
      }
      if (!data) {
        return ctx.json({ error: 'Cheque not found.' }, 404);
      }
      return ctx.json({ cheque: mapRowToCheque(data) });
    }

    const photoCheck = validatePhotoDataUrl(input.photoDataUrl);
    if (!photoCheck.valid) {
      return ctx.json({ error: photoCheck.error || 'Invalid cheque photo.' }, 400);
    }

    const insertPayload: ChequeInsert = {
      user_id: auth.user.id,
      cheque_number: sanitizedChequeNumber,
      payee_name: sanitizedPayee,
      amount: sanitizedAmount,
      issue_date: issueDate,
      cheque_date: chequeDate,
      status,
      notes,
      photo_data_url: photoCheck.value,
      photo_name: photoCheck.value ? sanitizeOptionalText(input.photoName, 255) : null,
      cleared_date: clearedDate,
      bounce_reason: bounceReason,
      bounce_date: bounceDate,
    };

    const { data, error } = await ctx.supabase
      .from('cheques')
      .insert(insertPayload)
      .select(CHEQUE_LIST_COLUMNS)
      .single();

    if (error) {
      console.error('Cheque insert error:', error);
      return ctx.json({ error: 'Could not record cheque.' }, 400);
    }
    return ctx.json({ cheque: mapRowToCheque(data) });
  } catch (err) {
    console.error('Save cheque failed:', err);
    return Response.json(
      { error: 'Could not save cheque.' },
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
    const rawIds = Array.isArray(body?.ids) ? body.ids : [];
    if (rawIds.length > MAX_BULK_UPDATE_IDS) {
      return ctx.json({ error: 'Too many cheques selected in one request.' }, 400);
    }
    const ids = rawIds
      .filter((x): x is string => isValidUuid(x))
      .map((x) => x.trim());
    if (rawIds.length > 0 && ids.length !== rawIds.length) {
      return ctx.json({ error: 'One or more cheque IDs are invalid.' }, 400);
    }
    const patch = body?.patch ?? {};

    if (ids.length > 0) {
      const dbPatch: ChequeUpdate = {};
      if (patch.status !== undefined) {
        if (!VALID_STATUSES.has(patch.status as ChequeStatusDto)) {
          return ctx.json({ error: 'Invalid cheque status.' }, 400);
        }
        dbPatch.status = patch.status;
      }

      if ('clearedDate' in patch) {
        if (patch.clearedDate === undefined || patch.clearedDate === null) {
          dbPatch.cleared_date = null;
        } else if (isValidIsoDate(patch.clearedDate)) {
          dbPatch.cleared_date = patch.clearedDate.trim();
        } else {
          return ctx.json({ error: 'Cleared date must be a valid date.' }, 400);
        }
      }

      if ('bounceReason' in patch) {
        dbPatch.bounce_reason = sanitizeOptionalText(patch.bounceReason, 300);
      }

      if ('bounceDate' in patch) {
        if (patch.bounceDate === undefined || patch.bounceDate === null) {
          dbPatch.bounce_date = null;
        } else if (isValidIsoDate(patch.bounceDate)) {
          dbPatch.bounce_date = patch.bounceDate.trim();
        } else {
          return ctx.json({ error: 'Bounce date must be a valid date.' }, 400);
        }
      }

      if (patch.payeeName !== undefined) {
        if (typeof patch.payeeName !== 'string' || !patch.payeeName.trim()) {
          return ctx.json({ error: 'Payee name is required.' }, 400);
        }
        dbPatch.payee_name = patch.payeeName.trim().slice(0, 160);
      }

      if (patch.chequeNumber !== undefined) {
        if (typeof patch.chequeNumber !== 'string' || !/^\d{6}$/.test(patch.chequeNumber.trim())) {
          return ctx.json({ error: 'Cheque number must be exactly 6 digits.' }, 400);
        }
        dbPatch.cheque_number = patch.chequeNumber.trim();
      }

      if (patch.amount !== undefined) {
        const rounded = Math.round(Number(patch.amount) * 100) / 100;
        if (
          typeof patch.amount !== 'number' ||
          !Number.isFinite(rounded) ||
          rounded <= 0 ||
          rounded > MAX_CURRENCY_AMOUNT
        ) {
          return ctx.json({ error: 'Enter a valid amount greater than ₹0.' }, 400);
        }
        dbPatch.amount = rounded;
      }

      if (patch.issueDate !== undefined) {
        if (!isValidIsoDate(patch.issueDate)) {
          return ctx.json({ error: 'Issue date must be a valid date.' }, 400);
        }
        dbPatch.issue_date = patch.issueDate.trim();
      }

      if (patch.chequeDate !== undefined) {
        if (!isValidIsoDate(patch.chequeDate)) {
          return ctx.json({ error: 'Cheque date must be a valid date.' }, 400);
        }
        dbPatch.cheque_date = patch.chequeDate.trim();
      }

      if (patch.notes !== undefined) {
        if (typeof patch.notes !== 'string') {
          return ctx.json({ error: 'Notes must be text.' }, 400);
        }
        dbPatch.notes = patch.notes.trim().slice(0, 1000);
      }

      if (Object.keys(dbPatch).length > 0) {
        const { error } = await ctx.supabase
          .from('cheques')
          .update(dbPatch)
          .in('id', ids)
          .eq('user_id', auth.user.id);

        if (error) {
          console.error('Bulk cheque update error:', error);
          return ctx.json({ error: 'Could not update selected cheques.' }, 400);
        }
      }
    }

    const cheques = await fetchUserCheques(ctx, auth.user.id);
    return ctx.json({ cheques });
  } catch (err) {
    console.error('Bulk update failed:', err);
    return Response.json(
      { error: 'Could not update cheques.' },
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

    if (!isValidUuid(id)) {
      return ctx.json({ error: 'Valid cheque ID is required.' }, 400);
    }

    const { data, error } = await ctx.supabase
      .from('cheques')
      .delete()
      .eq('id', id)
      .eq('user_id', auth.user.id)
      .select('id')
      .maybeSingle();

    if (error) {
      console.error('Cheque delete error:', error);
      return ctx.json({ error: 'Could not delete cheque.' }, 400);
    }
    if (!data) {
      return ctx.json({ error: 'Cheque not found.' }, 404);
    }

    return ctx.json({ ok: true });
  } catch (err) {
    console.error('Delete cheque failed:', err);
    return Response.json(
      { error: 'Could not delete cheque.' },
      { status: 500 }
    );
  }
}
