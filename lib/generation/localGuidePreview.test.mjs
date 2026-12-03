import test from 'node:test';
import assert from 'node:assert/strict';
import { localGuidePreview } from './localGuidePreview.js';
import { scoreGpt55LightDeliveryReadiness } from '../product/gpt55LightDelivery.js';
import { countBlogBodyCharsWithSpaces } from '../prompts/engine/textUtils.js';
import { resolveBlogLengthTier } from '../constants.js';
import { resolveDraftFallbackMinChars } from '../product/draftFallbackLength.js';
import { canMeasureCopy } from '../../components/briclogPilotCore.mjs';
import { formatBlogFullCopy } from '../../utils/copyFormatter.js';

const a = {region:"마포",brandName:"수달",v2PreWriteVerified:true};
const cases = [
 ["꽃집","입학식 꽃다발 선물","입학식",/여름|졸업|방문했|상담실/],
 ["무인 플라워","생일 꽃다발 구매","무인 매대",/졸업|여름|할인|새 학기/],
 ["치과","교정 상담 예약","교정 상담",/무료|임플란트|꽃병|수강권/],
 ["필라테스","10월 신규 회원 등록 조건","10월",/꽃다발|요가|상담실|할인 확정/],
];
for (const [industry,topic,term,avoid] of cases) {
 test(industry+" previews are accurate, distinct and never store copies",()=>{
  for(const blogLengthTier of ["short","medium","long"]){
   const input=Object.freeze({...a,industry,topic,blogLengthTier});
   const pack=localGuidePreview(input)?.blogContent;
   assert(pack,topic);
   assert.equal(pack._meta.charCount,countBlogBodyCharsWithSpaces(pack));
   assert(pack._meta.charCount>=resolveDraftFallbackMinChars(blogLengthTier,resolveBlogLengthTier(blogLengthTier)));
   assert.equal(pack.fullCopyText, formatBlogFullCopy(pack));
   assert(pack.fullCopyText.includes(term));
   assert(!avoid.test(pack.fullCopyText));
   assert(!canMeasureCopy(pack));
   assert(!pack._meta.llmGenerated && !pack._meta.publishReady);
   assert.equal(new Set(pack.sections.map(x=>x.body)).size,pack.sections.length);
  }
 });
}
test('no substitution for unsupported or ambiguous inputs',()=>{
 const valid={...a,topic:'졸업 꽃다발 구매',industry:'꽃집'};
 for(const p of [{industry:'침대'},{industry:'치과, 꽃집'},{topic:'꽃다발 보관법'},{region:''},
   {v2PreWriteVerified:false},{brandName:'<b>가게</b>'},{topic:'입학식 꽃다발 구매 후기'}])
    assert.equal(localGuidePreview({...valid,...p}),null);
});
test('readiness can score an empty draft without an unbound function',()=>{
 assert.equal(scoreGpt55LightDeliveryReadiness({sections:[]},{}).ok,false);
});

test('local visit drafts keep their preview status across channel boundaries',async()=>{
 const ch=await import('../product/deriveChannelFromVerifiedBlog.js');
 for(const [industry,topic] of [
   ["광고대행사","예약 상담"],["음식점","첫 방문 준비"],["미용실","방문 전 안내"],
   ["세무사무소","개소 안내"],["노무사","상담 예약"],["약국","서비스 안내"],
 ]){
   const input={...a,industry,topic,blogLengthTier:'medium'};
   const preview=localGuidePreview(input)?.blogContent;
   assert(preview,industry);
   assert.equal(preview.fullCopyText,formatBlogFullCopy(preview));
   assert(preview.sections.length>=3 && preview._meta.charCount>=resolveDraftFallbackMinChars('medium',resolveBlogLengthTier('medium')));
   assert(!/방문했|다녀왔|직접 들었|치료 효과|보장합니다|쇼룸/.test(preview.fullCopyText));
   assert(!canMeasureCopy(preview));
   const stamped=ch.stampBatchBlogAsChannelSource(preview);
   assert(!stamped._meta.publishReady && !stamped._meta.llmGenerated);
   assert(!ch.canDeriveChannelFromVerifiedBlog(stamped,{batchLocalFinish:true}));
   assert.equal(ch.derivePlaceFromVerifiedBlog(preview),null);
   assert.equal(ch.deriveInstagramFromVerifiedBlog(preview),null);
 }
});
test('specific claims, reviews and ambiguous service intents never get a canned visit draft',()=>{
 for(const [industry,topic] of [
   ["약국","진단 안내"],["노무","급여 상담 예약"],["음식점","첫 방문 후기"],
   ["광고대행사","광고 성과 보장"],["미용실","식당 방문 전 안내"],["세무","세금 상담"],
 ]){
   assert.equal(localGuidePreview({...a,industry,topic,blogLengthTier:'medium'}),null);
 }
});
