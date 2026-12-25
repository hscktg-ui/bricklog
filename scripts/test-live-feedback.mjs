import assert from 'node:assert/strict';
import {ORDER, seoul} from '../lib/live/core.mjs';
import {makePlans,modelInput,decisions} from '../lib/live/actions.mjs';

const now=Date.parse('2026-12-26T05:00:00+09:00');
const day=seoul(now);
const [unjeong,siksa,samsong,ilsan]=ORDER;
const links=ORDER.map(slug=>({slug,title:'private-title-'+slug,published:true,map_url:'https://private.invalid/'}));
const trial=(slug,channel,patch={})=>({slug,goal:'inquiry',qa:false,id:'private-id',code:'share_'+channel,
  channel,headline:'private-text',label:'private-label',outcome:'private-outcome',note:'private-note',
  metric:'view',topic:null,startedAt:'private-date',endsAt:'private-end',completed:true,
  beforeTotal:0,afterTotal:0,before:0,after:0,views:0,directions:0,inquiries:0,...patch});
const runs=[
  trial(unjeong,'blog',{qa:true,views:1234}),trial(unjeong,'instagram',{goal:'guide',views:4321}),
  trial(unjeong,'blog'),trial(unjeong,'naver'),trial(unjeong,'qr'),trial(unjeong,'kakao',{views:9999}),
  trial(siksa,'instagram',{afterTotal:5,views:5,after:5}),
  trial(samsong,'naver',{before:3,beforeTotal:3,after:12,views:12,afterTotal:14,inquiries:2}),
  trial(ilsan,'qr',{completed:false})];
const build=patch=>makePlans({links,counts:[],questions:[],qa:false,goal:'inquiry',now,runs,...patch});
const batch=build({});
const [a,b,c,d]=batch.plans;
assert.deepEqual(a.runs.map(r=>r.channel),['blog','naver','qr']);
assert.ok(a.options.length>0&&a.options.every(o=>!['blog','naver','qr'].includes(o.source)));
assert.match(a.learning,/기록이 없어/);
assert.ok(!a.options.some(o=>o.code==='share_blog'));
assert.equal(b.options[0].measurement.metricKey,'inquiry');
assert.equal(b.options[0].source,'instagram');
assert.match(b.options[0].headline,/문의 방법/);
assert.match(b.learning,/비교 기록이 없어/);
assert.equal(c.options[0].source,'naver');
assert.match(c.learning,/조회 12건과 문의 2건/);
assert.notEqual(d.options[0].code,'share_qr');
assert.ok(d.options.every(o=>o.when==='집계 후'&&!o.script));
assert.match(d.learning,/집계 중/);
const {input,schema}=modelInput(batch);
assert.doesNotMatch(JSON.stringify(input),/private-|grabgo|1234|4321|9999|owner_id|startedAt|endsAt|slug/);
assert.equal(input.stores.s0.executionHistory.length,3);
assert.equal(input.stores.s3.executionHistory[0].completed,false);
assert.equal(input.stores.s1.executionHistory[0].after,5);
for(const p of batch.plans)assert.deepEqual(schema.properties[p.slot].enum,p.options.map(o=>o.code));
const choices=Object.fromEntries(batch.plans.map(p=>[p.slot,p.options[0].code]));
assert.equal(decisions(batch,choices).mode,'ai');
assert.equal(decisions(batch,{...choices,s0:'share_blog'}).mode,'fallback');
assert.ok(!decisions(batch).items.some(i=>i.slug===unjeong&&i.source==='blog'));
const other=build({qa:true}).plans;
assert.equal(other[0].facts.executionHistory[0].views,1234);
assert.equal(other[1].runs.length,0);
assert.ok(!('executionHistory' in other[1].facts));
const poisoned=build({runs:[trial(unjeong,'blog',{code:'private-code'}),trial(siksa,'blog',{metric:'private-metric'}),
  trial(samsong,'blog',{after:'private-string'}),trial(ilsan,'blog',{channel:'private-channel'})]});
assert.deepEqual(modelInput(poisoned),modelInput(build({runs:[]})));

const low=trial(unjeong,'blog',{beforeTotal:1,afterTotal:2,views:2,after:2});
const short=build({runs:[low,low]}).plans[0];
assert.match(short.learning,/기록이 적어/);
assert.match(short.options[0].headline,/위치 옮기기/);
const question=(slug,topic,answered_at)=>({slug,qa:false,topic,created_at:new Date(now-3600000).toISOString(),answered_at});
const locked=build({questions:[question(ilsan,'위치',null)]}).plans[3];
assert.deepEqual(locked.options.map(o=>o.code),['reply']);
assert.match(locked.learning,/먼저/);
// Topic ranks can change. A previous topic action is matched by topic and variant.
const answered=new Date(now-20000).toISOString();
const prior=trial(samsong,null,{goal:'guide',metric:'topic',code:'topic_1_a',topic:'위치',beforeTotal:2,afterTotal:1});
const focus=build({goal:'guide',runs:[prior],questions:[question(samsong,'위치',answered)]}).plans[2];
assert.deepEqual(focus.options.map(o=>o.code),['topic_0_b']);
assert.equal(focus.options[0].measurement.topic,'위치');
assert.match(focus.learning,/이미 시도한 방식/);
const known=build({counts:[{qa:false,slug:siksa,source:'instagram',day,view:14,inquiry:1}]}).plans[1];
assert.equal(known.options[0].measurement.baselineValue,1);
assert.equal(known.options[0].measurement.channel,'instagram');
console.log('PASS · feedback ownership and QA, 4 branch outcomes, no signals, held action, comparison limits, urgent override, topic reordering, model isolation');
