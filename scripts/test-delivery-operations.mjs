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
