// Run with node --import ./scripts/register-alias.mjs scripts/test-local-planning-identity.mjs
// Fixture-only checks. No external generation or network calls.
import assert from "node:assert/strict";
import { buildMissionProseFallbackPack } from "../lib/llm/missionProseFallback.js";
import { softenTokenRepeats } from "../lib/product/antiSeoSpamEngine.js";
import { capRegionMentionsOnPack, stripRegionFromLateHeadings } from "../lib/content/regionColumnNaturalizeEngine.js";
import { localGuidePreview } from "../lib/generation/localGuidePreview.js";
import { resolveDraftFallbackMinChars } from "../lib/product/draftFallbackLength.js";
import { resolveBlogLengthTier } from "../lib/constants.js";
import { countBlogBodyCharsWithSpaces } from "../lib/prompts/engine/textUtils.js";
import { finishLocalBlogPackForBatch } from "../lib/product/localBatchFinish.js";
import { getBlogFullText } from "../utils/qualityCheck.js";

const region = "은하";
for (const brandName of ["은하공방", "봄빛 은하몰", "봄빛 백화점 은하", "봄빛 은하몰 은하점"]) {
  const input = { brandName, region };
  const pack = { title: brandName, sections: [{heading:"첫 단락", body: "은하 은하 은하"}, {heading: brandName + " 안내", body: brandName}], conclusion: brandName };
  const result = stripRegionFromLateHeadings(capRegionMentionsOnPack(pack, input, 1), input);
  assert.equal(result.title, brandName);
  assert.equal(result.sections[0].body, "은하 현장 근처"); // Outside the name the cap still applies.
  assert.deepEqual(result.sections[1], pack.sections[1]);
  assert.equal(result.conclusion, brandName);
  assert.equal(softenTokenRepeats("은하 " + brandName + " 은하", region, ["근처"], 1, input), "은하 " + brandName + " 근처");
}

const base = { brandName:"봄빛 은하점", region, industry:"가구점", topic:"소파 배송", v2PreWriteVerified:true, blogLengthTier:"medium" };
const preview = draft => localGuidePreview(draft, { allowPlanning:true });
assert.equal(localGuidePreview(base), null);
for (const change of [
  { v2PreWriteVerified:false }, { brandName:"<대상>" }, { region:"" }, { industry:"" },
  { industry:"가구점·꽃집" }, { industry:"가구점·치과" }, { industry:"가구점·요가" },
  { industry:"꽃집", topic:"생일 꽃다발 관리와 선물" }, { topic:"소파 30% 할인" },
  { topic:"소파 재고" }, { topic:"침대 실제 방문 후기" }, { topic:"침대 환불" },
  { topic:"꽃다발 선택" }, { topic:"인쇄물 구매" }, { topic:"가구점 폐업" },
]) assert.equal(preview({ ...base, ...change }), null, JSON.stringify(change));

function checkPreview(pack, input) {
  assert.ok(pack?.localGuidePreview && pack.isPreview, input.topic);
  assert.ok(pack._meta.localGuidePreview && pack._meta.deliveryPreview);
  for (const flag of ["publishReady", "llmGenerated", "passOutput"]) assert.equal(pack._meta[flag], false, flag);
  const chars = countBlogBodyCharsWithSpaces(pack);
  assert.ok(chars >= resolveDraftFallbackMinChars(input.blogLengthTier, resolveBlogLengthTier(input.blogLengthTier)));
  assert.equal(pack._meta.charCount, chars);
  assert.ok(pack.fullCopyText.includes(input.brandName));
  const full = getBlogFullText(pack);
  assert.ok(full.includes(input.brandName));
  assert.doesNotMatch(full, /직접.{0,14}(?:봤|했|들었|갔)|다녀왔|후기|제로지|모션 각도|누워보니|들렀어요/);
  if (/소파/.test(input.topic)) assert.doesNotMatch(full, /매트리스|침대/);
  return full;
}

for (const blogLengthTier of ["short","medium","long"]) {
  for (const [industry,topic] of [
    ["가구점","소파 배송"], ["가구점","침실 치수 확인"],
    ["인쇄","인쇄 견적과 수량"], ["건축 설계·감리","설비 감리 문의"],
  ]) {
    const input = { ...base, industry, topic, blogLengthTier };
    checkPreview(preview(input)?.blogContent, input);
  }
}

const researchFacts = [
  "은하점은 월요일부터 금요일까지 오전 11시에 문을 엽니다.",
  "봄빛 은하점의 상담은 별관 3층 안내대에서 진행합니다.",
  "주말에는 북쪽 출입구로 들어가면 접수대가 있습니다.",
  "모션 각도를 직접 눌러봤어요.",
].map(fact => ({ fact, source:"research" }));

for (const topic of ["신규 오픈","시즌 프로모션","방문 전 체크","대표 메뉴·서비스","예약·상담","소파 배송"]) {
  const input = { ...base, batchLocalFinish:true, topic, researchFacts };
  const pack = finishLocalBlogPackForBatch(buildMissionProseFallbackPack(input), input);
  const full = checkPreview(pack, input);
  assert.ok(full.includes("별관 3층"), topic);
}
for (const [industry,topic] of [["가구점","스트레스리스 체어 비교"],["꽃집","여름 꽃 추천"]]) {
  const input = { ...base, industry, topic };
  const pack = buildMissionProseFallbackPack(input);
  // A writer-only installation may withhold instead of offering a planning example.
  if (pack._meta?.researchFirstWithheld) assert.deepEqual(pack.sections, []);
  else checkPreview(pack, input);
}
assert.deepEqual(buildMissionProseFallbackPack(base).sections, []);
for (const facts of [[], researchFacts]) {
  const withheld = buildMissionProseFallbackPack({ ...base, topic:"침대 방문 후기", batchLocalFinish:true, researchFacts:facts });
  assert.deepEqual(withheld.sections, []);
  assert.ok(withheld._meta.researchFirstWithheld);
}
console.log("PASS · branch identity, preview gates, planning examples, source retention, review withholding");
