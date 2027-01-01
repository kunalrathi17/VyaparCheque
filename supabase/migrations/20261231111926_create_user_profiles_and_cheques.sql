-- Baseline schema reconstructed from live Supabase migration 20261231111926
create schema if not exists private;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  business_name text not null default '',
  bank_balance numeric(14,2) not null default 0 check (bank_balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cheques (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  cheque_number text not null check (cheque_number ~ '^\d{6}$'),
  payee_name text not null check (char_length(btrim(payee_name)) > 0),
  amount numeric(14,2) not null check (amount > 0),
  issue_date date not null,
  cheque_date date not null,
  status text not null check (status in ('pending', 'cleared', 'bounced', 'cancelled')),
  notes text not null default '',
  photo_data_url text null,
  photo_name text null,
  cleared_date date null,
  bounce_reason text null,
  bounce_date date null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cheques_user_status_idx on public.cheques using btree (user_id, status);
create index if not exists cheques_user_cheque_date_idx on public.cheques using btree (user_id, cheque_date);

alter table public.profiles enable row level security;
alter table public.cheques enable row level security;

create policy "Users can view own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Users can insert own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "Users can update own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Users can view own cheques" on public.cheques
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can insert own cheques" on public.cheques
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update own cheques" on public.cheques
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete own cheques" on public.cheques
  for delete to authenticated using ((select auth.uid()) = user_id);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create trigger cheques_set_updated_at
  before update on public.cheques
  for each row execute function private.set_updated_at();
