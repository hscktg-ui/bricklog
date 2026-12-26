import assert from "node:assert/strict";
import {parseBriefs,deliveryLabel,summarizeInput} from "../lib/generation/batchReview.mjs";
const line="별빛 상점 | 서울 | 가구 | 소파 배치";
const rows=parseBriefs(line+"\r\n바다\t부산\t인쇄\t견적");
assert.equal(rows.length,2);
assert.equal(rows[0].brandName,"별빛 상점");
assert.equal(rows[1].topic,"견적");
for(const t of ["",line+"\n"+line.replace(" ",""),line+"|추가",line.replace("서울",""),line.replace("가구","<가구>"),Array(32).fill(line).join("\n")])assert.throws(()=>parseBriefs(t));
const good={_meta:{llmGenerated:true,publishReady:true,contentQualityDelivered:true}};
assert.equal(deliveryLabel(good),"서버 발행 가능 표시");
for(const bad of [{isPreview:true},{deliveryGrade:"draft"},{generationMode:"local_guide_preview"},{passOutput:false},{softPass:true},{outputWithheld:true},{llmGenerated:false},{publishReady:false},{contentQualityDelivered:false}])
 assert.notEqual(deliveryLabel({_meta:{...good._meta,...bad}}),deliveryLabel(good));
assert.deepEqual(summarizeInput({...rows[0],token:"not included",brandId:"unknown"}),rows[0]);
console.log("PASS · batch parsing, duplicate inputs, delivery labels and isolated export");
const fact="제품의 안쪽 폭과 바깥 폭을 나눠서 잽니다.";
assert.equal(parseBriefs(line+"|"+fact)[0].reference,fact);
assert.throws(()=>parseBriefs(line+"|"+fact+"\n"+line));
assert.throws(()=>parseBriefs(line+"|"+fact.repeat(30)));
