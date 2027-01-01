alter table public.cheques
  add column if not exists has_photo boolean generated always as (photo_data_url is not null) stored;
