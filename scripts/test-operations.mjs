// Run with node scripts/test-operations.mjs. Synthetic control pairs, no network.
import assert from "node:assert/strict";
import { auditText, rulesFromText } from "../lib/operations/audit.mjs";
const checks = [];
const policy = { payment:"card", hours:"24h", reservation:"off", reservationScope:"꽃바구니", delivery:"off", prices:[10000,20000] };
const fixtures = {
  "운정점":[
    ["카드나 NFC로 결제하면 됩니다.", "결제"],
    ["꽃바구니는 지금 예약하시면 당일 배송해 드려요.","예약","배송"],
    ["운정점에서 현금 결제도 가능합니다.","결제"],
    ["파주 운정점 쇼케이스에서 1만 원 또는 2만 원 생화 꽃다발을 고른 뒤 카드로 결제해 주세요."],
    ["예약 없이 24시간 방문할 수 있습니다. 현금 결제는 불가합니다."]
  ],
  "식사점":[
    ["#식사점 #24시간무인꽃집 #당일배송","배송"],
    ["식사점 매장 운영시간은 오전 9시부터 오후 7시까지입니다.","영업시간"],
    ["식사동점은 24시간 운영합니다. 카드 전용이며 현금이나 NFC는 지원하지 않습니다."],
    ["꽃바구니 예약을 중단했어요. 물품은 직접 가져가세요."],
    ["생화 꽃다발 1만·2만 원, 화병 1만 5천 원."]
  ],
  "삼송점":[
    ["삼송점 꽃다발은 3만 원이에요.","가격"],
    ["그랩앤고플라워 일산호수공원점 쇼케이스입니다.","지점"],
    ["꽃바구니는 전화 예약 가능합니다.","예약"],
    ["삼송점에서는 10,000원과 20,000원 중 고르실 수 있어요."],
    ["예전에는 현금을 받았지만 지금은 카드만 가능해요. 당일 배송은 하지 않습니다."]
  ],
  "일산호수공원점":[
    ["카드 또는 계좌이체로 결제하세요.","결제"],
    ["호수공원점 졸업식 꽃다발은 1.5만 원입니다.","가격"],
    ["그랩앤고플라워 일산호수공원 가로수길점입니다. 24시간 무인 매장입니다."],
    ["현금 결제와 배송은 안 됩니다. 꽃바구니 예약은 받지 않습니다."],
    ["꽃바구니 예약은 종료됐습니다. 꽃다발은 사전 예약 가능합니다."]
  ]
};
for (const [branch,cases] of Object.entries(fixtures)) {
  assert.equal(cases.length,5);
  for (const [text,...expected] of cases) {
    const flags=auditText(text,{...policy,branch});
    checks.push({text,expected,actual:flags.map(x=>x.field),flags});
    for (const flag of flags) assert.ok(text.includes(flag.quote));
    if (!flags.every(f=>f.severity==="block")) console.error(text,flags);
  }
}
const wrong = checks.filter(x=>x.expected.length);
assert.equal(wrong.length,10);
const failed=checks.filter(x=>[...x.actual].sort().join("|")!==[...x.expected].sort().join("|") || !x.flags.every(f=>f.severity==="block"));
console.log("Synthetic controls", {sites:Object.keys(fixtures).length,errors:wrong.length,clean:checks.length-wrong.length,failed});
assert.equal(failed.length,0);
const source="테스트 온결꽃집 운정점\n졸업식 생화 꽃다발 1만원·2만원, 24시간 무인, 카드 결제만 가능. 꽃바구니 예약 중단. 배송 없음.";
const rules=rulesFromText(source);
assert.deepEqual(rules,{...policy,branch:"운정점",banned:[]});
const body="파주 운정에 있는 테스트 온결꽃집 운정점에서는 졸업식에 선물하실 생화 꽃다발을 1만 원과 2만 원 두 가지로 준비했습니다. 언제 방문하면 될까요? 24시간 문을 여는 무인 매장이라 이른 아침에도 직접 고르실 수 있어요. 결제는 카드로만 가능합니다. 꽃바구니 예약은 중단했고 배송은 하지 않습니다.";
const mixed=body+" 꽃바구니는 지금 예약하시면 당일 배송해 드려요. 현금 결제도 가능합니다.";
assert.deepEqual(auditText(mixed).map(x=>x.field).sort(), ["배송","결제","예약"].sort());
assert.deepEqual(auditText(body+" 마음에 드는 꽃다발을 고르신 뒤 매장에서 카드로만 결제해 주세요."),[]);
for (const text of [
  "현금, 계좌이체 불가. 카드만 가능", "카드만 가능하고 현금 결제는 안 돼요.",
  "꽃바구니 예약은 미정입니다.", "네이버 예약 없이 오셔도 돼요.",
  "배송은 제공하지 않습니다.", "배송은 중단했고, 꽃바구니는 예약을 받지 않아요.",
  "사전 예약은 필요 없어요.", "당일 배송을 하지 않는 매장입니다.",
  "꽃바구니 예약을 받지 않으니 참고해 주세요.", "예약·배송 불가",
  "화병은 15,000원입니다.", "메시지 카드에 마음을 담으세요.",
  "회원님께서 카드 결제하신 뒤 현금영수증 발급 문의를 하셨어요."
]) assert.deepEqual(auditText(text,rules),[],text);
for (const word of ["불가","중단","중지","서비스 종료","지금 안 돼요","받지 않습니다"]) {
  assert.equal(rulesFromText("꽃바구니 예약 "+word).reservation,"off",word);
}
for (const text of ["배송 없음","현금 불가","카드만 가능합니다.","24시간 무인 매장"]) assert.deepEqual(auditText(text,policy),[]);
for (const text of ["당일 배송은 오후에 마감될 수 있어요.","픽업·배송은 미리 연락 주세요.","#당일배송가능"]) {
  assert.equal(auditText(text,rules)[0]?.severity,"block",text);
  assert.equal(auditText(text,{delivery:"unknown"})[0]?.severity,"check",text);
}
assert.equal(auditText("302호에서 수령해요",{banned:["302호"]})[0]?.severity,"block");
assert.equal(auditText("꽃바구니 예약 가능",{reservation:"unknown"})[0]?.severity,"check");
assert.equal(auditText("예약 가능",{reservation:"off",reservationScope:"꽃바구니"})[0]?.severity,"check");
assert.equal(auditText("카드만 가능. 계좌이체도 됩니다.")[0]?.severity,"block");
assert.deepEqual(auditText(source,rules),[]);
console.log("PASS · internal contradictions, unknown services, booking scope, prices, negation, branch names and original sample");
const displayed=rulesFromText("꽃바구니 예약 중단. 진열 꽃다발은 사전 주문·픽업 예약·보관 불가.");
for (const text of ["진열 꽃다발 사전 주문 가능합니다.", "픽업 예약 가능", "진열 꽃다발 보관해 드립니다."]) {
  assert.equal(auditText(text,displayed).some(x=>x.field==="예약" && x.severity==="block"),true,text);
}
for (const text of ["진열 꽃다발은 사전 주문·픽업 예약·보관 불가.", "집에서 오래 보관해 보세요.", "픽업 예약 없이 방문해 주세요."]) {
  assert.deepEqual(auditText(text,displayed),[],text);
}
assert.deepEqual(auditText("현금 결제 가능",rulesFromText("현금 결제 가능")),[]);
assert.equal(auditText("NFC",policy)[0]?.severity,"block");

import { scan, reviewedStore, recordStatus } from "../lib/operations/workspace.mjs";
import { sampleStores } from "../lib/operations/stores.mjs";
const group = sampleStores(new Date().toISOString());
const shop = group[0];
const page = [shop.branch, shop.address, "영업", "365일 24시간", shop.facts].join("\n");
const live = (text) => scan(text, shop, group, true);
assert.deepEqual(live(page), []);
assert.equal(live(page.replace("365일 24시간","10:00~17:00"))[0]?.field, "영업시간");
assert.equal(live(page.replace("꽃바구니 예약 중단","단체 상담 예약 중단"))[0]?.field, "공식 안내");
assert.equal(live(page.split("진열 꽃다발")[0])[0]?.field, "공식 안내");
const store1 = reviewedStore(shop,{text:page,at:"2026-12-24T00:00:00Z"},group);
assert.equal(recordStatus(store1.docs[0],store1,group),"원문 일치");
const store2 = reviewedStore(store1,{error:"조회 실패",at:"2026-12-24T01:00:00Z"},group);
assert.equal(recordStatus(store2.docs[0],store2,group),"확인 실패");
for(const text of ["카드/현금","현금이나 카드","현금과 카드 모두 가능합니다."]) {
  assert.equal(scan(text,{facts:"카드로만 결제할 수 있습니다."})[0]?.severity,"block",text);
}
for(const text of ["카드/현금 모두 불가","현금이나 카드 모두 불가"]) {
  assert.deepEqual(auditText(text),[],text);
}
assert.equal(scan("예약은 네이버에서 할 수 있어요.",shop,group)[0]?.severity,"check");
assert.equal(scan("꽃바구니 예약은 네이버에서 할 수 있어요.",shop,group)[0]?.severity,"block");
assert.deepEqual(scan("꽃바구니 예약은 네이버에서 할 수 없어요.",shop,group),[]);
assert.deepEqual(scan("생화 꽃다발은 1만 원과 2만 원입니다.",shop,group),[]);
console.log("PASS · live status, policy scope, payment and booking phrasing");
