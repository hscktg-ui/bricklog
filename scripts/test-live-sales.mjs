import assert from "node:assert/strict";
import { compareSales, decodeSales, salesTemplate, MAX_CSV_BYTES } from "../lib/live/sales.mjs";

const days=Array.from({length:7},(_,i)=>"2026-12-"+(24-i));
const report={start:days[6],end:days[0],stores:["grabgo-unjeong","grabgo-siksa","grabgo-samsong","grabgo-ilsan"].map((slug,j)=>({
  slug, title:"테스트 매장 "+(j+1),daily:days.map((day,i)=>({day,view:(i+1)*(j+1),inquiry:i===0?2:0})),
}))};
const template=salesTemplate(report);
const header="날짜,지점코드,결제건수,매출액";
assert.equal(template.split("\r\n").length,30);
assert.ok(template.startsWith("\uFEFF"+header+"\r\n2026-12-18,grabgo-unjeong,,"));
assert.ok(!template.includes("테스트 매장"));
assert.throws(()=>compareSales(report,template),/결제 건수와 매출액/);
const csv=template
  .replace("2026-12-18,grabgo-unjeong,,","2026-12-18,grabgo-unjeong,0,0")
  .replace("2026-12-19,grabgo-siksa,,",'2026-12-19,grabgo-siksa,"3","40,000"')
  .replace("2026-12-20,grabgo-samsong,,","2026-12-20,grabgo-samsong,1,")
  .replace("2026-12-24,grabgo-unjeong,,","2026-12-24,grabgo-unjeong,1,12000");
const result=decodeSales(report,new TextEncoder().encode(csv).buffer);
assert.deepEqual(result,{incomplete:1,results:[
  {slug:"grabgo-unjeong",title:"테스트 매장 1",dates:[days[6],days[0]],view:8,inquiry:2,count:1,amount:12000},
  {slug:"grabgo-siksa",title:"테스트 매장 2",dates:[days[5]],view:12,inquiry:0,count:3,amount:40000}
]});
const row="2026-12-24,grabgo-unjeong,1,10000";
for(const invalid of [
  row+",이름",row+",",row+"\n"+row,"2026-12-24,grabgo-unjeong,,\n"+row,
  row.replace("grabgo-unjeong","grabgo-index"),row.replace("24,","25,"),
  ...["-1","1e3","NaN","1.5","=1+2","01000000000","010-0000-0000","user@example.org","9007199254740992"].map(v=>row.replace("10000",v))
]) assert.throws(()=>compareSales(report,[header,invalid].join("\n")));
assert.throws(()=>compareSales(report,header+",연락처\n"+row));
assert.throws(()=>compareSales(report,header+"\n"+row.replace("10000","9007199254740991")+"\n"+row.replace("24,","23,")),/합계/);
assert.throws(()=>decodeSales(report,new Uint8Array([255,255])),/UTF-8/);
assert.throws(()=>decodeSales(report,new ArrayBuffer(MAX_CSV_BYTES+1)),/1MB/);
assert.throws(()=>salesTemplate({...report,stores:[{...report.stores[0],slug:"=1+1"}]}));
assert.equal(compareSales(report,[header,row].join("\n")).results[0].amount,10000);
console.log("PASS · 4-store CSV, matched dates, missing/zero, invalid rows, strict UTF-8 and integer limits");
