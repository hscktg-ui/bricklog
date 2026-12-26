// node --import ./scripts/register-alias.mjs scripts/test-preview-depth.mjs
import assert from "node:assert/strict";
import { buildMissionProseFallbackPack } from "@/lib/llm/missionProseFallback";
import { ensureBlogDisplayPack } from "@/lib/generation/ensureBlogDisplayPack";
import { localGuidePreview } from "@/lib/generation/localGuidePreview";
import { furnitureIntent } from "@/lib/content/furnitureIntent";
import { getBlogFullText } from "@/utils/qualityCheck";
import { countBlogBodyCharsWithSpaces } from "@/lib/prompts/engine/textUtils";

import { applyHumanEditorGuardPass, scoreHumanEditorGuard } from "@/lib/content/humanEditorGuardPass";

const repeated = scoreHumanEditorGuard("처음에는 막히고 헷갈렸어요. 처음에는 헷갈렸어요.");
assert.equal(repeated.checks.thoughtHits, 1);
assert.ok(repeated.issues.some(i => i.type === "human_thought_flow_low"));
const distinct = scoreHumanEditorGuard("처음에는 고르기 어려웠어요. 그런데 기준이 하나 생겼어요.");
assert.equal(distinct.checks.thoughtHits, 2);
assert.ok(!distinct.issues.some(i => i.type === "human_thought_flow_low"));

const base = { industry:"가구", brandName:"봄날 별길점", region:"별길", v2PreWriteVerified:true };
const samples = [
  ["부모님 침대에서 일어날 때 높이", "seatHeight"],
  ["이사할 때 침실 벽면 실측", "movingRoom"],
  ["배송 당일 소파 반입 경로", "sofaAccess"],
  ["매트리스와 기존 프레임 호환 확인", "reuseFrame"],
  ["두 사람이 같이 누워 볼 신혼 침대", "sharedTrial"],
  ["매트리스 체험과 체형 차이", "bodyFit"],
  ["설치일과 배송 날짜 조율", "schedule"],
];
const contents = new Set();
for (const [topic, kind] of samples) {
  assert.equal(furnitureIntent(topic), kind);
  let previous = 0;
  for (const blogLengthTier of ["short","medium","long"]) {
    const input = { ...base, topic, blogLengthTier };
    const p = localGuidePreview(input, {allowPlanning:true})?.blogContent;
    assert.ok(p, topic);
    const n = countBlogBodyCharsWithSpaces(p);
    assert.ok(n>previous, topic+" "+blogLengthTier);
    previous = n;
    assert.equal(applyHumanEditorGuardPass(p, {}, input),p);
    const shown = ensureBlogDisplayPack(p, input);
    assert.equal(getBlogFullText(shown),getBlogFullText(p));
    assert.equal(shown._meta.publishReady,false);
    assert.equal(shown._meta.passOutput,false);
    if(blogLengthTier === "medium") contents.add(shown.sections.map(s=>s.body).join("").replaceAll(topic,""));
  }
}
assert.equal(contents.size,samples.length);
const input = { ...base, topic:"침실 실측과 침대 크기 비교", blogLengthTier:"medium" };
const userFact = {fact:"별길점은 월요일 휴무입니다.",source:"user_input"};
for (const tier of ["short","medium","long"]) {
  const trial={...input, blogLengthTier:tier,researchFacts:[userFact]};
  const preview = localGuidePreview(trial,{allowPlanning:true});
  assert.ok(preview?.blogContent.fullCopyText.includes(userFact.fact));
}
const conflicting = { ...input, researchFacts:[userFact],placeOffer:"월요일 정상 영업합니다." };
assert.equal(localGuidePreview(conflicting,{allowPlanning:true}),null);
const review=buildMissionProseFallbackPack({...base,topic:"방문 후기",batchLocalFinish:true});
assert.equal(review.sections.length,0);
assert.equal(furnitureIntent("매트리스 환불"),"");
assert.equal(furnitureIntent("해변에서 찍은 가족 사진"),"");
console.log("PASS: independent intents, depth, source retention, preview integrity");

import { resolveBlogUiDelivery, salvageBlogPackForDelivery } from "@/lib/generation/postVerifySalvage";
import { stampCompleteCustomerDelivery, deliverBlogDespiteGate, isCompleteDraftPack } from "@/lib/product/deliverySoftPass";
import { resolveDeliveryTrustBadge } from "@/lib/product/deliveryTrustDisplay";
import { resolvePublishReadiness, resolvePublishGrade } from "@/lib/product/publishUiDisplay";
const preview = localGuidePreview(input,{allowPlanning:true}).blogContent;
const stale = {...preview, _meta:{...preview._meta,publishReady:true,passOutput:true,customerCompleteDelivery:true,sqv:{score:99,grade:"A"}}};
const visible = resolveBlogUiDelivery(stale,input,{meta:{passOutput:true}});
assert.ok(visible.ok && visible.preview && !visible.pack._meta.publishReady);
assert.equal(resolveBlogUiDelivery(stale,input,{withheld:true}).ok,false);
assert.equal(stampCompleteCustomerDelivery(stale,input),null);
assert.equal(deliverBlogDespiteGate(input,stale),null);
assert.equal(isCompleteDraftPack(stale,input),false);
assert.equal(salvageBlogPackForDelivery(preview,input),preview);
const readiness = resolvePublishReadiness(stale);
assert.equal(readiness.status,"review");
assert.equal(resolvePublishGrade({readiness,sqvGrade:"A",publishScore:99}).id,"C");
assert.equal(resolveDeliveryTrustBadge(stale).tier,"reference");
assert.equal(resolvePublishReadiness({...preview,_meta:{evidenceBlocked:true}}).canCopy,false);
console.log("PASS: stale grades cannot promote or unhide a local preview");

import { forceLocalBlogPreviewDelivery } from "@/lib/generation/ensureBlogDelivery";
import { formatBlogFullCopy } from "@/utils/copyFormatter";
const form = { ...input, includeSubheadings:false, knowledgeExpansionReady:true,
  researchFacts:[userFact], v2ResearchReady:true, mainKeyword:input.topic };
const source = localGuidePreview(form, {allowPlanning:true}).blogContent;
const delivered = forceLocalBlogPreviewDelivery(form);
assert.ok(delivered?.ok && delivered.softPass && !delivered.withheld);
assert.equal(getBlogFullText(delivered.blogContent),getBlogFullText(source));
assert.equal(delivered.blogContent.fullCopyText,formatBlogFullCopy(source,{includeSubheadings:false}));
for (const meta of [delivered.meta,delivered.blogContent._meta]) {
  assert.equal(meta.charCount,countBlogBodyCharsWithSpaces(delivered.blogContent));
  assert.equal(meta.blogCharCount,meta.charCount);
  assert.equal(meta.passOutput,false);
  assert.equal(meta.publishReady,false);
  assert.equal(meta.deliveryPreview,true);
}
for (const stop of [{withheld:true},{quotaExceeded:true},{meta:{outputWithheld:true}}]) {
  assert.equal(forceLocalBlogPreviewDelivery(form,stop),null);
}
const blocked = forceLocalBlogPreviewDelivery({...form, placeOffer:"월요일 정상 영업합니다."});
assert.ok(!blocked?.blogContent);
console.log("PASS: UI rescue preserves preview copy, headings, length, evidence and delivery restrictions");
