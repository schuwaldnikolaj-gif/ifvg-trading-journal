begin;
create table public.ifvg_inbox (
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 source_key text not null,
 trade jsonb not null check(jsonb_typeof(trade)='array' and jsonb_array_length(trade)=11),
 primary key(user_id,source_key)
);
alter table public.ifvg_inbox enable row level security;
revoke all on public.ifvg_inbox from public, anon, authenticated;
grant select,insert on public.ifvg_inbox to authenticated;
create policy own_read on public.ifvg_inbox for select to authenticated using (auth.uid()=user_id);
create policy own_insert on public.ifvg_inbox for insert to authenticated with check (auth.uid()=user_id);
commit;
