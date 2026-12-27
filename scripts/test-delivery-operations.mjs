import assert from "node:assert/strict";
import { auditText } from "../lib/operations/audit.mjs";
import { deliveryConflict } from "../lib/operations/deliveryGuard.mjs";

const facts = {
  brandName: "매장 운정점",
  topic: "카드 전용. 24시간 운영. 꽃바구니 예약 중단. 배송 불가. 꽃다발 1만원·2만원.",
};
const conflict = (pack) => deliveryConflict(pack, facts)?.meta.field;
assert.equal(conflict({ sections: [{ body: "현금 결제 가능" }] }), "결제");
assert.equal(conflict({ place: { shortNotice: "꽃바구니 예약 가능" } }), "예약");
assert.equal(conflict({ instagram: { lineBreakBody: "당일 배송 가능" } }), "배송");
assert.equal(conflict({ title: "삼송점 새 소식" }), "지점");
assert.equal(conflict({ body: "꽃다발 3만원" }), "가격");
assert.equal(conflict({ body: "영업시간 10:00~19:00" }), "영업시간");
assert.equal(deliveryConflict({
  sections: [{ body: facts.topic }], _meta: { example: "현금 결제 가능" },
}, facts, { strict: true }), null);
assert.equal(deliveryConflict({ body: "예약 가능" }, {}, { strict: true }).withheld, true);
assert.equal(deliveryConflict({ body: "예약 가능" }, {}), null);
assert.equal(deliveryConflict("당일 배송 가능", {}, { original: "배송 불가" }).withheld, true);
const contradictions = auditText("카드 결제만 가능합니다. 현금 결제 가능. 배송 불가. 당일 배송 가능. 예약 가능. 예약 중단.");
assert.deepEqual(new Set(contradictions.map((i) => i.field)), new Set(["결제", "예약", "배송"]));
assert.equal(deliveryConflict("결제는 현금도 가능합니다.", { topic: "현금 결제 가능" }, { strict: true }), null);
assert.equal(deliveryConflict("간단한 공지입니다.", { topic: "예약 불가. 예약 가능." }).withheld, true);
assert.equal(conflict({ placeContent: { shortNotice: "현금 결제 가능" } }), "결제");
assert.equal(conflict({ instagramContent: { lineBreakBody: "현금 결제 가능" } }), "결제");
assert.equal(conflict({ sections: ["현금 결제 가능"] }), "결제");
assert.equal(conflict({ sections: [{ content: "현금 결제 가능" }] }), "결제");
assert.equal(conflict({ blogContent: { instagramContent: { hashtags: "#당일배송" } } }), "배송");
console.log("운영 조건 검수 18건 통과");

// The actual delivery API's guard must include the same owner-supplied
// facts as the final evidence gate, even with correct prices repeated elsewhere.
const sourcePrice="A형 매트리스 100만원. B형 매트리스 200만원.";
const baseInput={brandName:"가상가구",topic:"매트리스 비교"};
const wrong={title:"가상가구 매트리스 비교",sections:[{heading:"선택 조건",body:sourcePrice+" A형 매트리스 200만원입니다."}]};
const correct={...wrong,sections:[{heading:"선택 조건",body:"B형 매트리스 2,000,000원. A형 매트리스 1,000,000원."}]};
const priceSources=[
  {placeOffer:sourcePrice}, {placePeriod:sourcePrice}, {placeKeyFacts:sourcePrice},
  {placeDetailHint:["A형 매트리스 100만원.","B형 매트리스 200만원."]},
  {researchFacts:[{fact:sourcePrice,source:"user_input"}]},
  {v2AxisParsed:{facts:[{fact:sourcePrice,source:"owner_input"}]}},
];
for(const facts of priceSources){
  const input={...baseInput,...facts};
  const result=deliveryConflict(wrong,input);
  assert.equal(result?.meta.field,"가격");
  assert.equal(result?.withheld,true);
  assert.equal(result?.publishReady,false);
  assert.equal(deliveryConflict(correct,input),null);
}
// Unaccepted claims are not promoted to a trusted price list.
for(const row of [{fact:sourcePrice,source:"inference"},{fact:sourcePrice,source:"user_input",verified:false},{fact:sourcePrice,source:"research"}]){
  assert.equal(deliveryConflict(wrong,{...baseInput,researchFacts:[row]}),null);
}
// A verified external reference is not interchangeable with an owner-confirmed catalogue.
assert.equal(deliveryConflict(wrong,{...baseInput,researchFacts:[{fact:sourcePrice,source:"research",verified:true,url:"https://example.invalid/catalogue"}]}),null);
// Duplicate facts from several upstream fields do not manufacture a conflict.
const repeated={...baseInput,placeOffer:sourcePrice,storeFeatures:sourcePrice,researchFacts:[{fact:sourcePrice,source:"user_input"}]};
assert.equal(deliveryConflict(correct,repeated),null);
assert.equal(deliveryConflict(wrong,repeated)?.meta.field,"가격");
for(const note of ["설치 규격을 확인하고 수납 공간도 비교하세요.","배송비 5만원은 별도로 확인하세요.","예산 300만원은 비교 기준입니다."]){
  assert.equal(deliveryConflict({body:sourcePrice+" "+note},repeated),null);
}
console.log("PASS: 6 owner-evidence conflict sources, 6 equivalent controls, 4 separate research controls, duplicate-fact and 3 ordinary-context controls");
