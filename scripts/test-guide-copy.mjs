import assert from "node:assert/strict";
import {editGuideCopy} from "../lib/product/guideCopy.mjs";
import {applyGpt55PrePublishChecks} from "../lib/product/gpt55LightDelivery.js";
const line="포장 폭 90.5cm와 출입구 폭 95cm를 비교해 보세요.";
const pack={title:"현관 폭 재기",sections:[{heading:"측정",body:"문을 열어요. "+line+"\n\n"+line},
{heading:"다른 점",body:"사진을 살펴보세요. 주변에 가려진 부분이 보입니다."}],conclusion:"먼저 폭부터 살펴보세요."};
const guide=editGuideCopy(pack);
assert.equal(guide.sections[0].body,"문을 열어요. "+line);
assert.match(guide.sections[1].body,/보여요/);
const final=applyGpt55PrePublishChecks(pack,{v4Speaker:"expert_info",brandName:"예시",topic:"소파",industry:"가구점"},{expertGuide:true});
assert.equal(final._meta.expertGuide,true);
assert.ok(!final._meta.naverChannelRepollish);
assert.doesNotMatch(JSON.stringify(final),/10분 넘게|다녀왔|예약 후 진행|솔직히|누워보니/);
console.log("PASS article keeps short sentences and decimal measures without a fictional visit");
