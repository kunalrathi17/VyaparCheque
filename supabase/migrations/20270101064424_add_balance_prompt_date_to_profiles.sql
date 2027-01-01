alter table public.profiles
  add column if not exists balance_prompt_date date null;
