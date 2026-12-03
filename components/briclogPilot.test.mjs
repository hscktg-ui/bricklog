import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBatch, copiedChannel, isAllowed } from './briclogPilotCore.mjs';
import { deliver, handlePost } from './briclogPilotServer.mjs';
const id=()=>crypto.randomUUID();
const r={actor:id(),visit:id(),grant:id(),attempt:id(),draft:id(),brand:id(),topic:'flower_care',sector:'flower'};
const a={op:'copy',platform:'ios',grant:r.grant,self:id(),brand:id(),item:id(),attempt:id(),
  rev:'2026-12-03T00:00:00.300123+00:00',channel:'place',topic:'flower_care',result:'ok'};
const url='https://briclog.ai/api/briclog-pilot';
const req=(body=a,more={})=>new Request(url,{method:'POST',body:JSON.stringify(body),headers:{
  'content-type':'application/json',host:'briclog.ai',origin:'https://briclog.ai','sec-fetch-site':'same-origin',...more}});
function mock(overrides={}){
  return {live:()=>true,auth:async()=>({id:a.self}),claim:async op=>op==='check'?{valid:true}:r,
    send: async()=>true,...overrides};
}
test('strict key and value allowlist',()=>{
  assert(isAllowed(a));
  for(const x of [{text:'sentinel'},{event:'bl_store_copied'},{audience:'qa'},{item:'sentinel'},
    {brand:' '},{result:'a raw Error'},{topic:'__proto__'},{self:null},{grant:'bad'},{op:'constructor'}])
     assert(!isAllowed({...a,...x}));
});
test('one request and one terminal event without product identifiers',()=>{
 const [req,copy]=buildBatch(a,{...r,untrusted:'sentinel'});
 assert.equal(req.event,'bl_copy_requested');assert.equal(copy.event,'bl_store_copied');
 assert.equal(req.properties.attempt_key,copy.properties.attempt_key);
 for (const field of ['self','brand','item','grant','attempt','rev'])assert(!JSON.stringify(copy).includes(a[field]));
 assert(!JSON.stringify(copy).includes('sentinel'));
 assert.equal(copy.uuid[14],'7');assert.notEqual(copy.uuid,req.uuid);
});
test('denied clipboard is never a success',()=>{
 const result=buildBatch({...a,result:'clipboard_denied'},r);
 assert.equal(result[1].event,'bl_step_failed');assert.equal(result[1].properties.stage,'store_copy');
});
test('QA cannot become a store copy',()=>{
 const rows=buildBatch({op:'qa',result:'ok'},{...r,sector:'unknown'});
 assert.deepEqual(rows.map(x=>x.event),['bl_entered','bl_example_copied']);
 assert(rows.every(x=>x.properties.audience==='qa' && x.options.process_person_profile===false));
});
test('missing record, wrong topic or alias of database ID is refused',()=>{
 for(const x of [{draft:'invalid'},{brand:a.brand},{topic:'buy_guide'},{actor:a.self}])
   assert.equal(buildBatch(a,{...r,...x}).length,0);
});
test('only a single exact full copy is eligible',()=>{
 const f={id:id(),ready:true,candidates:['title and full text']};
 assert.equal(copiedChannel('title',['blog'],{blog:f}),null);
 assert.equal(copiedChannel(f.candidates[0],['blog','place'],{blog:f,place:f}),null);
 assert.equal(copiedChannel(f.candidates[0],['place'],{place:f}),'place');
});
test('no auth, wrong account, off, withdrawal or unavailable member prevent sending',async()=>{
 for(const rule of [{live:()=>false},{auth:async()=>null},{auth:async()=>({id:id()})},
   {auth:async()=>({id:a.self,is_anonymous:true})},{claim:async()=>null},
   {claim:async op=>op==='check'?null:r}]){
  let sends=0;
  const response=await handlePost(req(),mock({...rule,send:()=>{sends++;}}));
  assert(!response.ok);assert.equal(sends,0);
 }
});
test('foreign origin, opt-out, extra content and oversize bodies stop before identity checks',async()=>{
 for(const request of [req(a,{origin:'https://example.invalid'}),req(a,{'sec-gpc':'1'}),req(a,{dnt:'1'}),
     req({...a,text:'sentinel'}),req({text:'x'.repeat(1200)})]){
  let checks=0;
  const result=await handlePost(request,mock({auth:async()=>{checks++;}}));
  assert(!result.ok);assert.equal(checks,0);
 }
});
test('valid copy gets a true per-event acknowledgment',async()=>{
 const send=events=>deliver(events,'phc_'+'a'.repeat(40),async(endpoint,config)=>{
   assert.equal(endpoint,'https://us.i.posthog.com/i/v1/analytics/events');
   const {batch}=JSON.parse(config.body);
   return Response.json({results:Object.fromEntries(batch.map(e=>[e.uuid,{result:'ok'}]))});
 });
 assert.equal((await handlePost(req(),mock({send}))).status,200);
});
test('HTTP 200 without results is not success; 402 and thrown errors never leak',async()=>{
 for (const outcome of [new Response('{}'),new Response('',{status:402}),null]){
   const send=e=>deliver(e,'phc_'+'a'.repeat(40),async()=>{if (!outcome) throw Error('sentinel');return outcome});
   const response=await handlePost(req(),mock({send}));
   assert(!response.ok);assert(!(await response.text()).includes('sentinel'));
 }
});

test('preview, local fallback and withheld revisions cannot be store copies', async()=>{
 const {canMeasureCopy} = await import("./briclogPilotCore.mjs");
 assert(canMeasureCopy({_meta:{publishReady:true}}));
 for (const props of [{preview:true},{isPreview:true},{deliveryPreview:true},{draftFallback:true},
     {sample:true},{publishReady:false},{outputWithheld:true},{placeholderWithheld:true},
     {generationMode:'local_guide_preview'},{localGuidePreview:true}]) {
   assert(!canMeasureCopy(props));
   assert(!canMeasureCopy({_meta:props}));
 }
});
test('after a successful copy suggest a different material without making an event',async()=>{
 const {nextTopicHint,TOPICS} = await import("./briclogPilotCore.mjs");
 for (const sector of ['flower','furniture','other']) {
  for(const [topic,label] of Object.entries(TOPICS)){
    const text = nextTopicHint(topic,sector);
    if(topic==='other') assert(text.includes('자동 판정하지 않습니다'));
    else {assert(!text.includes(label)); assert(text.includes('같은 브랜드'));}
  }
 }
 assert(nextTopicHint('buy_guide','flower').includes(TOPICS.flower_care));
 assert(nextTopicHint('event_notice','furniture').includes(TOPICS.visit_guide));
});
test('allow returns only the selected sector and a short-lived grant after acceptance',async()=>{
 const data={self:a.self,platform:a.platform,op:"allow",agreement:"pilot_us_202612_r1"};
 const res=await handlePost(req(data),mock());
 assert.deepEqual(await res.json(),{state:'accepted',sector:r.sector,grant:r.grant});
 const no=await handlePost(req(data),mock({claim:async()=>null}));
 assert(!(await no.text()).includes(r.sector));
});

test('roster label is stable per selected store and independent of analytics',async()=>{
  const {storeReference}=await import('./briclogPilotCore.mjs');
  const owner="11111111-1111-4111-8111-111111111111",brand="22222222-2222-4222-8222-222222222222";
  const ref=await storeReference(owner,brand);
  assert.equal(ref,"E82E-F0E0-E38D");
  assert.notEqual(await storeReference(id(),brand),ref);
  assert.notEqual(await storeReference(owner,id()),ref);
  assert.equal(await storeReference("guest",brand),null);
  assert.equal(await storeReference(owner,""),null);
  assert(!isAllowed({...a,ref}));
  assert(!JSON.stringify(buildBatch(a,{...r,ref})).includes(ref));
});
test('participant guide does not echo requests or load trackers',async()=>{
  const {GET}=await import('../app/pilot/route.js');
  const res=GET(new Request("https://briclog.ai/pilot?sample=sentinel"));
  const body=await res.text();
  assert.equal(res.headers.get("Referrer-Policy"),"no-referrer");
  assert.match(body,/pilot=1&amp;auth=login/);
  assert.doesNotMatch(body,/<script|<iframe|<form|sentinel|https?:\/\//i);
});
