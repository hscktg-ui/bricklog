// Node 24. Exercise the actual request handler, HTTP guards, aggregation, model
// parameters and output validation. Only the three external boundaries are fakes.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {LINKS, EVENTS, INDEX, ORDER, seoul} from '../lib/live/core.mjs';

const stub='data:text/javascript,'+encodeURIComponent(`
  export const state={};
  export const requireVerifiedUser=async()=>({user:state.user});
  export const createServiceSupabase=()=>state.db;
  export const getOpenAIClient=()=>state.client;
`);
const mocked=['@/lib/api/auth','@/lib/supabase/server','@/lib/llm/openaiSdk'];
const hooks=registerHooks({
  resolve(specifier,context,next){
    if(mocked.includes(specifier))return {url:stub,shortCircuit:true};
    if(specifier.startsWith('@/')){
      const path=specifier.slice(2)+(/\.m?js$/.test(specifier)?'':'.js');
      return {url:new URL('../'+path,import.meta.url).href,format:'module',shortCircuit:true};
    }
    const resolved=next(specifier,context);
    return /\/app\/api\/live\/action(?:s|-runs)\/route\.js$/.test(resolved.url)?{...resolved,format:'module'}:resolved;
  },
});
const {state}=await import(stub);
const {POST}=await import('../app/api/live/actions/route.js');
const {POST:changeRun}=await import('../app/api/live/action-runs/route.js');
hooks.deregister();

const uid='private-owner', counts='briclog_live_counts', foreign='foreign-store';
const cache='briclog_live_action_picks',offers='briclog_live_action_offers';
const reportRpc='briclog_action_report',changeRpc='briclog_change_action_run';
const offerWrite={table:offers,onConflict:'owner_id,slug,goal,qa'};
const pickWrite={table:cache,onConflict:'owner_id,slug,goal'};
const titles=['운정점','식사점','삼송점','일산호수공원점'];
const rows={
  [cache]:[],[offers]:[],
  [LINKS]:[...ORDER,INDEX,foreign].map((slug,i)=>({
    slug,title:titles[i]||'private-title',owner_id:slug===foreign?'private-other':uid,
    published:true,fresh_until:null,map_url:'https://private-map.invalid/',notice:'private-notice',
    website:'https://private-web.invalid/',address:'private-address',updated_at:'2026-12-24T04:00:00Z',
  })),
  [counts]:ORDER.map(slug=>({slug,day:'2026-12-24',source:'qr',qa:true,
    view:1,directions:1,website:1,question_open:1,inquiry:1})),
  [EVENTS]:ORDER.map((slug,i)=>({slug,qa:true,kind:'inquiry',topic:'이용 방법',id:'private-event-'+i,
    created_at:'2026-12-24T04:00:00Z',answered_at:null,answer:null,ticket_hash:'private-ticket',session_key:'private-session'})),
};
const reads=[],writes=[],calls=[],reports=[],changes=[],history=[];
let failTable='',badChoice=false,changeAllowed=true;
state.db={
  async rpc(proc,params){
    if(proc===changeRpc){
      changes.push(params);
      return proc===failTable?{data:null,error:{message:'private-database-failure'}}:{data:changeAllowed,error:null};
    }
    if(proc!==reportRpc)throw Error('unknown RPC');
    reports.push(params);
    reads.push(reportRpc);
    if(proc===failTable)return {data:null,error:{message:'private-database-failure'}};
    const {p_owner,p_slugs,p_qa,p_goal}=params;
    // Deliberately reverse the RPC order. Reports must be matched by slug.
    const data=[...p_slugs].reverse().map(slug=>{
      const matches=r=>r.slug===slug&&r.owner_id===p_owner&&r.qa===p_qa&&r.goal===p_goal;
      const row=rows[offers].find(r=>matches(r)&&seoul(Date.parse(r.picked_at))===seoul(Date.now()));
      const runs=history.filter(matches).map(r=>r.run);
      const offer=row&&!runs.some(r=>!r.completed)?{code:row.code,headline:row.headline,pickedAt:row.picked_at}:null;
      return {slug,offer,runs};
    });
    if(failTable==='incomplete-report')data.pop();
    return {data,error:null};
  },
  from(table){
    let data=rows[table],fields='*';
    const write=()=>{writes.push(table);throw Error('unexpected write')};
    return {
      update:write,insert:write,delete:write,
      upsert(batch,options){
        if(table!==cache&&table!==offers)return write();
        if(table===failTable)return {error:{message:'private-database-failure'}};
        writes.push({table,onConflict:options.onConflict});
        for(const item of batch){
          const same=data.find(x=>options.onConflict.split(',').every(k=>x[k]===item[k]));
          if(same)Object.assign(same,item);
          else data.push({...item});
        }
        return {error:null};
      },
      select(keys){fields=keys;return this},
      eq(key,value){data=data.filter(x=>x[key]===value);return this},
      is(key,value){return this.eq(key,value)},
      in(key,values){data=data.filter(x=>values.includes(x[key]));return this},
      gte(key,value){data=data.filter(x=>Date.parse(x[key])>=Date.parse(value));return this},
      lte(key,value){data=data.filter(x=>Date.parse(x[key])<=Date.parse(value));return this},
      order(){return this},
      range(start,end){data=data.slice(start,end+1);return this},
      then(resolve){
        reads.push(table);
        if(table===failTable)return resolve({error:{message:'private-database-failure'},data:null});
        const selected=fields==='*'?data:data.map(row=>Object.fromEntries(fields.split(',').map(key=>[key,row[key]])));
        resolve({error:null,data:selected});
      },
    };
  },
};
state.client={responses:{async create(params){
  calls.push(params);
  const props=params.text.format.schema.properties;
  const picks=Object.fromEntries(Object.entries(props).map(([key,rule])=>[key,rule.enum.at(-1)]));
  if(badChoice)picks[Object.keys(picks)[0]]='private-untrusted-choice';
  return {status:'completed',output_text:JSON.stringify(picks)};
}}};

const base={slugs:ORDER,qa:false,goal:'inquiry',ai:false};
async function send(patch={},status=200,origin='https://example.invalid'){
  const request=new Request('https://example.invalid/api/live/actions',{
    method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({...base,...patch}),
  });
  const response=await POST(request);
  const body=await response.json();
  assert.equal(response.status,status,JSON.stringify(body));
  assert.match(response.headers.get('cache-control'),/private.*no-store/);
  assert.equal(body.ok,status===200);
  assert.doesNotMatch(JSON.stringify(body),/private-|foreign-store|session_key|ticket_hash/);
  if(status!==200)assert.equal(body.items,undefined);
  return body;
}

const start={action:'start',slug:ORDER[0],qa:true,goal:'inquiry',code:'reply',pickedAt:'2026-12-24T15:00:00.000Z'};
const cancel={action:'cancel',slug:ORDER[0],qa:true,goal:'inquiry',id:'1f533b2d-12de-40f6-811e-7c911b776c87'};
async function change(payload,status,headers={}){
  const request=new Request('https://example.invalid/api/live/action-runs',{
    method:'POST',headers:{origin:'https://example.invalid','content-type':'application/json',...headers},
    body:JSON.stringify(payload),
  });
  const response=await changeRun(request);
  const body=await response.json();
  assert.equal(response.status,status,JSON.stringify(body));
  assert.match(response.headers.get('cache-control'),/private.*no-store/);
  assert.equal(body.ok,status===200);
  assert.doesNotMatch(JSON.stringify(body),/private-|session_key|ticket_hash|owner_id/);
}

const originalNow=Date.now, midnight=Date.parse('2026-12-24T15:00:00Z');
let clock=midnight;
Date.now=()=>clock;
try{
  await send({},401);
  await change(start,401);
  state.user={id:uid};
  for(const patch of [
    {slugs:[]},{slugs:[INDEX]},{slugs:[ORDER[0],ORDER[0]]},{slugs:['bad?slug']},
    {slugs:Array.from({length:9},(_,i)=>'shop-'+i)},{goal:'__proto__'},
    {qa:'true'},{ai:1},{qa:undefined},{owner_id:'private-other'},
  ])await send(patch,400);
  await send({},400,'https://another.invalid');
  assert.deepEqual(reads,[]);
  await send({slugs:[ORDER[0],foreign]},404);
  await send({slugs:['absent-store']},404);
  assert.ok(reads.every(t=>t===LINKS));
  for(failTable of [LINKS,EVENTS,counts,reportRpc,'incomplete-report'])await send({},503);
  failTable='';

  const basic=await send();
  assert.deepEqual(reports.at(-1),{p_owner:uid,p_goal:'inquiry',p_slugs:ORDER,p_qa:false});
  assert.ok(basic.items.every(x=>x.offer===null&&Array.isArray(x.runs)&&!x.runs.length&&!x.learning));
  assert.equal(basic.mode,'basic');
  assert.equal(basic.qa,false);
  assert.deepEqual([basic.start,basic.end],['2026-12-19','2026-12-25']);
  assert.deepEqual(basic.items.map(x=>x.slug).sort(),[...ORDER].sort());
  assert.ok(basic.items.every(x=>x.baseline===0&&x.target==='share'));
  assert.equal(calls.length,0);

  const qa=await send({qa:true,ai:true});
  assert.equal(qa.mode,'ai');
  assert.equal(qa.qa,true);
  assert.equal(qa.items.length,4);
  assert.ok(qa.items.every(x=>x.target==='inbox'&&x.baseline===1));
  assert.equal(calls.length,1);
  assert.ok(qa.items.every(x=>!('script' in x)));
  assert.deepEqual(reports.at(-1),{p_owner:uid,p_goal:'inquiry',p_slugs:ORDER,p_qa:true});
  assert.deepEqual(writes,[offerWrite]);
  assert.equal(rows[cache].length,0);
  assert.equal(rows[offers].length,4);
  for(const item of qa.items){
    const row=rows[offers].find(o=>o.slug===item.slug);
    assert.deepEqual([row.owner_id,row.goal,row.qa,row.code,row.metric,row.baseline],[uid,'inquiry',true,item.code,'pending30',1]);
    assert.deepEqual(item.offer,{code:row.code,headline:row.headline,pickedAt:row.picked_at});
  }
  // A QA offer is visible after a reload but never under the real-data tab.
  assert.ok((await send({qa:true})).items.every(item=>item.offer?.code==='reply'));
  assert.ok((await send()).items.every(item=>item.offer===null));
  const request={goal:'directions',slugs:[ORDER[1]]};
  const real=await send({...request,ai:true});
  assert.equal(real.mode,'ai');
  assert.equal(real.items.length,1);
  assert.equal(real.items[0].slug,ORDER[1]);
  assert.equal(real.items[0].target,'share');
  assert.equal(calls.length,2);
  const choice=Object.values(calls[1].text.format.schema.properties)[0].enum.at(-1);
  assert.equal(real.items[0].code,choice);
  assert.deepEqual(writes.filter(w=>w.table!==offers),[pickWrite]);
  assert.equal(rows[cache].length,1);
  const pick=rows[cache][0];
  const offer=rows[offers].find(o=>!o.qa);
  assert.deepEqual(Object.keys(offer).sort(),['baseline','channel','code','goal','headline','label','metric','owner_id','picked_at','qa','slug','topic']);
  assert.deepEqual([offer.owner_id,offer.slug,offer.goal,offer.code,offer.channel,offer.metric],
    [uid,ORDER[1],request.goal,choice,real.items[0].source,'view']);
  assert.deepEqual(real.items[0].offer,{code:choice,headline:offer.headline,pickedAt:offer.picked_at});
  assert.equal(rows[offers].length,5);
  assert.deepEqual(Object.keys(pick).sort(),['code','day','goal','owner_id','picked_at','signature','slug']);
  assert.deepEqual([pick.owner_id,pick.slug,pick.goal,pick.day,pick.code],[uid,ORDER[1],request.goal,basic.end,choice]);
  assert.ok(pick.signature&&Number.isFinite(Date.parse(pick.picked_at)));

  // A single-store AI selection survives when that store is in a different
  // slot in the admin's multi-store view. No additional model call is needed.
  clock+=30000;
  const saved=await send(request);
  assert.equal(saved.mode,'saved');
  assert.equal(saved.items[0].code,choice);
  assert.deepEqual(saved.items[0].offer,real.items[0].offer);
  const partial=await send({goal:request.goal});
  assert.equal(partial.mode,'mixed');
  assert.deepEqual(partial.items.filter(i=>i.offer).map(i=>i.slug),[ORDER[1]]);
  assert.equal(partial.items.find(item=>item.slug===pick.slug).code,choice);
  assert.equal((await send({...request,goal:'inquiry'})).mode,'basic');
  assert.equal((await send({...request,qa:true})).mode,'basic');
  assert.equal((await send({...request,slugs:[ORDER[2]]})).mode,'basic');
  pick.owner_id='private-other';
  assert.equal((await send(request)).mode,'basic');
  pick.owner_id=uid;
  pick.code='private-unknown-action';
  assert.equal((await send(request)).mode,'basic');
  pick.code=choice;
  failTable=cache;
  assert.equal((await send(request)).mode,'basic');
  failTable='';
  // Record a view via the same channel. The code is still eligible, but
  // the stored evidence differs so the recommendation must be recomputed.
  rows[counts].push({slug:pick.slug,source:real.items[0].source,day:basic.end,qa:false,
    view:1,directions:0,website:0,question_open:0,inquiry:0});
  assert.equal((await send(request)).mode,'basic');
  rows[counts].pop();
  clock=midnight+86400000;
  const tomorrow=await send(request);
  assert.equal(tomorrow.mode,'basic');
  assert.equal(tomorrow.items[0].offer,null);
  clock=midnight+30000;
  assert.equal((await send(request)).mode,'saved');
  assert.equal(calls.length,2);
  // Only this branch has answered its test inquiry. The response must
  // keep each choice paired with the correct store even after priority sorting.
  Object.assign(rows[EVENTS][1],{answered_at:'2026-12-24T06:00:00Z',answer:'private-answer'});
  const mixed=await send({qa:true,goal:'guide',ai:true});
  assert.equal(mixed.mode,'ai');
  assert.deepEqual(mixed.items.filter(x=>x.target==='edit').map(x=>x.slug),[ORDER[1]]);
  assert.equal(mixed.items.at(-1).slug,ORDER[1]);
  assert.equal(calls.length,3);
  for(const params of calls){
    assert.equal(params.store,false);
    assert.equal(params.text.format.strict,true);
    assert.equal(params.text.format.schema.additionalProperties,false);
    const prompt=JSON.stringify(params.input);
    for(const token of [...titles,'private-','grabgo-','answered_at','created_at','session_key','ticket_hash','owner_id'])
      assert.ok(!prompt.includes(token),'unexpected prompt field '+token);
  }
  assert.deepEqual(writes.filter(w=>w.table===offers),[offerWrite,offerWrite,offerWrite]);
  const priorOffers=structuredClone(rows[offers]);
  badChoice=true;
  const invalid=await send({ai:true});
  assert.equal(invalid.mode,'fallback');
  // The fallback is the same deterministic recommendation/evidence fields.
  // The measured asOf and the future equal-time review deliberately advance.
  const stable=item=>{const {asOf,compareAsOf,...measurement}=item.measurement;return {...item,measurement}};
  assert.deepEqual(invalid.items.map(stable),basic.items.map(stable));
  for(const item of invalid.items){
    assert.equal(item.measurement.asOf,invalid.asOf);
    assert.equal(item.measurement.compareAsOf,new Date(Date.parse(invalid.asOf)+7*86400000).toISOString());
  }
  const client=state.client;
  state.client=null;
  assert.equal((await send({ai:true})).mode,'fallback');
  const beforeLimit=reads.length;
  await send({ai:true},429);
  assert.equal(reads.length,beforeLimit);
  assert.equal(calls.length,4);
  assert.deepEqual(writes.filter(w=>w.table!==offers),[pickWrite]);
  assert.equal(rows[cache].length,1);
  assert.deepEqual(rows[offers],priorOffers);
  assert.deepEqual(writes.filter(w=>w.table===offers),[offerWrite,offerWrite,offerWrite]);

  // Only the authenticated owner and an opaque reference to a prior offer
  // reach the write RPC. No client metric, execution time or sales data.
  assert.deepEqual(changes,[]);
  for(const patch of [
    {slug:INDEX},{slug:'invalid/slug'},{action:'edit'},{goal:'__proto__'},{qa:'true'},
    {pickedAt:'not-a-date'},{code:''},{pickedAt:undefined},{baseline:0},{owner_id:'private-other'},
    {startedAt:start.pickedAt},{channel:'blog'},{id:cancel.id}
  ])await change({...start,...patch},400);
  await change({...cancel,id:'not-a-uuid'},400);
  await change({...cancel,pickedAt:start.pickedAt},400);
  await change(start,400,{origin:'https://another.invalid'});
  await change(start,400,{'content-type':'text/plain'});
  assert.deepEqual(changes,[]);
  await change(start,200);
  assert.deepEqual(changes[0],{
    p_owner:uid,p_slug:start.slug,p_qa:true,p_goal:start.goal,p_action:'start',
    p_code:start.code,p_picked_at:start.pickedAt,p_id:null,
  });
  changeAllowed=false;
  await change(start,409); // duplicate, stale or unavailable offer
  await change({...cancel,slug:foreign},409);
  changeAllowed=true;
  await change(cancel,200);
  assert.deepEqual(changes.at(-1),{
    p_owner:uid,p_slug:cancel.slug,p_qa:true,p_goal:cancel.goal,p_action:'cancel',
    p_code:null,p_picked_at:null,p_id:cancel.id,
  });
  failTable=changeRpc;
  await change({...start,qa:false,slug:pick.slug,goal:pick.goal,code:choice},503);
  assert.equal(changes.at(-1).p_qa,false);
  failTable='';
  assert.equal(changes.length,5);

  // An active measurement invalidates the corresponding same-day AI cache,
  // blocks double execution, and changes the facts supplied to the next model.
  clock+=61000;
  state.client=client;
  badChoice=false;
  const run={id:cancel.id,code:offer.code,headline:'saved action headline',label:offer.label,
    metric:offer.metric,channel:offer.channel,topic:null,startedAt:offer.picked_at,
    endsAt:new Date(midnight+7*86400000).toISOString(),completed:false,
    before:3,after:2,beforeTotal:3,afterTotal:3,views:2,directions:1,inquiries:0};
  history.push({slug:offer.slug,qa:false,owner_id:uid,goal:request.goal,run});
  const active=await send(request);
  assert.equal(active.mode,'basic');
  assert.equal(active.items[0].runs[0].id,run.id);
  assert.equal(active.items[0].offer,null);
  assert.ok(active.items[0].learning);
  assert.equal((await send({...request,qa:true})).items[0].runs.length,0);
  const next=await send({goal:request.goal,ai:true});
  const tracked=next.items.filter(i=>i.runs.length);
  assert.equal(tracked.length,1);
  assert.equal(tracked[0].slug,offer.slug);
  assert.equal(tracked[0].offer,null);
  assert.notEqual(tracked[0].code,offer.code);
  const input=JSON.parse(calls.at(-1).input.find(m=>m.role==='user').content);
  assert.equal(Object.values(input.stores).filter(store=>store.executionHistory?.length).length,1);
  const feedback=input.stores.s1.executionHistory[0];
  assert.deepEqual([feedback.completed,feedback.before,feedback.after,feedback.channel],[false,3,2,offer.channel]);
  for(const token of [run.id,run.headline,run.startedAt,run.endsAt,uid,offer.slug])
    assert.ok(!JSON.stringify(input).includes(token),'unnecessary execution details in model request: '+token);

  run.after=null;
  await send(request,503); // An unreadable count must not become zero.
  run.after=2;
  failTable=offers;
  const unsaved=await send({slugs:[ORDER[2]],goal:'guide',ai:true,qa:true});
  assert.equal(unsaved.offerFailed,true);
  assert.equal(unsaved.items[0].offer,null);
}finally{
  Date.now=originalNow;
}
console.log('PASS · actions API, execution guards, QA offers, owner isolation, mixed cache, KST, fallback and DB failures');
