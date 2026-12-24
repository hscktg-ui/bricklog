import assert from 'node:assert/strict';
import {linkOverview} from '../lib/admin/linkOverview.mjs';
import {checkPublished} from '../lib/admin/checkPublished.mjs';
import {liveQrSvg} from '../lib/live/qr.mjs';

const now=Date.parse('2026-12-23T15:00:00Z'); // KST midnight
const day=86400000;
const iso=offset=>new Date(now+offset).toISOString();
const uid='private-viewer';
const a='my-place',b='my-hidden',c='foreign-place',hub='grabgo-index';
const link=(slug,title,owner_id,published,fresh_until)=>({
  slug,title,owner_id,published,fresh_until,updated_at:iso(-day),address:'private-address',
  image:'private-photo',notice:'private-notice',store_id:'private-store'
});
const inventory=[
  link(a,'내 안내',uid,true,iso(0)),link(b,'내 비공개',uid,false,iso(-day)),
  link(c,'외부 상호','private-other',true,iso(1)),
  link('foreign-hidden','외부 미공개','private-third',false,iso(-day)),
  link(hub,'통합','private-hub',true,iso(-day))
];
const own=[...inventory,link('not-registered','미등록',uid,true,null)];
const event=(slug,date,source,view,inquiry=0,qa=false)=>({
  slug,day:date,source,view,inquiry,qa,session_key:'private-session'
});
const activity=[
  {...event(a,'2026-12-24','qr','2',1),directions:2,question_open:3,website:4},
  event(a,'2026-12-24','naver',3,0),
  event(c,'2026-12-24','private-referrer',0,2),
  event(c,'2026-12-23','qr',7,0),
  event(a,'2026-12-18','qr',5,3),
  event(b,'2026-12-17','blog',9,0), // historical activity before hiding
  event(c,'2026-11-25','',6,1),
  event(a,'2026-11-24','qr',800),
  event(a,'2026-12-25','qr',800),
  event('not-registered','2026-12-24','qr',800),
  {...event(a,'2026-12-24','qr',800),qa:null},
  event(a,'2026-12-24','instagram',20,8,true),
  event(b,'2026-12-18','instagram',4,1,true),
  event(hub,'2026-12-24','qr',11),event(hub,'2026-12-24','qr',41,0,true),
  event(hub,'2026-12-18','qr',5),event(hub,'2026-12-17','qr',7,0,true)
];
const ask=(slug,age,extra)=>({slug,kind:'inquiry',qa:false,created_at:iso(-age),answered_at:null,
  topic:'private-topic',ticket_hash:'private-ticket',answer:'private-answer',...extra});
const pending=[
  ask(a,0),ask(a,day),ask(c,day-1),ask(b,30*day),
  ask(a,30*day+1),ask(a,-1),ask(hub,day),ask('not-registered',day),ask(a,day,{qa:true}),
  ask(a,day,{qa:undefined}),ask(a,day,{answered_at:iso(0)}),ask(a,day,{kind:'question_open'}),
  ask(a,day,{created_at:'never'})
];
const build=(overrides={})=>linkOverview({now,uid,inventory,activity,pending,own,...overrides});
const r=build();
const [today,week,month]=[1,7,30].map(n=>r.periods[n]);
assert.equal(r.asOf,iso(0));
assert.equal(build({now:now-1}).today,'2026-12-23');
assert.equal(build({now:now-1}).expired,0);
assert.equal(build({now:now+1}).expired,2);
assert.deepEqual([r.today,today.from,week.from,month.from],['2026-12-24','2026-12-24','2026-12-18','2026-11-25']);
assert.deepEqual([r.registered,r.published,r.accounts,r.publishers,r.expired],[4,2,3,2,1]);
assert.deepEqual([r.waiting,r.older],[4,2]);
assert.deepEqual(r.mine.map(l=>[l.slug,l.published,l.expired,l.waiting]),[[a,true,true,2],[b,false,false,1]]);
assert.equal(r.mine[0].periods[7].view,10);
assert.equal(r.mine[0].periods[30].inquiry,4);
assert.equal(r.mine[1].periods[30].view,9);
assert.deepEqual(today.events,{view:5,directions:2,website:4,question_open:3,inquiry:3});
assert.deepEqual([today,week,month].map(p=>[p.events.view,p.events.inquiry,p.active,p.test.view,p.test.inquiry,p.hubViews,p.testHubViews]),
  [[5,3,1,20,8,11,41],[17,6,2,24,9,16,41],[32,7,3,24,9,16,48]]);
assert.deepEqual(week.bySource.map(x=>[x.source,x.view,x.inquiry]),[['qr',14,4],['other',0,2],['naver',3,0]]);
assert.equal(month.bySource.find(x=>x.source==='direct').view,6);
const payload=JSON.stringify(r);
for(const forbidden of ['private-','owner_id','store_id','session_key','ticket_hash','foreign-','외부 상호','외부 미공개','미등록','통합','not-registered',hub])
  assert.equal(payload.includes(forbidden),false,'Leaked '+forbidden);
assert.deepEqual(build({uid:'private-other'}).mine.map(l=>l.slug),[c]);
assert.deepEqual(build({uid:'new-viewer'}).mine,[]);
assert.deepEqual(build({activity:activity.filter(e=>e.qa)}).periods[30].bySource,[]);
assert.equal(build({activity:[]}).periods[30].active,0);
assert.throws(()=>build({uid:''}));
assert.throws(()=>build({activity:[event(a,'2026-12-24','qr',-1)]}));

// No browser or network needed. Keep selectors aligned with the public article.
const published=r.mine[0];
const pagePath='/live/my-place?qa=1',qrPath='/api/live/qr?slug=my-place';
const element=attrs=>({getAttribute:key=>attrs[key]});
const makeDoc=({title=true,stamps=[iso(day),'2026-12-23T00:00:00+09:00'],canonical='https://briclog.ai/live/my-place'}={})=>{
  const times=stamps.map(datetime=>element({datetime}));
  return {
    querySelector:selector=>({
      'main article time[datetime]:last-of-type':times.at(-1),
      'link[rel="canonical"]':element({href:canonical}),
      'main article h1':title?element({}):null
    })[selector]??null,
    querySelectorAll:selector=>selector==='main article time[datetime]'?times:[]
  };
};
const run=async({doc,htmlType='text/html; charset=utf-8',qrType='image/svg+xml',svg=liveQrSvg(a),
  pageStatus=200,qrStatus=200,offline=false}={})=>{
  const calls=[];
  const fetcher=async(path,options)=>{
    calls.push({path,options});
    if(offline)throw Error('offline');
    const isPage=path===pagePath;
    return new Response(isPage?'<html></html>':svg,{status:isPage?pageStatus:qrStatus,headers:{'Content-Type':isPage?htmlType:qrType}});
  };
  const status=await checkPublished(published,fetcher,html=>{assert.equal(html,'<html></html>');return makeDoc(doc)});
  assert.deepEqual(calls.map(x=>x.path).sort(),[qrPath,pagePath]);
  for(const {options} of calls){
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    assert.equal(options.cache,'no-store');
    assert.equal(options.headers,undefined);
    assert.ok(options.signal instanceof AbortSignal);
  }
  return status;
};
const ok={page:'최신 안내',qr:'정상'};
assert.deepEqual(await run(),ok);
assert.deepEqual(await run({doc:{stamps:[iso(0)]}}),{...ok,page:'수정 시각 다름'});
for(const doc of [{title:false},{canonical:'https://briclog.ai/live/another'},{stamps:[]}])
  assert.deepEqual(await run({doc}),{...ok,page:'확인 필요'});
assert.deepEqual(await run({svg:liveQrSvg(b)}),{...ok,qr:'파일 확인 필요'});
for(const bad of [{pageStatus:404},{htmlType:'application/json'}])
  assert.deepEqual(await run(bad),{...ok,page:'응답 확인 필요'});
for(const bad of [{qrStatus:503},{qrType:'text/html'}])
  assert.deepEqual(await run(bad),{...ok,qr:'응답 확인 필요'});
assert.deepEqual(await run({offline:true}),{page:'응답 확인 필요',qr:'응답 확인 필요'});
let calls=0;
for(const blocked of [r.mine[1],{slug:hub,published:true},{slug:'x?qa=0',published:true}])
  assert.equal(await checkPublished(blocked,()=>{calls++},makeDoc),null);
assert.equal(calls,0);
console.log('PASS · admin windows, privacy, QA isolation, pending ages, source and collection totals, public page and QR checks');
