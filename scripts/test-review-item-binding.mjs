// Run with node scripts/test-review-item-binding.mjs. No database or network.
import assert from "node:assert/strict";
import { checkPublicText as check } from "../lib/operations/publicCheck.mjs";
import { scan } from "../lib/operations/workspace.mjs";

function hasIssue(result, field, severity) {
  assert.equal(result.type, "issues");
  assert.ok(result.issues.some(i => i.field === field && i.severity === severity));
}
for (const [left, right] of [
  ["매트리스", "프레임"], ["소파", "스툴"], ["리플릿", "명함"], ["설계", "감리"],
  ["아메리카노", "라떼"], ["꽃다발", "화병"], ["오렌지", "포도"],
]) {
  for (const separator of [". ", ", ", " · ", "\n"]) {
    const facts = left + " 2만원" + separator + right + " 1만 5천 원";
    const swapped = left + " 15,000원" + separator + right + " 2만원";
    const reordered = right + " 1.5만 원" + separator + left + " 20,000원";
    hasIssue(check(facts, swapped), "가격", "block");
    assert.equal(check(facts, reordered).type, "compared");
    assert.deepEqual(scan(reordered, { facts }), []);
  }
}
hasIssue(check("화병 1만 5천 원", "화병 2만원"), "가격", "block");
assert.notEqual(check("꽃다발 1만원", "화병 1만원").type, "compared");
hasIssue(check("커트 2만원. 염색 5만원.", "5만원입니다."), "가격", "check");
assert.equal(check("꽃다발 1만 원·2만 원", "꽃다발은 1만 원과 2만 원입니다.").type, "compared");
assert.equal(check("배송비 3천 원", "배송비 5천 원").type, "unknown");

const branches = ["백화점 나래점", "나래점", "새빛점"].map((branch,id)=>({id,branch,facts:"상담 예약 불가."}));
assert.deepEqual(scan("백화점 나래점입니다.",branches[0],branches), []);
assert.equal(scan("나래점입니다.",branches[0],branches)[0].severity,"block");
assert.equal(scan("백화점 나래점입니다.",branches[1],branches)[0].severity,"block");
assert.equal(scan("백화점 나래점 및 나래점",branches[0],branches)[0].severity,"check");
hasIssue(check("테스트 나래점 상담 예약 불가", "테스트 백화점 나래점 상담 예약 불가"), "지점", "check");
hasIssue(check("테스트로 21. 카드 전용", "테스트로 210. 카드 전용"), "주소", "check");
assert.ok(!check("카드로 2만원", "카드로 3만원").issues?.some(i=>i.field==="주소"));
assert.equal(check("장소는 2층","장소는 3층").type,"unknown");
assert.equal(check("테스트 나래점 상담 예약 불가","테스트 나래점 상담 예약 불가").type,"compared");
// Equal price sets can hide a wrong model, size or seat count.
for (const [a,b] of [
  ["A형 매트리스","B형 매트리스"], ["매트리스 A형", "매트리스 B형"],
  ["Q 매트리스", "K 매트리스"], ["모델 H12 프레임", "모델 H13 프레임"],
  ["소파 3인용", "소파 4인용"], ["침대 LK", "침대 SS"], ["S-203 매트리스","S-405 매트리스"],
]) {
  const policy = a+" 100만원. "+b+" 200만원.";
  for(const sep of [". ", ", ", " · ", "\n"]) {
    hasIssue(check(policy,a+" 200만원"+sep+b+" 100만원"),"가격","block");
    assert.equal(check(policy,b+" 2,000,000원"+sep+a+" 1,000,000원").type, "compared");
  }
}
assert.equal(check("A형 매트리스 100만원.", "매트리스 A형은 100만 원입니다.").type, "compared");
assert.equal(check("매트리스 퀸 100만원.", "Q 사이즈 매트리스 100만 원").type, "compared");
hasIssue(check("A형 매트리스 100만원. B형 매트리스 200만원.", "매트리스 100만원"), "가격","check");
console.log("PASS: item-price binding, equivalent amounts, branches and street identifiers");
