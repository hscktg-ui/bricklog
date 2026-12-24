// Node 24. Exercise the actual request handler, HTTP guards, aggregation, model
// parameters and output validation. Only the three external boundaries are fakes.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {LINKS, EVENTS, INDEX, ORDER} from '../lib/live/core.mjs';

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
    return resolved.url.endsWith('/app/api/live/actions/route.js')?{...resolved,format:'module'}:resolved;
  },
});
const {state}=await import(stub);
const {POST}=await import('../app/api/live/actions/route.js');
hooks.deregister();

const uid='private-owner', counts='briclog_live_counts', foreign='foreign-store';
const titles=['운정점','식사점','삼송점','일산호수공원점'];
const rows={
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
const reads=[],writes=[],calls=[];
let failTable='',badChoice=false;
state.db={
  from(table){
    let data=rows[table],fields='*';
    const write=()=>{writes.push(table);throw Error('unexpected write')};
    return {
      update:write,upsert:write,insert:write,delete:write,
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

const originalNow=Date.now;
Date.now=()=>Date.parse('2026-12-24T15:00:00Z'); // midnight, Dec 25 in Seoul
try{
  await send({},401);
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
  for(failTable of [LINKS,EVENTS,counts])await send({},503);
  failTable='';

  const basic=await send();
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
  const real=await send({ai:true,goal:'directions',slugs:[ORDER[1]]});
  assert.equal(real.mode,'ai');
  assert.equal(real.items.length,1);
  assert.equal(real.items[0].slug,ORDER[1]);
  assert.equal(real.items[0].target,'share');
  assert.equal(calls.length,2);
  const choice=Object.values(calls[1].text.format.schema.properties)[0].enum.at(-1);
  assert.equal(real.items[0].code,choice);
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
  badChoice=true;
  const invalid=await send({ai:true});
  assert.equal(invalid.mode,'fallback');
  assert.deepEqual(invalid.items,basic.items);
  state.client=null;
  assert.equal((await send({ai:true})).mode,'fallback');
  const beforeLimit=reads.length;
  await send({ai:true},429);
  assert.equal(reads.length,beforeLimit);
  assert.deepEqual(writes,[]);
}finally{
  Date.now=originalNow;
}
console.log('PASS · sales actions API ownership, QA split, 4-store batch, KST, prompt privacy, fallback and DB failures');
