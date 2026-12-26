// node --import ./scripts/register-alias.mjs scripts/test-editorial-columns.mjs
import assert from "node:assert/strict";
import { editorialColumn, columnCopy, columnChoices } from "../lib/editorial/column.mjs";
import { indexParagraphs, paragraphIssues } from "../lib/operations/paragraphReview.mjs";
import { resolvePersonaEngineProfile } from "../lib/persona/personaEngineProfile.js";
import { missionPlanningPreview } from "../lib/generation/localGuidePreview.js";

const choices = columnChoices();
assert.ok(choices.length >= 30);
assert.equal(choices.length,new Set(choices.map(x=>x.label)).size);
assert.equal(editorialColumn("constructor","새봄"),null);
assert.equal(editorialColumn(choices[0].key,"<상호>"),null);
const stores = choices.map(({key},i)=>{
  const name = "새봄 "+(i+1)+"호점";
  const article = editorialColumn(key,name);
  const text = columnCopy(article);
  assert.ok(article.title.includes(name) && text.includes(name));
  assert.doesNotMatch(text,/\{brand\}|undefined/);
  assert.ok(article.sections.length>=5);
  return {id:i,name,docs:[{id:i,text}]};
});
const index = indexParagraphs(stores);
for (const store of stores) assert.deepEqual(paragraphIssues(store.docs[0],store,index),[]);

const base = {brandName:"온새미로", region:"은하", industry:"가구점",
  topic:"침실 치수와 침대 크기 비교", blogLengthTier:"medium",batchLocalFinish:true};
const profile=resolvePersonaEngineProfile(base);
assert.equal(profile.id,"expert_guide_column");
assert.equal(profile.requiredVoice.filter(re=>re.test("확인 확인 체크 알아두기")).length,1);
assert.ok(profile.requiredVoice.filter(re=>re.test("확인한 기준으로 비교하고 선택")).length>=2);
assert.equal(resolvePersonaEngineProfile({...base,v4Speaker:"plain_review"}).archetype,"field_review");
assert.notEqual(resolvePersonaEngineProfile({...base,topic:"신혼 침대 방문 후기"}).id,profile.id);

const examples = [
  ["A형 매트리스 폭은 150cm입니다.","상담은 전화 예약제로 운영합니다.","전시 제품은 2종입니다."],
  ["B형 매트리스 폭은 170cm입니다.","수요일은 휴무입니다.","프레임은 원목입니다."],
  ["C형 매트리스 폭은 130cm입니다.","카드 결제만 가능합니다.","배송비는 견적서에 기재합니다."],
];
const seen=new Set();
for (const facts of examples) {
  const input={...base,researchFacts:facts.map(fact=>({fact,source:"user_input"}))};
  const pack=missionPlanningPreview(input,facts)?.blogContent;
  assert.equal(pack?._meta.publishReady,false);
  assert.equal(pack._meta.passOutput,false);
  for (const fact of facts) assert.ok(columnCopy(pack).includes(fact));
  for (const {body} of pack.sections) {
    assert.ok(!seen.has(body));
    seen.add(body);
  }
}
console.log("PASS · distinct columns, guided choices, source-led examples and preview protection");
