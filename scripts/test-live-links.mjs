import assert from 'node:assert/strict';
import { aggregate, publicProjection, readForm, sourceOf, safeURL, seoul, slugOK } from '../lib/live/core.mjs';

const midnight=Date.parse('2026-12-23T15:00:00Z');
assert.equal(seoul(midnight-1),'2026-12-23');
assert.equal(seoul(midnight),'2026-12-24');
const at=i=>seoul(midnight-86400000*i);
const {stats,qa_counts}=aggregate([
  {day:at(0),source:'qr',view:2,directions:1,question_open:1},
  {day:at(0),source:'instagram',view:10,inquiry:10,qa:true},
  {day:at(6),source:'qr',view:3,inquiry:1},
  {day:at(7),source:'direct',view:'4',website:2},
  {day:at(29),source:'qr',view:1},
  {day:at(30),source:'qr',view:5},
],midnight);
assert.deepEqual(stats.today,{view:2,directions:1,website:0,question_open:1,inquiry:0});
assert.equal(stats.week.view,5);
assert.equal(stats.daily[6].inquiry,1);
assert.equal(stats.month.view,10);
assert.equal(stats.month.website,2);
assert.equal(stats.month.inquiry,1);
assert.equal(qa_counts.inquiry,10);
assert.deepEqual(stats.sources.map(x=>[x.source,x.view]),[['qr',6],['direct',4]]);
const link={title:'수업 안내',address:'',summary:'수업은 3시입니다',notice:'오늘 2자리',image:'',website:'https://example.com/',map_url:'',published:true,slug:'study-room',version:0,fresh_until:new Date(midnight).toISOString()};
const stored=readForm({...link,owner_id:'private',brand:'grabgo'},null);
assert.equal(stored.version,1);
assert.ok(!('brand' in stored||'owner_id' in stored));
const previous={...link,...stored,owner_id:'private',image:'data:image/webp;base64,AA==',questions:['private']};
const before=publicProjection(previous,midnight-1),after=publicProjection(previous,midnight);
assert.ok(before.image&&before.notice);
assert.ok(!('questions' in before||'owner_id' in before));
assert.equal(after.image,'');
assert.equal(after.notice,'');
assert.equal(after.summary,link.summary);
assert.equal(publicProjection({...previous,image:'https://example.com/shop.jpg'},midnight).image,'https://example.com/shop.jpg');
assert.throws(()=>readForm({...link,slug:'grabgo-one'},null));
assert.throws(()=>readForm({...link,slug:'new-address',version:1},previous));
assert.throws(()=>readForm(link,previous));
assert.throws(()=>readForm({...link,image:'https://example.com/photo'},null));
assert.equal(readForm({...previous,summary:'내일 4시'},previous).version,2);
for(const slug of ['','ab','ab--x','Hello','x/00','z'.repeat(49)])assert.ok(!slugOK(slug));
for(const url of ['https://user@example.com','http://example.com','javascript:alert(1)','https://127.0.0.1']) assert.ok(!safeURL(url));
assert.equal(sourceOf('naver'),'naver');
assert.equal(sourceOf('an arbitrary value'),'other');
assert.equal(sourceOf(null),'direct');
console.log('Live links OK · daily cutoffs, source totals, QA isolation, expiry, projection, edit guards');
