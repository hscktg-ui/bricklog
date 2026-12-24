import {INDEX,KEYS,seoul,sourceOf} from '../live/core.mjs';

const blank=()=>Object.fromEntries(KEYS.map(k=>[k,0]));
const span=()=>({events:blank(),test:blank(),hubViews:0,testHubViews:0,bySource:[],active:0});
const add=(to,row)=>{
  for(const k of KEYS){
    const n=Number(row[k]??0);
    if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid count');
    to[k]+=n;
  }
};
const windows=[1,7,30];
const counts=()=>Object.fromEntries(windows.map(n=>[n,blank()]));

// Summarize the service, with drill-down only for links belonging to the viewer.
// No receipts, answer content, member details or cross-account identifiers leave this boundary.
export function linkOverview({now,uid,inventory,activity,pending,own}){
  if(!uid||!Number.isFinite(now))throw Error('Missing context');
  const dates=Array.from({length:30},(_,i)=>seoul(now-i*86400000));
  const periods=Object.fromEntries(windows.map(n=>[n,span()]));
  const active=new Map(windows.map(n=>[n,new Set()]));
  const sources=new Map(windows.map(n=>[n,new Map()]));
  const registered=new Set(),published=new Set(),accounts=new Set(),owners=new Set();
  let expired=0;
  for(const link of inventory){
    if(link.slug===INDEX)continue;
    registered.add(link.slug);
    accounts.add(link.owner_id);
    if(link.published===true){
      published.add(link.slug);
      owners.add(link.owner_id);
      if(link.fresh_until&&Date.parse(link.fresh_until)<=now)expired++;
    }
  }
  const mine=new Map();
  for(const l of own){
    if(l.owner_id!==uid||!registered.has(l.slug))continue;
    mine.set(l.slug,{slug:l.slug,title:l.title,published:l.published,updatedAt:l.updated_at,
      expired:!!(l.published&&l.fresh_until&&Date.parse(l.fresh_until)<=now),periods:counts(),waiting:0});
  }
  for(const row of activity){
    const age=dates.indexOf(row.day);
    if(age<0||typeof row.qa!=='boolean')continue;
    if(row.slug!==INDEX&&!registered.has(row.slug))continue;
    for(const n of windows){
      if(age>=n)continue;
      const p=periods[n];
      if(row.slug===INDEX){
        p[row.qa?'testHubViews':'hubViews']+=Number(row.view||0);
        continue;
      }
      if(row.qa){add(p.test,row);continue}
      add(p.events,row);
      const local=mine.get(row.slug);
      if(local)add(local.periods[n],row);
      if(Number(row.view)>0)active.get(n).add(row.slug);
      const key=sourceOf(row.source);
      const group=sources.get(n);
      if(!group.has(key))group.set(key,{source:key,...blank()});
      add(group.get(key),row);
    }
  }
  for(const n of windows){
    periods[n].active=active.get(n).size;
    periods[n].bySource=Array.from(sources.get(n).values()).sort((a,b)=>b.inquiry-a.inquiry||b.view-a.view);
    periods[n].from=dates[n-1];
  }
  let waiting=0,older=0;
  for(const row of pending){
    const age=now-Date.parse(row.created_at);
    if(row.qa!==false||row.kind!=='inquiry'||row.answered_at!=null||!registered.has(row.slug)||
      !Number.isFinite(age)||age<0||age>30*86400000)continue;
    waiting++;if(age>=86400000)older++;
    const local=mine.get(row.slug);if(local)local.waiting++;
  }
  return {
    asOf:new Date(now).toISOString(),today:dates[0],
    registered:registered.size,published:published.size,accounts:accounts.size,publishers:owners.size,
    expired,waiting,older,periods,mine:[...mine.values()].sort((a,b)=>b.waiting-a.waiting||a.title.localeCompare(b.title,'ko'))
  };
}
