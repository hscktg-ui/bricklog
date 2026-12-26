// Run with node --import ./scripts/register-alias.mjs scripts/test-channel-guides.mjs
import { buildMissionProseFallbackPack } from "@/lib/llm/missionProseFallback";
import { finishLocalBlogPackForBatch } from "@/lib/product/localBatchFinish";
import { auditBlogText } from "@/lib/quality/blogBatchAudit";
import { getBlogFullText } from "@/utils/qualityCheck";
import assert from "node:assert/strict";
import { buildResearchGroundedPlacePack, buildResearchGroundedInstagramPack } from "@/lib/content/researchGroundedHumanPack";
import { strengthenInstagramCaption } from "@/lib/channel/instagramExpertPanel";
import { assessPlaceNoticeHumanTone, humanizePlaceNoticePack } from "@/lib/content/placeNoticeHumanize";
import { finishLocalChannelPackForBatch } from "@/lib/product/localBatchFinish";
import { getChannelFullText } from "@/lib/content/channelPack";
import { channelAdvice } from "@/lib/content/channelGuideCopy";
const cases=[
{brandName:"별빛센터", industry:"수영장", topic:"실내 수영장 개장",region:"천호동",placePeriod:"1월 5일 개장",placeOffer:"주중 오전 10시부터 오후 7시까지 운영합니다."},
{brandName:"별빛수업", industry:"학원", topic:"수업 일정 변경",region:"분당",placePeriod:"화요일 휴강",placeOffer:"수요일 두 시 수업은 세 시로 변경됩니다."},
{brandName:"낮달", industry:"꽃집", topic:"졸업식 꽃다발 가격",region:"금정",researchFacts:[{fact:"꽃다발은 1만원과 2만원 두 종류입니다.",source:"user_input"}]},
{brandName:"새길", industry:"디자인",topic:"배송 일정",region:"분당"},
];
for(const input of cases) {
 for (const ch of ["place","instagram"]) {
 const first=ch==='place'?buildResearchGroundedPlacePack(input):buildResearchGroundedInstagramPack(input,"informative");
 const finish=finishLocalChannelPackForBatch(first,ch,input);
 const full=getChannelFullText(finish,ch);
 for (const term of [input.placePeriod,input.placeOffer,input.researchFacts?.[0]?.fact,input.brandName].filter(Boolean)) assert.equal(full.split("#")[0].split(term).length-1,1,full);
 assert.doesNotMatch(full,/가족나들이|여행|카페|복합 문화|야외시설|할인|단체|매트리스|가구|배송 날짜|맞춤형|전문가|창가|현장|식사|플레이스|전화|예약|DM|쇼룸|직접|들러|후기/,full)
 if (ch==='instagram') assert(full.split('\n').filter(Boolean).length>=4);
 }
}
const insta={hook:"차 향이 남는 밤",body:"🌿 따뜻한 차를 우렸어요.",ending:"청귤과 함께해요.",hashtags:['#차한잔','#귤','#차','#차모임']};
const updated=strengthenInstagramCaption(insta,{instaEmojiLevel:"none"});
assert.equal(updated.lineBreakBody,[insta.hook,"따뜻한 차를 우렸어요.",insta.ending].join('\n\n'));
assert.deepEqual(updated.hashtags,insta.hashtags);
assert.equal(getChannelFullText({...updated,lineBreakBody:[updated.lineBreakBody,insta.hashtags.join(' ')].join('\n')},'instagram').split('차 향이 남는 밤').length,2);
const notice={title:"낮달 | 졸업식 꽃다발",shortNotice:"꽃다발은 만원과 이만원 두 종류입니다.",detailBody:"꽃다발은 카드로만 결제할 수 있습니다. 매장에서는 지폐와 동전을 받지 않습니다.",cta:"방문 전 상품 사진을 살펴보세요."};
const final=humanizePlaceNoticePack(notice,cases[2]);
assert.equal(assessPlaceNoticeHumanTone(final.body).reviewLeak, false);
assert.equal(final.cta,notice.cta);
assert.equal(final.shortNotice,notice.shortNotice);
assert.equal(final.detailBody.replace(/· /g,"").replace(/\n/g," "),notice.detailBody);
assert.deepEqual(channelAdvice({topic:'배송일',industry:'가구'}),channelAdvice({topic:'배송 일정',industry:'가구'}))

const brief = { brandName: "봄빛 가람점", region: "가람", industry: "가구점",
  blogLengthTier: "medium", v2PreWriteVerified: true, batchLocalFinish: true };
for (const topic of ["침대 크기와 침실 배치", "소파 배송 전 반입 경로"]) {
  const input = { ...brief, topic };
  const pack = finishLocalBlogPackForBatch(buildMissionProseFallbackPack(input), input);
  const text = getBlogFullText(pack);
  assert.ok(text.includes(brief.brandName));
  assert.doesNotMatch(text, /근처점|현장점|직접 눌러|직접 누워봤|제로지|다녀왔/);
  const audit = auditBlogText(pack, input, { finalDelivery: true });
  assert.equal(audit.publishReady, null);
  assert.equal(audit.uneditedReady, false);
  assert.ok(audit.uneditedReasons.includes("preview_only"));
}
const shopping = { ...brief, industry: "온라인 쇼핑몰", topic: "계절 기획전" };
const offer = buildMissionProseFallbackPack(shopping);
assert.ok(offer.localGuidePreview);
assert.equal(offer._meta.publishReady, false);
assert.doesNotMatch(getBlogFullText(offer), /할인 중|무료 배송|주차장|직접 샀/);
const review = buildMissionProseFallbackPack({ ...brief, topic: "매장 방문 후기" });
assert.equal(review._meta.researchFirstWithheld, true);
console.log("PASS: factual notices, captions, preview restrictions and branch labels");
