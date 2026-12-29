-- Apply once after inbox.sql (also for upgrades).
begin;
alter table public.ifvg_inbox
  add column receipt uuid not null default gen_random_uuid() unique,
  add column accepted_at timestamptz;
grant update(accepted_at) on public.ifvg_inbox to authenticated;
create policy accept_own on public.ifvg_inbox for update to authenticated
  using (auth.uid() = user_id and accepted_at is null)
  with check (auth.uid() = user_id and accepted_at is not null);

create table public.ifvg_status (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  accounts text[] not null,
  last_sync timestamptz not null default now()
);
alter table public.ifvg_status enable row level security;
revoke all on public.ifvg_status from public, anon, authenticated;
grant select,insert,update on public.ifvg_status to authenticated;
create policy own_status on public.ifvg_status for all to authenticated
  using (auth.uid()=user_id) with check (auth.uid()=user_id);
create function public.ifvg_ping(connected text[]) returns void
language sql security invoker set search_path = '' as $$
  insert into public.ifvg_status(accounts) values(connected)
  on conflict(user_id) do update set accounts=excluded.accounts,last_sync=now();
$$;
revoke all on function public.ifvg_ping(text[]) from public, anon;
grant execute on function public.ifvg_ping(text[]) to authenticated;
commit;
