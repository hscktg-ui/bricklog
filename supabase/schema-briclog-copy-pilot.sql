-- Add-only. These relations are outside all app data tables and have no client grants.
create schema bl_copy_private;
revoke all on schema bl_copy_private from public, anon, authenticated;
grant usage on schema bl_copy_private to service_role;
create table bl_copy_private.switches (
  singleton boolean primary key default true check (singleton),
  qa_until timestamptz, pilot_open boolean not null default false
);
insert into bl_copy_private.switches(singleton) values (true);

create table bl_copy_private.members (
  slot smallint primary key check (slot between 1 and 10),
  uid uuid unique not null,
  actor uuid unique not null default gen_random_uuid(),
  brand_key uuid not null default gen_random_uuid(),
  brand_ids uuid[] not null check(cardinality(brand_ids) > 0),
  sector text not null check(sector in ('flower','furniture','other')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null check(expires_at > starts_at),
  visit_key uuid, grant_key uuid, granted_at timestamptz, last_seen timestamptz
);
create table bl_copy_private.drafts (
  actor uuid not null references bl_copy_private.members(actor) on delete cascade,
  root uuid not null, topic text not null, draft_key uuid not null default gen_random_uuid(),
  primary key(actor,root)
);
create table bl_copy_private.attempts (
  actor uuid not null references bl_copy_private.members(actor) on delete cascade,
  local_key uuid not null, primary key(actor,local_key),
  captured_at timestamptz not null default now()
);
alter table bl_copy_private.switches enable row level security;
alter table bl_copy_private.members enable row level security;
alter table bl_copy_private.drafts enable row level security;
alter table bl_copy_private.attempts enable row level security;
revoke all on all tables in schema bl_copy_private from public, anon, authenticated;
grant select, update on bl_copy_private.switches, bl_copy_private.members to service_role;
grant select, insert on bl_copy_private.attempts, bl_copy_private.drafts to service_role;

-- Invoker only. Application authenticates with auth.getUser() first.
-- Non-members, anonymous accounts and tests cannot issue a pilot event.
create function public.briclog_copy_pilot_v1(oper text, subject_id uuid, args jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  m bl_copy_private.members%rowtype;
  d bl_copy_private.drafts%rowtype;
  rt uuid;
  key_id uuid;
  allowed boolean;
  cnt integer;
  subject_topic text;
begin
  if oper='qa' and subject_id is null then
    -- Only a DB operator can arm this short window. Atomically consume once.
    update bl_copy_private.switches set qa_until=null
      where singleton and qa_until > now() and qa_until <= now()+interval '5 minutes';
    if not found then return null; end if;
    return jsonb_build_object('actor', gen_random_uuid(), 'visit', gen_random_uuid(),
           'sector','unknown','attempt',gen_random_uuid());
  end if;
  if subject_id is null then return null; end if;
  select * into m from bl_copy_private.members where uid=subject_id for update;
  if not found then return null; end if;
  if oper='stop' then
    update bl_copy_private.members set grant_key=null,visit_key=null,last_seen=null
      where uid=subject_id and grant_key=(args->>'grant')::uuid;
    return jsonb_build_object('stopped',true);
  end if;
  select pilot_open into allowed from bl_copy_private.switches where singleton;
  if not coalesce(allowed,false) or now()<m.starts_at or now()>=m.expires_at then return null; end if;
  if oper='allow' then
    if m.granted_at > now() - interval '10 seconds' then return null; end if;
    update bl_copy_private.members set visit_key=gen_random_uuid(), grant_key=gen_random_uuid(),
      granted_at=now(),last_seen=now() where uid=subject_id returning * into m;
    return jsonb_build_object('actor',m.actor,'visit',m.visit_key,'grant',m.grant_key,'sector',m.sector);
  end if;
  if m.grant_key is null or m.grant_key is distinct from (args->>'grant')::uuid
     or m.last_seen <= now()-interval '30 minutes' then return null; end if;
  if oper='check' then return jsonb_build_object('valid',true); end if;
  if oper <> 'copy' then return null; end if;
  if not coalesce((args->>'brand')::uuid=any(m.brand_ids),false) then return null; end if;
  subject_topic := args->>'topic';
  if subject_topic is null or subject_topic not in
      ('buy_guide','flower_care','event_notice','visit_guide','other') then return null; end if;
  select coalesce(i.generation_id,i.id) into rt
    from public.content_items i join public.brands b on b.id=i.brand_id
    where i.id=(args->>'item')::uuid and i.brand_id=(args->>'brand')::uuid
      and i.user_id=subject_id and b.user_id=subject_id and i.channel=args->>'channel'
      and i.updated_at = (args->>'rev')::timestamptz and length(trim(i.full_content))>0
      and exists(select 1 from public.content_versions v where v.content_item_id=i.id
         and v.user_id=subject_id and v.version_number=1 and v.source='generate');
  if rt is null then return null; end if;
  select count(*) into cnt from bl_copy_private.attempts
    where actor=m.actor and captured_at>now()-interval '1 hour';
  if cnt>=80 then return null; end if;
  select * into d from bl_copy_private.drafts where actor=m.actor and root=rt;
  if found and d.topic <> subject_topic then return null; end if;
  insert into bl_copy_private.attempts(actor,local_key) values(m.actor,(args->>'attempt')::uuid)
    on conflict do nothing;
  if not found then return null; end if;
  if d.draft_key is null then
    -- Channel variants of a selected topic share one anonymous unit in this pilot.
    select draft_key into key_id from bl_copy_private.drafts where actor=m.actor and topic=subject_topic limit 1;
    insert into bl_copy_private.drafts(actor,root,topic,draft_key)
      values(m.actor,rt,subject_topic,coalesce(key_id,gen_random_uuid())) returning * into d;
  end if;
  update bl_copy_private.members set last_seen=now() where uid=subject_id;
  return jsonb_build_object('actor',m.actor,'brand',m.brand_key,'visit',m.visit_key,
       'draft',d.draft_key,'topic',d.topic,'sector',m.sector,'attempt',gen_random_uuid());
end $$;
revoke all on function public.briclog_copy_pilot_v1(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.briclog_copy_pilot_v1(text, uuid, jsonb) to service_role;
