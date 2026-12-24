-- Browser clients have no access to base tables. The server projects a public
-- allowlist only for published links and authenticates all owner operations.
create table public.briclog_live_links (
  slug text primary key check (char_length(slug) between 3 and 48 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug <> 'grabgo'),
  owner_id uuid not null references auth.users(id) on delete cascade,
  store_id text not null check(char_length(store_id) between 1 and 100),
  title text not null check (char_length(title) between 1 and 100),
  address text not null default '' check(char_length(address)<=180),
  summary text not null check(char_length(summary) between 1 and 800),
  notice text not null default '' check(char_length(notice)<=400),
  image text not null default '' check(octet_length(image)<=340000),
  website text not null default '' check(char_length(website)<=500),
  map_url text not null default '' check(char_length(map_url)<=500),
  fresh_until timestamptz,
  brand text not null default '' check (brand in ('','grabgo')),
  published boolean not null default false,
  version integer not null default 1 check(version>0),
  updated_at timestamptz not null default now(),
  unique(owner_id,store_id),
  check ((brand='grabgo')=(slug like 'grabgo%'))
);
create table public.briclog_live_events (
  id uuid primary key default gen_random_uuid(),
  slug text not null references public.briclog_live_links(slug) on delete cascade,
  kind text not null check(kind in ('view','directions','website','question_open','inquiry')),
  source text not null check(source in ('direct','naver','instagram','kakao','qr','blog','other')),
  session_key text not null check (char_length(session_key)=64),
  qa boolean not null default false,
  created_at timestamptz not null default now(),
  day date generated always as ((created_at at time zone 'Asia/Seoul')::date) stored,
  topic text check(topic in ('가격','이용 방법','위치','입고·일정','기타 안내')),
  answer text check (char_length(answer) between 1 and 400),
  answered_at timestamptz,
  ticket_hash text check(char_length(ticket_hash)=64),
  check ((answer is null)=(answered_at is null)),
  check (case when kind='inquiry' then topic is not null and ticket_hash is not null
         else topic is null and ticket_hash is null and answer is null end),
  unique(slug,day,kind,qa,session_key)
);
create index briclog_live_inbox_idx on public.briclog_live_events(slug,created_at desc) where kind='inquiry';
create unique index briclog_live_ticket_idx on public.briclog_live_events(slug,ticket_hash) where ticket_hash is not null;
alter table public.briclog_live_links enable row level security;
alter table public.briclog_live_events enable row level security;
revoke all on public.briclog_live_links,public.briclog_live_events from public,anon,authenticated;
grant select, insert, update on public.briclog_live_links,public.briclog_live_events to service_role;
create view public.briclog_live_counts with (security_invoker = true) as
select slug,day,source,qa,
 count(*) filter(where kind='view') as "view",
 count(*) filter(where kind='directions') as directions,
 count(*) filter(where kind='website') as website,
 count(*) filter(where kind='question_open') as question_open,
 count(*) filter(where kind='inquiry') as inquiry
from public.briclog_live_events
group by slug,day,source,qa;
revoke all on public.briclog_live_counts from public,anon,authenticated;
grant select on public.briclog_live_counts to service_role;
