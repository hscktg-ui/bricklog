-- One server-verified selection per owner, store and objective. No customer records.
create table public.briclog_live_action_picks (
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null references public.briclog_live_links(slug) on delete cascade,
  goal text not null check (goal in ('inquiry','directions','guide')),
  day date not null,
  signature text not null check (length(signature)=64),
  code text not null check (length(code) between 1 and 48),
  picked_at timestamptz not null,
  primary key (owner_id,slug,goal)
);
create index briclog_live_action_picks_slug on public.briclog_live_action_picks(slug);
alter table public.briclog_live_action_picks enable row level security;
revoke all on table public.briclog_live_action_picks from public, anon, authenticated, service_role;
grant select, insert, update on table public.briclog_live_action_picks to service_role;
