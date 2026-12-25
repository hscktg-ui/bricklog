-- Server-only recommendation snapshots and execution receipts. No customer text,
-- contact data, session identifiers, or model-authored copy is stored here.
create table public.briclog_live_action_offers (
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null references public.briclog_live_links(slug) on delete cascade,
  goal text not null check (goal in ('inquiry','directions','guide')),
  qa boolean not null,
  code text not null check (char_length(code) between 1 and 48),
  headline text not null check (char_length(headline) between 1 and 160),
  metric text not null check (metric in ('view','directions','website','question_open','inquiry','topic','pending30')),
  label text not null check (char_length(label) between 1 and 80),
  channel text check (channel in ('naver','blog','kakao','instagram','qr')),
  topic text check (topic in ('가격','이용 방법','위치','입고·일정','기타 안내')),
  baseline bigint not null check (baseline >= 0),
  picked_at timestamptz not null,
  check ((metric='topic')=(topic is not null)),
  primary key (owner_id,slug,goal,qa)
);
create index briclog_action_offer_slug on public.briclog_live_action_offers(slug);

create table public.briclog_live_action_runs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null references public.briclog_live_links(slug) on delete cascade,
  goal text not null check (goal in ('inquiry','directions','guide')),
  qa boolean not null,
  code text not null, headline text not null, metric text not null, label text not null,
  channel text, topic text, baseline bigint not null check (baseline>=0),
  picked_at timestamptz not null,
  started_at timestamptz not null, ends_at timestamptz not null,
  cancelled_at timestamptz,
  check (ends_at > started_at),
  unique(owner_id,slug,goal,qa,picked_at)
);
create index briclog_runs_recent on public.briclog_live_action_runs(slug,owner_id,goal,qa,started_at desc)
  where cancelled_at is null;
create index briclog_runs_slug on public.briclog_live_action_runs(slug);
create index briclog_events_run_window on public.briclog_live_events(slug,qa,created_at);

alter table public.briclog_live_action_offers enable row level security;
alter table public.briclog_live_action_runs enable row level security;
revoke all on public.briclog_live_action_offers,public.briclog_live_action_runs from public,anon,authenticated,service_role;
grant select, insert, update on public.briclog_live_action_offers to service_role;
grant select, insert on public.briclog_live_action_runs to service_role;
grant update(cancelled_at) on public.briclog_live_action_runs to service_role;

-- The browser can only reference an existing verified recommendation. Serialize
-- confirmations and cancellations for one store, even across browser tabs.
create function public.briclog_change_action_run(
  p_owner uuid, p_slug text, p_goal text, p_qa boolean, p_action text,
  p_code text, p_picked_at timestamptz, p_id uuid
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  rec public.briclog_live_action_offers%rowtype;
  t timestamptz;
begin
  perform 1 from public.briclog_live_links l
   where l.owner_id=p_owner and l.slug=p_slug and l.slug<>'grabgo-index' for update;
  if not found then return false; end if;
  t:=clock_timestamp();
  if p_action='cancel' then
    update public.briclog_live_action_runs set cancelled_at=t
      where id=p_id and owner_id=p_owner and slug=p_slug and goal=p_goal and qa=p_qa
        and cancelled_at is null;
    return found;
  end if;
  if p_action is distinct from 'start' then return false; end if;
  select * into rec from public.briclog_live_action_offers
    where owner_id=p_owner and slug=p_slug and goal=p_goal and qa=p_qa
      and code=p_code and picked_at=p_picked_at and picked_at<=t
      and (picked_at at time zone 'Asia/Seoul')::date=(t at time zone 'Asia/Seoul')::date
    for update;
  if not found then return false; end if;
  if exists(select 1 from public.briclog_live_action_runs r where r.owner_id=p_owner
      and r.slug=p_slug and r.goal=p_goal and r.qa=p_qa
      and (r.picked_at=p_picked_at or (r.cancelled_at is null and r.ends_at>t))) then return false; end if;
  insert into public.briclog_live_action_runs
    (owner_id,slug,goal,qa,code,headline,metric,label,channel,topic,baseline,picked_at,started_at,ends_at)
  values (p_owner,p_slug,p_goal,p_qa,rec.code,rec.headline,rec.metric,rec.label,rec.channel,rec.topic,
    rec.baseline,rec.picked_at,t,t+case when rec.metric='pending30' then interval '24 hours' else interval '168 hours' end);
  return true;
end;
$$;

-- Same source / same metric, adjacent half-open windows anchored to the actual
-- confirmation instant. A pending balance is a stock, not a flow. Reconstruct
-- it at the cutoff so a later answer cannot change a closed comparison.
create function public.briclog_action_report(p_owner uuid,p_slugs text[],p_qa boolean,p_goal text)
returns table(slug text, offer jsonb, runs jsonb)
language sql stable security invoker set search_path='' as $$
  select l.slug,
    (select jsonb_build_object('code',o.code,'headline',o.headline,'pickedAt',o.picked_at)
     from public.briclog_live_action_offers o
     where o.owner_id=p_owner and o.slug=l.slug and o.goal=p_goal and o.qa=p_qa
       and (o.picked_at at time zone 'Asia/Seoul')::date=(now() at time zone 'Asia/Seoul')::date
       and not exists(select 1 from public.briclog_live_action_runs x
         where x.owner_id=p_owner and x.slug=l.slug and x.qa=p_qa and x.goal=p_goal
           and (x.picked_at=o.picked_at or (x.cancelled_at is null and x.ends_at>now())))),
    coalesce((select jsonb_agg(jsonb_build_object(
      'id',r.id,'code',r.code,'headline',r.headline,'label',r.label,'metric',r.metric,
      'channel',r.channel,'topic',r.topic,'startedAt',r.started_at,'endsAt',r.ends_at,
      'completed',now()>=r.ends_at,
      'before',case when r.metric='pending30' then r.baseline else stats.pre end,
      'after',case when r.metric='pending30' then stats.balance else stats.post end,
      'beforeTotal',case when r.metric='pending30' then r.baseline else stats.before_total end,
      'afterTotal',case when r.metric='pending30' then stats.inbox_total else stats.after_total end,
      'views',stats.views,'directions',stats.directions,'inquiries',stats.inquiries
    ) order by r.started_at desc)
    from (
      select h.*,least(now(),h.ends_at) as cutoff
      from public.briclog_live_action_runs h where h.owner_id=p_owner and h.slug=l.slug
        and h.qa=p_qa and h.goal=p_goal and h.cancelled_at is null
      order by h.started_at desc limit 3
    ) r
    cross join lateral (
      select count(*) filter(where not e.later and e.matched) as pre,
        count(*) filter(where e.later and e.matched) as post,
        count(*) filter(where not e.later) as before_total,
        count(*) filter(where e.later) as after_total,
        count(*) filter(where e.later and e.kind='view') as views,
        count(*) filter(where e.later and e.kind='directions') as directions,
        count(*) filter(where e.later and e.kind='inquiry') as inquiries,
        count(*) filter(where e.kind='inquiry') as inbox_total,
        count(*) filter(where e.kind='inquiry' and (e.answered_at is null or e.answered_at>=r.cutoff)) as balance
      from (
        select v.kind,v.answered_at,v.created_at>=r.started_at as later,
          case when r.metric='topic' then v.kind='inquiry' and v.topic=r.topic else v.kind=r.metric end as matched
        from public.briclog_live_events v where v.slug=r.slug and v.qa=r.qa
          and (r.channel is null or v.source=r.channel)
          and v.created_at >= case when r.metric='pending30' then r.cutoff-interval '720 hours'
                                   else r.started_at-interval '168 hours' end
          and v.created_at < r.cutoff
      ) e
    ) stats), '[]'::jsonb)
  from public.briclog_live_links l
  where l.owner_id=p_owner and l.slug=any(p_slugs) and l.slug<>'grabgo-index'
    and cardinality(p_slugs) between 1 and 8;
$$;
revoke all on function public.briclog_change_action_run(uuid,text,text,boolean,text,text,timestamptz,uuid),
  public.briclog_action_report(uuid,text[],boolean,text) from public,anon,authenticated;
grant execute on function public.briclog_change_action_run(uuid,text,text,boolean,text,text,timestamptz,uuid),
  public.briclog_action_report(uuid,text[],boolean,text) to service_role;
