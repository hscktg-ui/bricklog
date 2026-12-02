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
