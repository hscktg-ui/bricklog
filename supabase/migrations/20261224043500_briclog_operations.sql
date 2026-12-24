create table public.briclog_operations (
  owner_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  version integer not null default 1 check(version > 0),
  workspace jsonb not null check (
    jsonb_typeof(workspace) = 'object' and jsonb_typeof(workspace->'stores') = 'array' and
    workspace ? 'stores' and octet_length(workspace::text) <= 2100000
  ),
  updated_at timestamptz not null default now()
);
alter table public.briclog_operations enable row level security;
revoke all on public.briclog_operations from public, anon, authenticated;
grant select,insert,update on public.briclog_operations to authenticated;
create policy owner_reads on public.briclog_operations for select to authenticated using (owner_id=(select auth.uid()));
create policy owner_adds on public.briclog_operations for insert to authenticated with check (owner_id=(select auth.uid()));
create policy owner_edits on public.briclog_operations for update to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
