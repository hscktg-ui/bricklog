import assert from 'node:assert/strict';
import {ORDER,INDEX,seoul} from '../lib/live/core.mjs';
import {makePlans,modelInput,decisions} from '../lib/live/actions.mjs';

const DAY=86400000,now=Date.parse('2026-12-24T15:00:01Z');
const date=n=>new Date(now-n*DAY).toISOString();
const links=ORDER.map((slug,i)=>({slug,title:'private-'+i,published:true,map_url:'https://private.invalid/'}));
const labels=['가격','이용 방법','위치','입고·일정'];
const question=(slug,age=1,answer=null)=>({slug,topic:labels[ORDER.indexOf(slug)],qa:true,created_at:date(age),answered_at:answer});
const counts=ORDER.map(slug=>({slug,qa:true,day:seoul(now-DAY),source:'qr',view:1,directions:1,website:1,question_open:1,inquiry:1}));
const questions=ORDER.map(slug=>question(slug,1,date(.5)));
const run=overrides=>makePlans({links,counts,questions,goal:'guide',qa:true,now,...overrides});
const real=run({qa:false});
const all=run({});
const pick=(batch,n=-1)=>Object.fromEntries(batch.plans.map(p=>[p.slot,p.options.at(n).code]));
assert.equal(real.end,'2026-12-25');
for(const item of decisions(real).items){
  assert.equal(item.baseline,0);
  assert.equal(item.review,'2027-01-01');
  assert.equal(item.target,'share');
  assert.match(item.script,/private-/);
}
const {schema,input}=modelInput(all);
assert.deepEqual(schema.required,['s0','s1','s2','s3']);
assert.doesNotMatch(JSON.stringify(input),/private-|grabgo|https:|title|slug|owner_id|answered_at|created_at/);
assert.equal(decisions(all,pick(all)).mode,'ai');
for(const item of decisions(all,pick(all)).items){
  assert.ok(item.evidence.includes(labels[ORDER.indexOf(item.slug)]));
  assert.equal(item.target,'edit');
  assert.equal(item.script,undefined);
  assert.equal(item.baseline,1);
}
for(const invalid of [{...pick(all),s4:'reply'},null,{},[],{...pick(all),s0:'share_blog'}])
  assert.equal(decisions(all,invalid).mode,'fallback');
const [a,b,c,d]=ORDER;
const urgent=run({questions:[question(a,30),question(b,.4),question(c,30.01),question(d,-1)]});
assert.deepEqual(decisions(urgent).items.filter(i=>i.target==='inbox').map(x=>[x.slug,x.priority]),[[a,0],[b,1]]);
const retired=run({links:[{...links[0],published:false},{...links[1],fresh_until:date(0)}]});
assert.deepEqual(decisions(retired).items.map(i=>i.code),['private','renew']);
const hub=run({links:[...links,{slug:INDEX}],counts:[{...counts[0],slug:INDEX,view:99}],questions:[]});
assert.equal(hub.plans.length,4);
assert.ok(hub.plans.every(p=>p.options[0].baseline===0));
const signal=row=>run({links:[links[0]],questions:[],counts:[{slug:a,qa:true,source:'blog',day:seoul(now),...row}],goal:'inquiry'}).plans[0];
assert.equal(signal({question_open:3}).options[0].code,'open');
assert.equal(signal({website:4}).options[0].code,'web');
assert.equal(signal({directions:2}).options[0].code,'map');
assert.equal(signal({view:7,inquiry:2}).options[0].baseline,2);
assert.equal(signal({view:7,inquiry:2}).options[0].source,'blog');
assert.equal(signal({view:7,day:seoul(now-7*DAY)}).options[0].source,'blog');
assert.throws(()=>signal({view:-2}));
const repeated=run({questions:[...questions,question(a,3,date(2))]});
assert.equal(decisions(repeated).items[0].baseline,2);
assert.equal(decisions(repeated).items[0].slug,a);
console.log('PASS · 4 distinct topics, baseline & next review, no signal, QA, eligibility, expired/hidden, 30-day inbox and prompt privacy');
