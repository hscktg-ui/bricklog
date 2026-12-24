// Synthetic non-member fixtures. Same scan path as ReviewHero, no login or network.
import assert from "node:assert/strict";
import { scan } from "../lib/operations/workspace.mjs";
import { auditText } from "../lib/operations/audit.mjs";
const review=(facts,text)=>scan(text,{facts,branch:"",banned:""});
const pairs=[
  ["카페","아메리카노 4,500원","아메리카노는 5,000원입니다.","아메리카노는 4,500원입니다.","가격"],
  ["미용실","당일 예약 불가","당일 예약 가능합니다.","당일 예약은 받지 않습니다.","예약"],
  ["학원","상담 예약 가능","상담 예약 불가","상담 예약 가능합니다.","예약"],
  ["온라인몰","배송 불가. 방문 수령만 가능합니다.","전국 배송 가능합니다.","택배는 불가합니다. 방문 수령만 가능합니다.","배송"],
  ["개인 강사","수업료는 1회 5만 원입니다.","수업료는 1회 6만원입니다.","수업료는 회당 50,000원입니다.","가격"],
  ["카페","운영시간 10:00~18:00","영업시간 09:00~19:00","영업시간은 오전 10시부터 오후 6시입니다.","영업시간"],
  ["미용실","카드로만 결제할 수 있습니다.","현금과 카드 모두 가능합니다.","현금은 받지 않고 카드로만 결제합니다.","결제"],
  ["학원","상담은 예약제로 운영합니다.","상담 예약 불가","상담 예약 가능합니다.","예약"],
  ["온라인몰","당일 배송 불가","당일 배송 가능합니다.","주문 후 3일 이내 배송 가능합니다.","배송"],
  ["개인 강사","수업 예약 중단","수업 예약 가능합니다.","수업 예약은 지금 받지 않습니다.","예약"]
];
for(const [label,facts,bad,good,field] of pairs) {
  const issues=review(facts,bad);
  assert.deepEqual(issues.map(i=>[i.field,i.severity]),[[field,"block"]],label+" · "+bad);
  assert.ok(bad.includes(issues[0].quote));
  assert.deepEqual(review(facts,good),[],label+" · "+good);
}
const unchanged=[
  ["당일 예약 불가","내일 예약 가능합니다."],
  ["당일 예약 불가","당일 예약 불가. 다음 날 예약 가능합니다."],
  ["당일 배송 불가","익일 배송 가능"],
  ["아메리카노 4,500원","아메리카노는 4,500원에서 500원 할인됩니다."],
  ["수강료 월 10만 원","교재 할인액 3천 원"],
  ["운영시간 09:00~18:00","상담 시간 10:00~15:00"],
  ["운영시간 10:00~18:00","주말 운영시간 10:00~14:00"],
  ["운영시간 10:00~18:00","운영시간은 10시부터 18시까지입니다."],
  ["운정점 수업료 5만 원","삼송점 인근 셔틀버스 출발합니다."],
  ["현금 결제 불가","현금영수증 문의는 별도입니다."]
];
for(const [facts,text] of unchanged) assert.deepEqual(review(facts,text),[],text);
const uncertain=[
  ["아메리카노 4,500원","카페라떼는 5,000원입니다."],
  ["당일 예약 불가","예약 가능합니다."],
  ["수강료는 10만 원입니다.","교재비 5,000원"]
];
for(const [facts,text] of uncertain)assert.deepEqual(review(facts,text).map(i=>i.severity),["check"],text);
assert.equal(review("당일 예약 불가","당일 예약 가능합니다.")[0].suggestion,"당일 예약은 받지 않습니다.");
assert.equal(review("당일 배송 불가","당일 배송 가능합니다.")[0].suggestion,"당일 배송은 지원하지 않습니다.");
assert.equal(review("4,500원","4,000원")[0].reason,"기준은 4,500원인데 안내글에는 4,000원이라고 적혀 있습니다.");
assert.equal(review("1만원·2만원","3만원·4만원")[0].reason,"기준은 10,000원·20,000원인데 안내글에는 30,000원·40,000원이라고 적혀 있습니다.");
assert.deepEqual(auditText("당일 예약 불가. 내일 예약 가능합니다."),[]);
const custom=[{id:"a",branch:"강남점",facts:"카드 전용"},{id:"b",branch:"잠실점",facts:"카드 전용"}];
assert.deepEqual(scan("삼송점 인근 셔틀 노선",custom[0],custom),[]);
assert.equal(scan("잠실점 공지입니다.",custom[0],custom)[0]?.field,"지점");
console.log("PASS ·",new Set(pairs.map(r=>r[0])).size,"sectors,",pairs.length,"contradictions,",pairs.length,"corrected,",unchanged.length,"non-conflicts,",uncertain.length,"manual checks, timeline and branch isolation");
