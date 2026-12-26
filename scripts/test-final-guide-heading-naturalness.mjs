// Offline synthetic regression for the final expert-guide delivery gate.
import assert from "node:assert/strict";
import {finalGuideReview,guideFeedback} from "../lib/product/finalGuideReview.js";
import {detectKoreanOrthographyIssues} from "../lib/korean/koreanOrthographyEngine.js";

const BAD="매트리스만과 프레임 세트 선택지의 다른 점";
const REPAIRED="매트리스 단품과 프레임 세트의 차이";
const GOOD="매트리스 단품과 프레임 세트, 무엇이 다른가요?";
const VARIANT="매트리스만과 프레임 세트, 어떤 기준부터 볼까요?";
const input={brandName:"가상가구",region:"테스트 지역",industry:"가구점",topic:"매트리스 단품과 프레임 세트 비교"};
const metadata={columnistSovereignLlm:true,llmGenerated:true,generationMode:"columnist_sovereign",expertGuide:true,contentQualityDelivered:true,publishReady:true};
const fixture=(heading,meta={})=>({
  title:"가상가구 | 침대 구성 비교",representativeTitle:"가상가구 | 침대 구성 비교",
  sections:[
    {heading:"어떤 구성이 필요한지",body:"이미 쓰는 가구가 있다면 교체하려는 부분부터 구분해 보세요. 구성이 달라지면 확인해야 할 조건도 달라집니다."},
    {heading,body:"기존 프레임을 계속 쓰는 경우에는 매트리스와 프레임의 규격이 맞는지 살펴보세요. 세트 구매라면 필요한 구성과 범위를 확인하는 것이 좋습니다."},
    {heading:"매트리스만 구매할 때 고려할 점",body:"전체 높이와 수납 공간도 사용자의 필요에 맞는지 확인할 항목입니다. 모델별 세부 치수는 공식 자료를 대조하세요."},
  ],
  conclusion:"확인되지 않은 조건은 실제 상품의 공식 안내와 대조한 다음 결정하세요.",
  _meta:{...metadata,...meta},
});
assert.equal(detectKoreanOrthographyIssues(BAD,{}).score,100,"orthography score alone missed this exact heading");
const original=fixture(BAD);
const corrected=finalGuideReview(original,input);
assert.equal(corrected.sections[1].heading,REPAIRED);
assert.equal(original.sections[1].heading,BAD,"source object unchanged");
assert.equal(corrected.title,original.title);
assert.equal(corrected.representativeTitle,original.representativeTitle);
assert.equal(corrected.conclusion,original.conclusion);
assert.deepEqual(corrected.sections.map(s=>s.body),original.sections.map(s=>s.body));
assert.deepEqual(corrected.sections[0],original.sections[0]);
assert.deepEqual(corrected.sections[2],original.sections[2]);
assert.ok(!corrected._meta.finalGuideReview.reasons.includes("heading_naturalness"));
assert.deepEqual(finalGuideReview(corrected,input).sections,corrected.sections,"idempotent text");
for(const heading of [GOOD,REPAIRED,"매트리스만 구매할 때 고려할 점","매트리스만으로 충분한가요?","프레임만 교체할 경우", "인천만과 해안의 차이"]){
  const result=finalGuideReview(fixture(heading),input);
  assert.equal(result.sections[1].heading,heading);
  assert.ok(!result._meta.finalGuideReview.reasons.includes("heading_naturalness"),heading);
}
const unresolved=finalGuideReview(fixture(VARIANT),input);
assert.equal(unresolved.sections[1].heading,VARIANT,"unverified broader variant not rewritten");
assert.ok(unresolved._meta.finalGuideReview.reasons.includes("heading_naturalness"));
assert.equal(unresolved._meta.publishReady,false);
assert.match(guideFeedback(unresolved,input),/소제목은 선택 대상/);
const restricted=finalGuideReview(fixture(BAD,{publishReady:false,deliveryGrade:"draft"}),input);
assert.equal(restricted.sections[1].heading,REPAIRED);
assert.equal(restricted._meta.publishReady,false,"repair does not waive unrelated delivery restrictions");
assert.ok(restricted._meta.finalGuideReview.reasons.includes("restricted"));
const nonGuide=fixture(BAD,{expertGuide:false});
assert.strictEqual(finalGuideReview(nonGuide,input),nonGuide,"outside expert-guide scope unchanged");
console.log("PASS final expert-guide heading repair, broader variant withheld, natural controls, text preservation, restricted/non-guide guards");
