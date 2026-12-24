import assert from 'node:assert/strict';
import { buildWeekly, modelFacts, optionsFor, resolveChoice } from '../lib/live/weekly.mjs';

// Synthetic fixtures. Fixed calendar dates keep the expectations independent of seoul().
const now=Date.parse('2026-12-23T15:00:00.000Z'); // Dec 24, KST midnight
const [u,s,m,i,h]=['grabgo-unjeong','grabgo-siksa','grabgo-samsong','grabgo-ilsan','grabgo-index'];
const names=['운정점','식사점','삼송점','일산호수공원점','통합'];
const links=[u,s,m,i,h].map((slug,j)=>({
  slug,title:names[j],published:true,owner_id:'private-owner',notice:'private-notice',sales:87954321,
}));
const row=(slug,day,source,view,directions=0,website=0,question_open=0,inquiry=0,qa=false)=>
  ({slug,day:'2026-12-'+day,source,view,directions,website,question_open,inquiry,qa,session_key:'private-key'});
const ask=(slug,created_at,topic,answered=false,qa=false)=>({
  slug,created_at,topic,qa,answered_at:answered?created_at:null,answer:answered?'private-reply':null,id:'private-id',
});
const counts=[
  row(u,18,'naver','7',2,1,4,2),row(s,24,'qr',3,1,0,1,1),
  row(m,20,'private-source',2),row(i,22,'direct',1),row(h,20,'naver',8),
  row(s,11,'instagram',4,0,2,1,1),row(u,17,'blog',6,2,0,1,1),row(h,15,'qr',9),
  row(u,10,'naver',500),row(u,25,'naver',500),row('unowned',19,'naver',500),
  {...row(u,20,'naver',500),qa:undefined},
  ...[u,s,m,i].map(slug=>row(slug,24,'qr',1,1,1,1,1,true)),row(h,24,'qr',1,0,0,0,0,true),
];
const questions=[
  ask(u,'2026-12-10T14:59:59.999Z','기타 안내'),
  ask(s,'2026-12-10T15:00:00.000Z','이용 방법',true),
  ask(u,'2026-12-17T14:59:59.999Z','입고·일정'),
  ask(u,'2026-12-17T15:00:00.000Z','가격'),ask(u,'2026-12-18T01:00:00Z','가격',true),
  ask(s,'2026-12-23T15:00:00Z','위치',true),
  ask(u,'2026-12-24T15:00:00Z','기타 안내'),ask(s,'invalid','기타 안내'),
  ...['unowned',h].map(slug=>ask(slug,'2026-12-23T00:00:00Z','기타 안내')),
  ask(u,'2026-12-23T00:00:00Z','private-topic'),
  ...[u,s,m,i].map(slug=>ask(slug,'2026-12-23T15:00:00Z','기타 안내',true,true)),
];
const build=(overrides={})=>buildWeekly({links,counts,questions,now,...overrides});
const report=build();
assert.deepEqual([report.start,report.end,report.previous.start,report.previous.end],
  ['2026-12-18','2026-12-24','2026-12-11','2026-12-17']);
assert.equal(build({now:now-1}).end,'2026-12-23');
assert.deepEqual(report.daily.map(d=>d.view),[7,0,2,0,1,0,3]);
assert.deepEqual(report.previous.daily.map(d=>d.view),[4,0,0,0,0,0,6]);
assert.deepEqual(report.totals,{view:13,directions:3,website:1,question_open:5,inquiry:3});
assert.deepEqual(report.previous.totals,{view:10,directions:2,website:2,question_open:2,inquiry:2});
assert.deepEqual([report.hasHub,report.hub,report.previous.hub],[true,8,9]);
assert.deepEqual(report.stores.map(x=>x.slug).sort(),[u,s,m,i].sort());
assert.deepEqual(report.sources.map(x=>[x.source,x.view,x.inquiry]),
  [['naver',7,2],['qr',3,1],['other',2,0],['direct',1,0]]);
assert.deepEqual(report.topics,[{topic:'가격',count:2,unanswered:1},{topic:'위치',count:1,unanswered:0}]);
assert.deepEqual(report.previous.topics.map(x=>x.topic).sort(),['입고·일정','이용 방법'].sort());
assert.equal(report.previous.unanswered,1);
const single=build({scope:u});
assert.deepEqual([single.scope,single.hasHub,single.hub,single.previous.hub,single.stores.length],[u,false,0,0,1]);
assert.equal(single.totals.view,7);
assert.equal(single.previous.totals.view,6);
assert.equal(single.unanswered,1);
assert.deepEqual(single.totals,single.stores[0].totals);
assert.deepEqual(single.previous.totals,single.stores[0].previous.totals);
assert.equal(build({links:links.slice(0,4)}).hub,0);
const qa=build({qa:true});
assert.equal(qa.hub,1);
assert.deepEqual(qa.totals,{view:4,directions:4,website:4,question_open:4,inquiry:4});
assert.deepEqual(qa.topics,[{topic:'기타 안내',count:4,unanswered:0}]);
assert.equal(qa.unanswered,0);
assert.equal(qa.previous.totals.view,0);
assert.equal(modelFacts(qa,'directions').test,true);
assert.equal(build({scope:i,qa:true}).totals.view,1);
const zero=build({counts:[],questions:[]});
const qaOnly=build({counts:counts.filter(r=>r.qa),questions:questions.filter(q=>q.qa)});
assert.deepEqual(qaOnly,zero);
for(const r of [zero,build({scope:'unowned'}),build({scope:h}),build({links:[]}),
  build({counts:[row(h,20,'qr',12),row(u,12,'qr',9)],questions:[]})]){
  assert.equal(r.active,false);
  assert.equal(r.daily.length,7);
  assert.ok(Object.values(r.totals).every(n=>n===0));
  assert.deepEqual(r.topics,[]);
  assert.deepEqual(optionsFor(r),[]);
  assert.equal(resolveChoice(r,{code:'source'}),null);
}
const facts=modelFacts(report,'guide');
assert.equal(facts.test,false);
assert.equal(facts.rollingSevenDays.totals.inquiry,3);
assert.equal(facts.priorSevenDays.totals.inquiry,2);
const payload=JSON.stringify(facts);
for(const token of ['grabgo-',...names,'private-','87954321','created_at','answered_at','session_key','owner_id','"slug"','"sales"'])
  assert.equal(payload.includes(token),false,'Model input contains '+token);
assert.throws(()=>modelFacts(report,'__proto__'));
assert.equal(optionsFor(report).find(o=>o.code==='topic').slug,u);
assert.equal(resolveChoice(report,{code:'answer'}).slug,u);
assert.equal(resolveChoice(report,{code:'map'}),null); // unanswered questions have priority
for(const invalid of [null,{},'map',{code:'answer',detail:'override'},{code:2},{code:'invented'},{code:'answer'}])
  assert.equal(resolveChoice(qa,invalid),null);
assert.equal(resolveChoice(qa,{code:'map'}).target,'edit');
assert.equal(resolveChoice(qa,{code:'topic'}),null); // One request per store, no repeats within one store.
assert.equal(resolveChoice(build({scope:i}),{code:'compare'}),null);
assert.equal(resolveChoice(build({scope:i}),{code:'source'}).target,'share');
console.log('PASS · weekly KST boundaries, owned scope, QA, hub, sources, topic counts, empty reports, model privacy and choices');
