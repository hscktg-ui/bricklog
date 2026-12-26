// Synthetic fixtures only. Run with node --import ./scripts/register-alias.mjs scripts/test-fallback-evidence.mjs
import assert from "node:assert/strict";
import { buildDeliverableBlogFallback } from "../lib/llm/blogDeliveryFallback.js";
import { buildMissionProseFallbackPack } from "../lib/llm/missionProseFallback.js";
import {
  buildResearchGroundedHumanPack,
  buildResearchGroundedPlacePack,
  buildResearchGroundedInstagramPack,
} from "../lib/content/researchGroundedHumanPack.js";
import { finishChannelFallbackHumanProse } from "../lib/content/humanProseFallbackFinish.js";
import {
  finishChannelPackForDelivery,
  assessChannelFirstDeliveryQuality,
} from "../lib/product/channelQualityStack.js";
import { groundedEvidence, evidenceProblem } from "../lib/content/groundedSafety.js";
import { getBlogFullText } from "../utils/qualityCheck.js";
import { getChannelFullText } from "../lib/content/channelPack.js";

const owner = fact => ({ fact, source:"user_input" });
const monday = "별빛 가람점은 매주 월요일 휴무입니다.";
const base = {
  brandName:"별빛 가람점", region:"가람", industry:"가구점", blogLengthTier:"medium",
  topic:"매트리스 크기 비교", v2PreWriteVerified:true, researchFacts:[owner(monday)],
};
const check = (change, expected, reason = "") => {
  const input = {...base, ...change};
  input.mainKeyword = input.topic;
  const blogs = [
    buildResearchGroundedHumanPack(input),
    buildDeliverableBlogFallback({input}).pack,
    buildMissionProseFallbackPack({...input, batchLocalFinish:true}),
  ];
  function guard(pack, full) {
    if (reason) {
      assert.equal(pack._meta.withholdReason, reason, input.topic);
      assert.equal(full.trim(), "");
      assert.equal(pack._meta.evidenceBlocked, true);
      assert.equal(pack._meta.publishReady, false);
      assert.equal(pack._meta.passOutput, false);
    } else {
      for (const line of expected) assert.ok(full.includes(line), input.topic + " / " + line);
      assert.doesNotMatch(full, /누워\s*보니|직접\s*보니|더라고요|다녀왔|친절했|눌러봤|추천했|호평/);
    }
  }
  for (const pack of blogs) {
    guard(pack, getBlogFullText(pack));
    assert.equal(pack._meta.publishReady, false);
    assert.equal(pack._meta.passOutput, false);
    if (!reason) assert.ok(pack.fullCopyText.includes(input.brandName));
  }
  for (const channel of ["place","instagram"]) {
    const pack = channel === "place" ? buildResearchGroundedPlacePack(input)
      : buildResearchGroundedInstagramPack(input, "informative");
    for (const result of [
      pack,
      finishChannelPackForDelivery(channel, pack, {input}),
      finishChannelFallbackHumanProse(pack, channel, input),
    ]) {
      guard(result, getChannelFullText(result,channel));
      if (reason) assert.equal(assessChannelFirstDeliveryQuality(result, channel, input).displayReady, false);
    }
  }
};

check({},[monday]);
check({topic:"매장 방문 후기"},[], "visit_evidence_required");
check({topic:"영업시간 안내",industry:"카페",placeOffer:"별빛 다온점은 월요일에도 정상 영업합니다."},[], "branch_mismatch");
check({topic:"상담 일정",industry:"학원",placeOffer:"매주 월요일 11시부터 오후 6시까지 정상 운영합니다."},[], "conflicting_evidence");
check({placeOffer:"카드 결제만 가능합니다.",placeKeyFacts:"현금 결제 가능합니다."},[], "conflicting_evidence");
check({researchFacts:[{fact:"제가 지난주에 방문했는데 직원이 친절했어요.",source:"research"}]},[], "unsupported_evidence");
check({researchFacts:[{fact:"영업시간은 매일 오전 11시부터입니다.",source:"inference"}]},[], "unsupported_evidence");
check({researchFacts:[owner(monday),{fact:"모션 각도를 직접 눌러봤어요.",source:"research"},{fact:"고객들이 추천했어요.",source:"research"}]},[monday]);
const flower = {topic:"크리스마스 꽃다발",industry:"꽃집",researchFacts:["꽃다발 1만원.","현금 불가."].map(owner)};
check(flower, ["꽃다발 1만원","현금 불가"]);
assert.equal(groundedEvidence({...base, placeOffer:"꽃바구니는 예약 불가.",placeDetailHint:"꽃다발은 예약 가능."}).reason,"");
assert.equal(groundedEvidence({...base, placeOffer:"월요일 휴점."}).reason,"");
assert.equal(groundedEvidence({...base, placeOffer:"예약 안내를 받았다면 집에 들렀다가 가야 하는 날인지 확인해 주세요."}).reason,"");
assert.equal(evidenceProblem("꽃다발 15만원.",{placeOffer:"꽃다발 1.5만원."}),"required_fact_missing");
assert.equal(groundedEvidence({researchFacts:[{fact:monday,source:"research"}],batchLocalFinish:true}).reason,"unsupported_evidence");
for (const channel of ["place","instagram"]) {
  const input = {...base, ...flower};
  const altered = channel === "place" ? {title:input.brandName, shortNotice:"꽃다발 1만원.", detailBody:"꽃다발 1만원."}
    : {hook:input.brandName, body:"꽃다발 1만원.", lineBreakBody:"꽃다발 1만원."};
  altered._meta = {publishReady:true, passOutput:true};
  const result = finishChannelPackForDelivery(channel, altered, {input});
  assert.equal(result._meta.withholdReason, "required_fact_missing");
  assert.equal(result._meta.publishReady, false);
  assert.equal(getChannelFullText(result, channel).trim(),"");
}
console.log("PASS · blog/place/instagram evidence, short restrictions, branch, booking and payment conflicts, review withholding, final edit checks");
