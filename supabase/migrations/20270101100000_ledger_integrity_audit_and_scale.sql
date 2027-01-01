-- Ledger integrity, optimistic concurrency, idempotency, immutable event log, soft archive, and full-dataset aggregates

alter table public.profiles
  add column if not exists balance_confirmed_at timestamptz null;

alter table public.cheques
  add column if not exists operation_id uuid null,
  add column if not exists archived_at timestamptz null,
  add column if not exists void_reason text null;

create unique index if not exists cheques_user_operation_id_uidx
  on public.cheques (user_id, operation_id)
  where operation_id is not null;

create index if not exists cheques_user_active_created_idx
  on public.cheques (user_id, created_at desc, id desc)
  where archived_at is null;

create index if not exists cheques_user_active_cleared_idx
  on public.cheques (user_id, cleared_date)
  where archived_at is null and cleared_date is not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'cheques_status_consistency_check'
  ) then
    alter table public.cheques
      add constraint cheques_status_consistency_check check (
        (status = 'cleared' and cleared_date is not null and bounce_date is null and bounce_reason is null)
        or (status = 'bounced' and bounce_date is not null and bounce_reason is not null and char_length(btrim(bounce_reason)) > 0 and cleared_date is null)
        or (status in ('pending', 'cancelled') and cleared_date is null and bounce_date is null and bounce_reason is null)
      );
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'cheques_archive_reason_check'
  ) then
    alter table public.cheques
      add constraint cheques_archive_reason_check check (
        archived_at is null
        or (void_reason is not null and char_length(btrim(void_reason)) > 0)
      );
  end if;
end $$;

create table if not exists public.cheque_events (
  id uuid primary key default gen_random_uuid(),
  cheque_id uuid not null references public.cheques(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid not null,
  action text not null check (action in ('created', 'updated', 'cleared', 'bounced', 'cancelled', 'archived')),
  reason text null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists cheque_events_cheque_created_idx
  on public.cheque_events (cheque_id, created_at desc);

create index if not exists cheque_events_user_created_idx
  on public.cheque_events (user_id, created_at desc);

alter table public.cheque_events enable row level security;

drop policy if exists "Users can view own cheque events" on public.cheque_events;
create policy "Users can view own cheque events"
  on public.cheque_events
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own cheque events" on public.cheque_events;
create policy "Users can insert own cheque events"
  on public.cheque_events
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id and (select auth.uid()) = actor_id);

create or replace function public.get_ledger_summary(
  p_today date,
  p_selected_date date default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_sel date := coalesce(p_selected_date, p_today);
  v_month_start date := date_trunc('month', p_today)::date;
  v_month_end date := (date_trunc('month', p_today) + interval '1 month - 1 day')::date;
  v_window_end date := p_today + 13;
  v_summary jsonb;
  v_window jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'total_active_count', count(*),
    'pending_count', count(*) filter (where status = 'pending'),
    'pending_paise', coalesce(sum(round(amount * 100)::bigint) filter (where status = 'pending'), 0)::text,
    'overdue_count', count(*) filter (where status = 'pending' and cheque_date < p_today),
    'overdue_paise', coalesce(sum(round(amount * 100)::bigint) filter (where status = 'pending' and cheque_date < p_today), 0)::text,
    'due_today_count', count(*) filter (where status = 'pending' and cheque_date = p_today),
    'due_today_paise', coalesce(sum(round(amount * 100)::bigint) filter (where status = 'pending' and cheque_date = p_today), 0)::text,
    'cleared_month_count', count(*) filter (where status = 'cleared' and cleared_date >= v_month_start and cleared_date <= v_month_end),
    'cleared_month_paise', coalesce(sum(round(amount * 100)::bigint) filter (where status = 'cleared' and cleared_date >= v_month_start and cleared_date <= v_month_end), 0)::text,
    'bounced_count', count(*) filter (where status = 'bounced'),
    'bounced_paise', coalesce(sum(round(amount * 100)::bigint) filter (where status = 'bounced'), 0)::text,
    'cancelled_count', count(*) filter (where status = 'cancelled'),
    'cancelled_paise', coalesce(sum(round(amount * 100)::bigint) filter (where status = 'cancelled'), 0)::text,
    'selected_day_only_count', count(*) filter (where status = 'pending' and cheque_date = v_sel),
    'selected_day_only_paise', coalesce(sum(round(amount * 100)::bigint) filter (where status = 'pending' and cheque_date = v_sel), 0)::text,
    'day_plus_overdue_count', count(*) filter (where status = 'pending' and (cheque_date < p_today or cheque_date = v_sel)),
    'day_plus_overdue_paise', coalesce(sum(round(amount * 100)::bigint) filter (where status = 'pending' and (cheque_date < p_today or cheque_date = v_sel)), 0)::text,
    'through_date_count', count(*) filter (where status = 'pending' and cheque_date <= v_sel),
    'through_date_paise', coalesce(sum(round(amount * 100)::bigint) filter (where status = 'pending' and cheque_date <= v_sel), 0)::text,
    'snapshot_at', now()
  )
  into v_summary
  from public.cheques
  where user_id = v_uid
    and archived_at is null;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', to_char(d.cheque_date, 'YYYY-MM-DD'),
        'count', d.cnt,
        'amount_paise', d.paise::text
      )
      order by d.cheque_date asc
    ),
    '[]'::jsonb
  )
  into v_window
  from (
    select cheque_date, count(*) as cnt, sum(round(amount * 100)::bigint) as paise
    from public.cheques
    where user_id = v_uid
      and archived_at is null
      and status = 'pending'
      and cheque_date >= p_today
      and cheque_date <= v_window_end
    group by cheque_date
  ) d;

  return v_summary || jsonb_build_object('payout_window', v_window);
end;
$$;

create or replace function public.save_cheque_with_event(
  p_existing_id uuid default null,
  p_expected_updated_at timestamptz default null,
  p_operation_id uuid default null,
  p_cheque_number text default null,
  p_payee_name text default null,
  p_amount numeric(14,2) default null,
  p_issue_date date default null,
  p_cheque_date date default null,
  p_status text default 'pending',
  p_notes text default '',
  p_preserve_existing_photo boolean default false,
  p_photo_data_url text default null,
  p_photo_name text default null,
  p_cleared_date date default null,
  p_bounce_date date default null,
  p_bounce_reason text default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_prev public.cheques%rowtype;
  v_saved public.cheques%rowtype;
  v_cleared_date date := case when p_status = 'cleared' then p_cleared_date else null end;
  v_bounce_date date := case when p_status = 'bounced' then p_bounce_date else null end;
  v_bounce_reason text := case when p_status = 'bounced' then nullif(btrim(p_bounce_reason), '') else null end;
  v_action text;
  v_cheque_json jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_existing_id is null then
    if p_operation_id is not null then
      select * into v_saved
      from public.cheques
      where user_id = v_uid and operation_id = p_operation_id
      limit 1;

      if found then
        return jsonb_build_object(
          'status', 'ok',
          'idempotent_replay', true,
          'cheque', jsonb_build_object(
            'id', v_saved.id,
            'user_id', v_saved.user_id,
            'cheque_number', v_saved.cheque_number,
            'payee_name', v_saved.payee_name,
            'amount', v_saved.amount,
            'issue_date', v_saved.issue_date,
            'cheque_date', v_saved.cheque_date,
            'status', v_saved.status,
            'notes', v_saved.notes,
            'has_photo', v_saved.has_photo,
            'photo_name', v_saved.photo_name,
            'cleared_date', v_saved.cleared_date,
            'bounce_reason', v_saved.bounce_reason,
            'bounce_date', v_saved.bounce_date,
            'operation_id', v_saved.operation_id,
            'archived_at', v_saved.archived_at,
            'void_reason', v_saved.void_reason,
            'created_at', v_saved.created_at,
            'updated_at', v_saved.updated_at
          )
        );
      end if;
    end if;

    begin
      insert into public.cheques (
        user_id,
        operation_id,
        cheque_number,
        payee_name,
        amount,
        issue_date,
        cheque_date,
        status,
        notes,
        photo_data_url,
        photo_name,
        cleared_date,
        bounce_reason,
        bounce_date
      ) values (
        v_uid,
        p_operation_id,
        p_cheque_number,
        btrim(p_payee_name),
        p_amount,
        p_issue_date,
        p_cheque_date,
        p_status,
        coalesce(btrim(p_notes), ''),
        p_photo_data_url,
        p_photo_name,
        v_cleared_date,
        v_bounce_reason,
        v_bounce_date
      )
      returning * into v_saved;
    exception
      when unique_violation then
        if p_operation_id is not null then
          select * into v_saved
          from public.cheques
          where user_id = v_uid and operation_id = p_operation_id
          limit 1;
          if found then
            return jsonb_build_object(
              'status', 'ok',
              'idempotent_replay', true,
              'cheque', jsonb_build_object(
                'id', v_saved.id,
                'user_id', v_saved.user_id,
                'cheque_number', v_saved.cheque_number,
                'payee_name', v_saved.payee_name,
                'amount', v_saved.amount,
                'issue_date', v_saved.issue_date,
                'cheque_date', v_saved.cheque_date,
                'status', v_saved.status,
                'notes', v_saved.notes,
                'has_photo', v_saved.has_photo,
                'photo_name', v_saved.photo_name,
                'cleared_date', v_saved.cleared_date,
                'bounce_reason', v_saved.bounce_reason,
                'bounce_date', v_saved.bounce_date,
                'operation_id', v_saved.operation_id,
                'archived_at', v_saved.archived_at,
                'void_reason', v_saved.void_reason,
                'created_at', v_saved.created_at,
                'updated_at', v_saved.updated_at
              )
            );
          end if;
        end if;
        raise;
    end;

    insert into public.cheque_events (cheque_id, user_id, actor_id, action, reason, metadata)
    values (
      v_saved.id,
      v_uid,
      v_uid,
      'created',
      coalesce(nullif(btrim(p_reason), ''), v_bounce_reason),
      jsonb_build_object('status', v_saved.status, 'operation_id', p_operation_id)
    );

    return jsonb_build_object(
      'status', 'ok',
      'idempotent_replay', false,
      'cheque', jsonb_build_object(
        'id', v_saved.id,
        'user_id', v_saved.user_id,
        'cheque_number', v_saved.cheque_number,
        'payee_name', v_saved.payee_name,
        'amount', v_saved.amount,
        'issue_date', v_saved.issue_date,
        'cheque_date', v_saved.cheque_date,
        'status', v_saved.status,
        'notes', v_saved.notes,
        'has_photo', v_saved.has_photo,
        'photo_name', v_saved.photo_name,
        'cleared_date', v_saved.cleared_date,
        'bounce_reason', v_saved.bounce_reason,
        'bounce_date', v_saved.bounce_date,
        'operation_id', v_saved.operation_id,
        'archived_at', v_saved.archived_at,
        'void_reason', v_saved.void_reason,
        'created_at', v_saved.created_at,
        'updated_at', v_saved.updated_at
      )
    );
  end if;

  select * into v_prev
  from public.cheques
  where id = p_existing_id and user_id = v_uid
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  v_cheque_json := jsonb_build_object(
    'id', v_prev.id,
    'user_id', v_prev.user_id,
    'cheque_number', v_prev.cheque_number,
    'payee_name', v_prev.payee_name,
    'amount', v_prev.amount,
    'issue_date', v_prev.issue_date,
    'cheque_date', v_prev.cheque_date,
    'status', v_prev.status,
    'notes', v_prev.notes,
    'has_photo', v_prev.has_photo,
    'photo_name', v_prev.photo_name,
    'cleared_date', v_prev.cleared_date,
    'bounce_reason', v_prev.bounce_reason,
    'bounce_date', v_prev.bounce_date,
    'operation_id', v_prev.operation_id,
    'archived_at', v_prev.archived_at,
    'void_reason', v_prev.void_reason,
    'created_at', v_prev.created_at,
    'updated_at', v_prev.updated_at
  );

  if v_prev.archived_at is not null then
    return jsonb_build_object('status', 'conflict', 'reason', 'archived', 'latest', v_cheque_json);
  end if;

  if p_expected_updated_at is not null and v_prev.updated_at <> p_expected_updated_at then
    return jsonb_build_object('status', 'conflict', 'reason', 'stale_version', 'latest', v_cheque_json);
  end if;

  update public.cheques
  set
    cheque_number = p_cheque_number,
    payee_name = btrim(p_payee_name),
    amount = p_amount,
    issue_date = p_issue_date,
    cheque_date = p_cheque_date,
    status = p_status,
    notes = coalesce(btrim(p_notes), ''),
    photo_data_url = case when p_preserve_existing_photo then v_prev.photo_data_url else p_photo_data_url end,
    photo_name = case when p_preserve_existing_photo then v_prev.photo_name else p_photo_name end,
    cleared_date = v_cleared_date,
    bounce_reason = v_bounce_reason,
    bounce_date = v_bounce_date
  where id = p_existing_id and user_id = v_uid
  returning * into v_saved;

  v_action := case
    when v_prev.status <> v_saved.status and v_saved.status in ('cleared', 'bounced', 'cancelled') then v_saved.status
    else 'updated'
  end;

  insert into public.cheque_events (cheque_id, user_id, actor_id, action, reason, metadata)
  values (
    v_saved.id,
    v_uid,
    v_uid,
    v_action,
    coalesce(nullif(btrim(p_reason), ''), v_bounce_reason),
    jsonb_build_object('previous_status', v_prev.status, 'next_status', v_saved.status)
  );

  return jsonb_build_object(
    'status', 'ok',
    'idempotent_replay', false,
    'cheque', jsonb_build_object(
      'id', v_saved.id,
      'user_id', v_saved.user_id,
      'cheque_number', v_saved.cheque_number,
      'payee_name', v_saved.payee_name,
      'amount', v_saved.amount,
      'issue_date', v_saved.issue_date,
      'cheque_date', v_saved.cheque_date,
      'status', v_saved.status,
      'notes', v_saved.notes,
      'has_photo', v_saved.has_photo,
      'photo_name', v_saved.photo_name,
      'cleared_date', v_saved.cleared_date,
      'bounce_reason', v_saved.bounce_reason,
      'bounce_date', v_saved.bounce_date,
      'operation_id', v_saved.operation_id,
      'archived_at', v_saved.archived_at,
      'void_reason', v_saved.void_reason,
      'created_at', v_saved.created_at,
      'updated_at', v_saved.updated_at
    )
  );
end;
$$;

create or replace function public.bulk_transition_cheques(
  p_items jsonb,
  p_status text,
  p_cleared_date date default null,
  p_bounce_date date default null,
  p_bounce_reason text default null,
  p_reason text default null,
  p_require_pending boolean default true,
  p_deduct_from_balance boolean default false
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_id uuid;
  v_expected_updated_at timestamptz;
  v_prev public.cheques%rowtype;
  v_updated public.cheques%rowtype;
  v_updated_cheques jsonb := '[]'::jsonb;
  v_updated_ids jsonb := '[]'::jsonb;
  v_conflicted jsonb := '[]'::jsonb;
  v_skipped_ids jsonb := '[]'::jsonb;
  v_cleared_sum numeric(14,2) := 0;
  v_cleared_date date := case when p_status = 'cleared' then p_cleared_date else null end;
  v_bounce_date date := case when p_status = 'bounced' then p_bounce_date else null end;
  v_bounce_reason text := case when p_status = 'bounced' then nullif(btrim(p_bounce_reason), '') else null end;
  v_event_reason text := coalesce(nullif(btrim(p_reason), ''), v_bounce_reason);
  v_new_balance numeric(14,2) := null;
  v_balance_confirmed_at timestamptz := null;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Select at least one cheque.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 200 then
    raise exception 'Maximum 200 cheques per batch.' using errcode = '22023';
  end if;
  if p_status not in ('cleared', 'bounced', 'cancelled') then
    raise exception 'Invalid target status.' using errcode = '22023';
  end if;
  if p_status = 'cleared' and v_cleared_date is null then
    raise exception 'Cleared date is required.' using errcode = '22023';
  end if;
  if p_status = 'bounced' and (v_bounce_date is null or v_bounce_reason is null) then
    raise exception 'Bounce date and reason are required.' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_id := (v_item->>'id')::uuid;
    v_expected_updated_at := nullif(v_item->>'expected_updated_at', '')::timestamptz;

    select *
    into v_prev
    from public.cheques
    where id = v_id and user_id = v_uid
    for update;

    if not found then
      v_skipped_ids := v_skipped_ids || jsonb_build_array(v_id);
      continue;
    end if;

    if v_prev.archived_at is not null
       or (v_expected_updated_at is not null and v_prev.updated_at <> v_expected_updated_at)
       or (p_require_pending and v_prev.status <> 'pending')
    then
      v_conflicted := v_conflicted || jsonb_build_array(
        jsonb_build_object(
          'id', v_prev.id,
          'reason', case
            when v_prev.archived_at is not null then 'archived'
            when v_expected_updated_at is not null and v_prev.updated_at <> v_expected_updated_at then 'stale_version'
            else 'not_pending'
          end,
          'latest', jsonb_build_object(
            'id', v_prev.id,
            'user_id', v_prev.user_id,
            'cheque_number', v_prev.cheque_number,
            'payee_name', v_prev.payee_name,
            'amount', v_prev.amount,
            'issue_date', v_prev.issue_date,
            'cheque_date', v_prev.cheque_date,
            'status', v_prev.status,
            'notes', v_prev.notes,
            'has_photo', v_prev.has_photo,
            'photo_name', v_prev.photo_name,
            'cleared_date', v_prev.cleared_date,
            'bounce_reason', v_prev.bounce_reason,
            'bounce_date', v_prev.bounce_date,
            'operation_id', v_prev.operation_id,
            'archived_at', v_prev.archived_at,
            'void_reason', v_prev.void_reason,
            'created_at', v_prev.created_at,
            'updated_at', v_prev.updated_at
          )
        )
      );
      continue;
    end if;

    update public.cheques
    set
      status = p_status,
      cleared_date = v_cleared_date,
      bounce_date = v_bounce_date,
      bounce_reason = v_bounce_reason
    where id = v_id and user_id = v_uid
    returning * into v_updated;

    insert into public.cheque_events (cheque_id, user_id, actor_id, action, reason, metadata)
    values (
      v_updated.id,
      v_uid,
      v_uid,
      p_status,
      v_event_reason,
      jsonb_build_object(
        'previous_status', v_prev.status,
        'next_status', p_status,
        'deducted_from_balance', (p_status = 'cleared' and p_deduct_from_balance)
      )
    );

    if p_status = 'cleared' then
      v_cleared_sum := v_cleared_sum + v_updated.amount;
    end if;

    v_updated_ids := v_updated_ids || jsonb_build_array(v_updated.id);
    v_updated_cheques := v_updated_cheques || jsonb_build_array(
      jsonb_build_object(
        'id', v_updated.id,
        'user_id', v_updated.user_id,
        'cheque_number', v_updated.cheque_number,
        'payee_name', v_updated.payee_name,
        'amount', v_updated.amount,
        'issue_date', v_updated.issue_date,
        'cheque_date', v_updated.cheque_date,
        'status', v_updated.status,
        'notes', v_updated.notes,
        'has_photo', v_updated.has_photo,
        'photo_name', v_updated.photo_name,
        'cleared_date', v_updated.cleared_date,
        'bounce_reason', v_updated.bounce_reason,
        'bounce_date', v_updated.bounce_date,
        'operation_id', v_updated.operation_id,
        'archived_at', v_updated.archived_at,
        'void_reason', v_updated.void_reason,
        'created_at', v_updated.created_at,
        'updated_at', v_updated.updated_at
      )
    );
  end loop;

  if p_status = 'cleared' and p_deduct_from_balance and v_cleared_sum > 0 then
    update public.profiles
    set
      bank_balance = greatest(0::numeric, bank_balance - v_cleared_sum),
      balance_confirmed_at = now()
    where id = v_uid
    returning bank_balance, balance_confirmed_at
    into v_new_balance, v_balance_confirmed_at;
  end if;

  return jsonb_build_object(
    'updated_cheques', v_updated_cheques,
    'updated_ids', v_updated_ids,
    'conflicted', v_conflicted,
    'skipped_ids', v_skipped_ids,
    'updated_bank_balance', v_new_balance,
    'balance_confirmed_at', v_balance_confirmed_at
  );
end;
$$;

create or replace function public.archive_cheque_with_event(
  p_cheque_id uuid,
  p_expected_updated_at timestamptz default null,
  p_void_reason text default 'Voided by user'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_prev public.cheques%rowtype;
  v_reason text := coalesce(nullif(btrim(p_void_reason), ''), 'Voided by user');
  v_archived public.cheques%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_prev
  from public.cheques
  where id = p_cheque_id and user_id = v_uid
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_prev.archived_at is not null
     or (p_expected_updated_at is not null and v_prev.updated_at <> p_expected_updated_at)
  then
    return jsonb_build_object(
      'status', 'conflict',
      'reason', case when v_prev.archived_at is not null then 'archived' else 'stale_version' end,
      'latest', jsonb_build_object(
        'id', v_prev.id,
        'user_id', v_prev.user_id,
        'cheque_number', v_prev.cheque_number,
        'payee_name', v_prev.payee_name,
        'amount', v_prev.amount,
        'issue_date', v_prev.issue_date,
        'cheque_date', v_prev.cheque_date,
        'status', v_prev.status,
        'notes', v_prev.notes,
        'has_photo', v_prev.has_photo,
        'photo_name', v_prev.photo_name,
        'cleared_date', v_prev.cleared_date,
        'bounce_reason', v_prev.bounce_reason,
        'bounce_date', v_prev.bounce_date,
        'operation_id', v_prev.operation_id,
        'archived_at', v_prev.archived_at,
        'void_reason', v_prev.void_reason,
        'created_at', v_prev.created_at,
        'updated_at', v_prev.updated_at
      )
    );
  end if;

  update public.cheques
  set
    archived_at = now(),
    void_reason = v_reason
  where id = p_cheque_id and user_id = v_uid
  returning * into v_archived;

  insert into public.cheque_events (cheque_id, user_id, actor_id, action, reason, metadata)
  values (
    v_archived.id,
    v_uid,
    v_uid,
    'archived',
    v_reason,
    jsonb_build_object('previous_status', v_prev.status)
  );

  return jsonb_build_object(
    'status', 'ok',
    'archived_id', v_archived.id,
    'archived_at', v_archived.archived_at
  );
end;
$$;
