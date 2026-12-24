import assert from "node:assert/strict";
import { examples, checkPublicText as check } from "../lib/operations/publicCheck.mjs";
for (const [group,facts,bad,good] of examples) {
  const result=check(facts,bad);
  assert.equal(result.type,"issues",group);
  assert(result.issues.some(i=>i.severity==='block'),group);
  assert.equal(check(facts,good).type,"compared",group);
}
const misc=[
  ["회비 2만 원","", "empty"],
  ["장소는 2층","장소는 3층","unknown"],
  ["1월 16일에 만나요","1월 17일에 만나요","unknown"],
  ["카드 결제만 가능. 현금 결제 가능","현금 결제 가능","ambiguous"],
  ["카드 결제만 가능","편하게 방문하세요.","unknown"],
  ["수업료 5만 원","수업료 50,000원","compared"],
  ["예약 불가","수업 예약 가능합니다.","issues"],
  ["예약 중단. 가격 5만 원","5만 원입니다.","compared"],
  ["운영시간 10:00~18:00","영업시간은 오전 10시부터 오후 6시입니다.","compared"]
];
for(const [a,b,expected] of misc)assert.equal(check(a,b).type,expected,a);
assert.deepEqual(check("예약 중단. 가격 5만 원","5만 원입니다.").unmatched,["예약"]);
console.log("PASS",examples.length,"public examples × before/after and",misc.length,"coverage cases");
