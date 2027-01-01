import {
  DEFAULT_LEDGER_PAGE_SIZE,
  MAX_BULK_CHEQUE_IDS,
  MAX_LEDGER_PAGE_SIZE,
  MAX_PAYEE_NAME_LENGTH,
  MAX_VOID_REASON_LENGTH,
  isValidChequeNumber,
  isValidIsoDate,
  isValidUuid,
  normalizeStatusFields,
  paiseToRupeesNumber,
  parseCurrencyToPaise,
} from '../shared/ledgerRules.js';
import {
  createApiContext,
  fetchLedgerSummary,
  fetchUserChequesPage,
  getTodayISO,
  isValidIsoTimestamp,
  mapRowToCheque,
  parseJsonBody,
  requireAuthenticatedUser,
  type ChequeEventDto,
  type ChequeInputDto,
  type ChequeRecordDto,
  type ChequeSummaryRow,
} from '../server/supabaseServer.js';

const MAX_PHOTO_DATA_URL_LENGTH = 450_000;
const VALID_PHOTO_DATA_URL_REGEX =
  /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

interface SaveChequeBody {
  input?: ChequeInputDto;
  existingId?: string;
  expectedUpdatedAt?: string | null;
  operationId?: string;
  today?: string;
  selectedDate?: string;
}

interface BulkItemInput {
  id?: string;
  expectedUpdatedAt?: string | null;
}

interface BulkPatchBody {
  ids?: string[];
  items?: BulkItemInput[];
  expectedVersions?: Record<string, string>;
  patch?: {
    status?: unknown;
    clearedDate?: unknown;
    bounceDate?: unknown;
    bounceReason?: unknown;
    reason?: unknown;
    deductFromBalance?: unknown;
    requirePending?: unknown;
  };
  today?: string;
  selectedDate?: string;
}

interface DeleteChequeBody {
  id?: string;
  expectedUpdatedAt?: string | null;
  reason?: string;
  voidReason?: string;
  today?: string;
  selectedDate?: string;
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

    const searchParams = new URL(request.url).searchParams;
    const id = searchParams.get('id')?.trim() ?? '';

    if (id) {
      if (!isValidUuid(id)) {
        return ctx.json({ error: 'Valid cheque ID is required.' }, 400);
      }

      const [photoResult, eventsResult] = await Promise.all([
        ctx.supabase
          .from('cheques')
          .select('photo_data_url, photo_name')
          .eq('id', id)
          .eq('user_id', auth.user.id)
          .maybeSingle(),
        ctx.supabase
          .from('cheque_events')
          .select('id, cheque_id, action, reason, created_at')
          .eq('cheque_id', id)
          .eq('user_id', auth.user.id)
          .order('created_at', { ascending: false })
          .limit(30),
      ]);

      if (photoResult.error) {
        console.error('Cheque photo query error:', photoResult.error);
        return ctx.json({ error: 'Could not load cheque photo.' }, 400);
      }
      if (!photoResult.data) {
        return ctx.json({ error: 'Cheque not found.' }, 404);
      }

      const events: ChequeEventDto[] = (eventsResult.data ?? []).map((ev) => ({
        id: ev.id,
        chequeId: ev.cheque_id,
        action: ev.action,
        reason: ev.reason ?? undefined,
        createdAt: ev.created_at,
      }));

      return ctx.json({
        photoDataUrl: photoResult.data.photo_data_url ?? null,
        photoName: photoResult.data.photo_name ?? null,
        events,
      });
    }

    const cursorCreatedAt = searchParams.get('cursorCreatedAt')?.trim();
    const cursorId = searchParams.get('cursorId')?.trim();
    const snapshotAt = searchParams.get('snapshotAt')?.trim();
    const rawLimit = searchParams.get('limit')?.trim();

    if ((cursorCreatedAt && !cursorId) || (!cursorCreatedAt && cursorId)) {
      return ctx.json({ error: 'Both cursorCreatedAt and cursorId are required for paging.' }, 400);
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

    const page = await fetchUserChequesPage(ctx, auth.user.id, {
      cursorCreatedAt,
      cursorId,
      limit: parsedLimit,
      snapshotAt,
    });

    return ctx.json({
      cheques: page.cheques,
      pagination: {
        hasMore: page.hasMore,
        nextCursor: page.nextCursor,
        pageSize: page.pageSize,
      },
    });
  } catch (err) {
    console.error('Cheque GET failed:', err);
    return Response.json(
      { error: 'Could not load cheque data.' },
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
      typeof input.payeeName === 'string' ? input.payeeName.trim().slice(0, MAX_PAYEE_NAME_LENGTH) : '';
    const amountPaise = parseCurrencyToPaise(input.amount, { allowZero: false });

    if (!isValidChequeNumber(sanitizedChequeNumber)) {
      return ctx.json({ error: 'Cheque number must be exactly 6 digits.' }, 400);
    }
    if (!sanitizedPayee) {
      return ctx.json({ error: 'Payee name is required.' }, 400);
    }
    if (amountPaise === null) {
      return ctx.json(
        { error: 'Enter a valid amount between ₹0.01 and ₹99,999,999,999.99.' },
        400
      );
    }
    if (!isValidIsoDate(input.issueDate) || !isValidIsoDate(input.chequeDate)) {
      return ctx.json({ error: 'Issue date and cheque date must be valid calendar dates.' }, 400);
    }

    const issueDate = input.issueDate.trim();
    const chequeDate = input.chequeDate.trim();
    const normalized = normalizeStatusFields({
      status: input.status ?? 'pending',
      clearedDate: input.clearedDate,
      bounceDate: input.bounceDate,
      bounceReason: input.bounceReason,
    });

    if (!normalized.ok) {
      return ctx.json({ error: normalized.error }, 400);
    }

    const hasExistingId = body?.existingId !== undefined && body?.existingId !== '';
    const existingId = typeof body?.existingId === 'string' ? body.existingId.trim() : '';
    if (hasExistingId && !isValidUuid(existingId)) {
      return ctx.json({ error: 'Invalid cheque ID.' }, 400);
    }

    const rawExpectedUpdatedAt = body?.expectedUpdatedAt;
    const expectedUpdatedAt =
      typeof rawExpectedUpdatedAt === 'string' && rawExpectedUpdatedAt.trim()
        ? rawExpectedUpdatedAt.trim()
        : null;
    if (expectedUpdatedAt !== null && !isValidIsoTimestamp(expectedUpdatedAt)) {
      return ctx.json({ error: 'Invalid version timestamp.' }, 400);
    }

    const rawOperationId = body?.operationId ?? input.operationId;
    const operationId =
      typeof rawOperationId === 'string' && rawOperationId.trim() ? rawOperationId.trim() : null;
    if (operationId !== null && !isValidUuid(operationId)) {
      return ctx.json({ error: 'Invalid operationId.' }, 400);
    }

    let photoDataUrl: string | null = null;
    let photoName: string | null = null;
    const preserveExistingPhoto = Boolean(existingId && input.preserveExistingPhoto);

    if (!preserveExistingPhoto) {
      const photoCheck = validatePhotoDataUrl(input.photoDataUrl);
      if (!photoCheck.valid) {
        return ctx.json({ error: photoCheck.error || 'Invalid cheque photo.' }, 400);
      }
      photoDataUrl = photoCheck.value;
      photoName = photoDataUrl ? sanitizeOptionalText(input.photoName, 255) : null;
    }

    const notes = typeof input.notes === 'string' ? input.notes.trim().slice(0, 1000) : '';

    const { data, error } = await ctx.supabase.rpc('save_cheque_with_event', {
      p_existing_id: existingId || null,
      p_expected_updated_at: existingId ? expectedUpdatedAt : null,
      p_operation_id: existingId ? null : operationId,
      p_cheque_number: sanitizedChequeNumber,
      p_payee_name: sanitizedPayee,
      p_amount: paiseToRupeesNumber(amountPaise),
      p_issue_date: issueDate,
      p_cheque_date: chequeDate,
      p_status: normalized.value.status,
      p_notes: notes,
      p_preserve_existing_photo: preserveExistingPhoto,
      p_photo_data_url: photoDataUrl,
      p_photo_name: photoName,
      p_cleared_date: normalized.value.clearedDate,
      p_bounce_date: normalized.value.bounceDate,
      p_bounce_reason: normalized.value.bounceReason,
      p_reason: null,
    });

    if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
      console.error('Save cheque RPC error:', error);
      return ctx.json({ error: 'Could not save cheque.' }, 400);
    }

    const result = data as Record<string, unknown>;
    if (result.status === 'not_found') {
      return ctx.json({ error: 'Cheque not found.' }, 404);
    }
    if (result.status === 'conflict') {
      const latestRow =
        result.latest && typeof result.latest === 'object'
          ? mapRowToCheque(result.latest as ChequeSummaryRow)
          : undefined;
      return ctx.json(
        {
          error:
            result.reason === 'archived'
              ? 'This cheque was archived in another session.'
              : 'This cheque was updated elsewhere while you were editing. Review the latest state before saving.',
          code: 'CONFLICT',
          reason: result.reason,
          latest: latestRow,
        },
        409
      );
    }

    const savedRow = result.cheque as ChequeSummaryRow | undefined;
    if (!savedRow) {
      return ctx.json({ error: 'Could not read saved cheque.' }, 500);
    }

    const todayISO = body?.today && isValidIsoDate(body.today) ? body.today.trim() : getTodayISO();
    const selectedDateISO =
      body?.selectedDate && isValidIsoDate(body.selectedDate)
        ? body.selectedDate.trim()
        : todayISO;
    const summary = await fetchLedgerSummary(ctx, todayISO, selectedDateISO);

    return ctx.json({
      cheque: mapRowToCheque(savedRow),
      idempotentReplay: Boolean(result.idempotent_replay),
      summary,
    });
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
    const rawItems: Array<{ id: string; expected_updated_at: string | null }> = [];
    const seenIds = new Set<string>();

    if (Array.isArray(body?.items) && body.items.length > 0) {
      if (body.items.length > MAX_BULK_CHEQUE_IDS) {
        return ctx.json(
          { error: `Maximum ${MAX_BULK_CHEQUE_IDS} cheques can be updated in one batch.` },
          400
        );
      }
      for (const item of body.items) {
        if (!item || !isValidUuid(item.id)) {
          return ctx.json({ error: 'One or more cheque IDs are invalid.' }, 400);
        }
        const trimmedId = item.id.trim();
        if (seenIds.has(trimmedId)) continue;
        seenIds.add(trimmedId);
        const exp =
          typeof item.expectedUpdatedAt === 'string' && item.expectedUpdatedAt.trim()
            ? item.expectedUpdatedAt.trim()
            : null;
        if (exp !== null && !isValidIsoTimestamp(exp)) {
          return ctx.json({ error: 'Invalid cheque version timestamp.' }, 400);
        }
        rawItems.push({ id: trimmedId, expected_updated_at: exp });
      }
    } else if (Array.isArray(body?.ids) && body.ids.length > 0) {
      if (body.ids.length > MAX_BULK_CHEQUE_IDS) {
        return ctx.json(
          { error: `Maximum ${MAX_BULK_CHEQUE_IDS} cheques can be updated in one batch.` },
          400
        );
      }
      const versionsMap =
        body.expectedVersions && typeof body.expectedVersions === 'object'
          ? body.expectedVersions
          : {};
      for (const id of body.ids) {
        if (!isValidUuid(id)) {
          return ctx.json({ error: 'One or more cheque IDs are invalid.' }, 400);
        }
        const trimmedId = id.trim();
        if (seenIds.has(trimmedId)) continue;
        seenIds.add(trimmedId);
        const ver = versionsMap[trimmedId];
        if (ver !== undefined && ver !== null && !isValidIsoTimestamp(ver)) {
          return ctx.json({ error: 'Invalid cheque version timestamp.' }, 400);
        }
        rawItems.push({
          id: trimmedId,
          expected_updated_at: typeof ver === 'string' ? ver.trim() : null,
        });
      }
    } else {
      return ctx.json({ error: 'Select at least one cheque to update.' }, 400);
    }

    const patch = body?.patch;
    if (!patch || typeof patch !== 'object') {
      return ctx.json({ error: 'Status transition details are required.' }, 400);
    }

    if (patch.status === 'pending') {
      return ctx.json(
        { error: 'Bulk status updates can only mark cheques cleared, bounced, or cancelled.' },
        400
      );
    }

    const normalized = normalizeStatusFields({
      status: patch.status,
      clearedDate: patch.clearedDate,
      bounceDate: patch.bounceDate,
      bounceReason: patch.bounceReason,
    });

    if (!normalized.ok) {
      return ctx.json({ error: normalized.error }, 400);
    }

    const reasonText = sanitizeOptionalText(patch.reason, 240);
    const deductFromBalance = Boolean(patch.deductFromBalance && normalized.value.status === 'cleared');
    const requirePending = patch.requirePending !== false;

    const { data, error } = await ctx.supabase.rpc('bulk_transition_cheques', {
      p_items: rawItems,
      p_status: normalized.value.status,
      p_cleared_date: normalized.value.clearedDate,
      p_bounce_date: normalized.value.bounceDate,
      p_bounce_reason: normalized.value.bounceReason,
      p_reason: reasonText,
      p_require_pending: requirePending,
      p_deduct_from_balance: deductFromBalance,
    });

    if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
      console.error('Bulk transition RPC error:', error);
      return ctx.json({ error: 'Could not update selected cheques.' }, 400);
    }

    const raw = data as Record<string, unknown>;
    const updatedRows = Array.isArray(raw.updated_cheques)
      ? (raw.updated_cheques as ChequeSummaryRow[]).map(mapRowToCheque)
      : [];
    const updatedIds = Array.isArray(raw.updated_ids)
      ? raw.updated_ids.filter((x): x is string => typeof x === 'string')
      : [];
    const skippedIds = Array.isArray(raw.skipped_ids)
      ? raw.skipped_ids.filter((x): x is string => typeof x === 'string')
      : [];
    const rawConflicted = Array.isArray(raw.conflicted) ? raw.conflicted : [];
    const conflicted = rawConflicted
      .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
      .map((c) => ({
        id: typeof c.id === 'string' ? c.id : '',
        reason: typeof c.reason === 'string' ? c.reason : 'stale_version',
        latest:
          c.latest && typeof c.latest === 'object'
            ? mapRowToCheque(c.latest as ChequeSummaryRow)
            : undefined,
      }));
    const conflictedIds = conflicted.map((c) => c.id).filter(Boolean);

    const todayISO = body?.today && isValidIsoDate(body.today) ? body.today.trim() : getTodayISO();
    const selectedDateISO =
      body?.selectedDate && isValidIsoDate(body.selectedDate)
        ? body.selectedDate.trim()
        : todayISO;
    const summary = await fetchLedgerSummary(ctx, todayISO, selectedDateISO);

    const updatedBankBalance =
      raw.updated_bank_balance !== null && raw.updated_bank_balance !== undefined
        ? Number(raw.updated_bank_balance)
        : null;
    const balanceConfirmedAt =
      typeof raw.balance_confirmed_at === 'string' ? raw.balance_confirmed_at : null;

    if (updatedIds.length === 0 && conflicted.length > 0) {
      return ctx.json(
        {
          error:
            conflicted.length === 1
              ? 'This cheque changed on another session before your update was saved.'
              : `${conflicted.length} cheques changed before your update could be applied.`,
          code: 'CONFLICT',
          updatedIds,
          updatedCheques: [] as ChequeRecordDto[],
          conflicted,
          conflictedIds,
          skippedIds,
          updatedBankBalance,
          balanceConfirmedAt,
          summary,
        },
        409
      );
    }

    if (updatedIds.length === 0 && skippedIds.length > 0) {
      return ctx.json(
        {
          error: 'Selected cheques were not found.',
          updatedIds,
          updatedCheques: [] as ChequeRecordDto[],
          conflicted,
          conflictedIds,
          skippedIds,
          summary,
        },
        404
      );
    }

    return ctx.json({
      updatedIds,
      updatedCheques: updatedRows,
      conflicted,
      conflictedIds,
      skippedIds,
      updatedBankBalance,
      balanceConfirmedAt,
      summary,
    });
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
    const body = await parseJsonBody<DeleteChequeBody>(request);

    const id = (url.searchParams.get('id')?.trim() || body?.id?.trim() || '');
    if (!isValidUuid(id)) {
      return ctx.json({ error: 'Valid cheque ID is required.' }, 400);
    }

    const expectedUpdatedAt =
      (url.searchParams.get('expectedUpdatedAt')?.trim() ||
        (typeof body?.expectedUpdatedAt === 'string' ? body.expectedUpdatedAt.trim() : '')) ||
      null;
    if (expectedUpdatedAt !== null && !isValidIsoTimestamp(expectedUpdatedAt)) {
      return ctx.json({ error: 'Invalid version timestamp.' }, 400);
    }

    const rawReason =
      url.searchParams.get('reason') ??
      body?.voidReason ??
      body?.reason ??
      'Voided by user';
    const voidReason =
      sanitizeOptionalText(rawReason, MAX_VOID_REASON_LENGTH) ?? 'Voided by user';

    const { data, error } = await ctx.supabase.rpc('archive_cheque_with_event', {
      p_cheque_id: id,
      p_expected_updated_at: expectedUpdatedAt,
      p_void_reason: voidReason,
    });

    if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
      console.error('Archive cheque RPC error:', error);
      return ctx.json({ error: 'Could not archive cheque.' }, 400);
    }

    const result = data as Record<string, unknown>;
    if (result.status === 'not_found') {
      return ctx.json({ error: 'Cheque not found.' }, 404);
    }
    if (result.status === 'conflict') {
      const latest =
        result.latest && typeof result.latest === 'object'
          ? mapRowToCheque(result.latest as ChequeSummaryRow)
          : undefined;
      return ctx.json(
        {
          error: 'This cheque changed on another session before archiving.',
          code: 'CONFLICT',
          latest,
        },
        409
      );
    }

    const rawToday = url.searchParams.get('today')?.trim() || body?.today?.trim();
    const rawSelectedDate =
      url.searchParams.get('selectedDate')?.trim() || body?.selectedDate?.trim();
    const todayISO = rawToday && isValidIsoDate(rawToday) ? rawToday : getTodayISO();
    const selectedDateISO =
      rawSelectedDate && isValidIsoDate(rawSelectedDate) ? rawSelectedDate : todayISO;
    const summary = await fetchLedgerSummary(ctx, todayISO, selectedDateISO);

    return ctx.json({
      ok: true,
      archivedId: id,
      archivedAt: typeof result.archived_at === 'string' ? result.archived_at : null,
      summary,
    });
  } catch (err) {
    console.error('Archive cheque failed:', err);
    return Response.json(
      { error: 'Could not archive cheque.' },
      { status: 500 }
    );
  }
}
