import assert from 'node:assert/strict';
import {extractStoreArticle} from '../lib/operations/extractStore.mjs';
import {sampleStores} from '../lib/operations/stores.mjs';
import {scan,reviewedStore,recordStatus,revisedStore} from '../lib/operations/workspace.mjs';
const stores=sampleStores('2026-12-24');
for(const s of stores){
  const text=['운정점파주시','삼송점고양시','매장 찾기/',s.branch,'그랩앤고플라워 GRAB & GO FLOWER '+s.branch,'매장 정보','주소',s.address,'영업','365일 24시간 · 연중무휴','생화 꽃다발 1만원 · 2만원','결제','카드 결제만 가능','검은 차양과 생화 꽃다발 10,000원 안내 배너01 / 01','Esc로 닫기','삼송역에서 가장 가까운 매장입니다.',s.branch+' 이용 방법',s.facts,'가까운 매장매장별 안내','식사점고양시','운정점파주시'].join('\n');
  const main=extractStoreArticle(text,s.branch);
  assert.ok(main.includes(s.facts));
  assert.ok(!main.includes('01 / 01')&&!main.includes('식사점고양시'));
  assert.equal(extractStoreArticle(text.slice(0,60),s.branch),'');
  assert.deepEqual(scan(main,s,stores,true),[]);
  const checked=reviewedStore(s,{text:main,url:s.url,at:'2026-12-24'},stores);
  assert.equal(recordStatus(checked.docs[0],checked,stores),'원문 일치');
  const changed=reviewedStore(checked,{text:main.replace('카드 결제만 가능','카드 또는 NFC'),url:s.url,at:'2026-12-25'},stores);
  assert.equal(recordStatus(changed.docs[0],changed,stores),'충돌');
  assert.equal(changed.changes[0].what,'홈페이지 변경 감지');
  const failed=reviewedStore(checked,{error:'unavailable'},stores);
  assert.equal(recordStatus(failed.docs[0],failed,stores),'확인 실패');
  const revision=revisedStore({...checked,docs:[{id:'user',text:'현금 결제 가능',approved:'2026-12-24',verified:'2026-12-24'}]}, {...checked,basis:'다시 확인'}, '2026-12-25');
  assert.equal(revision.docs[0].approved,null);
  assert.equal(revision.docs[0].verified,null);
}
console.log('PASS · 4 articles, change detection, failure and prior approvals');
