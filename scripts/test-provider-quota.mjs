import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {providerCreditExhausted} from "../lib/llm/providerQuota.mjs";

for(const err of [
  {code:"insufficient_quota"},{message:"429 You have no credits remaining. Add credits to continue using the API."},
  {error:{code:"billing_hard_limit_reached"}},{message:"You exceeded your current quota"},
  {code:"openai_quota"}
]) assert.equal(providerCreditExhausted(err),true);
for(const err of [{status:429},{message:"429 requests per minute"},{status:502},null])
  assert.equal(providerCreditExhausted(err),false);

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const sdk=read("lib/llm/openaiClient.js").split("import ").at(-1);
let calls=0;
const make=new AsyncFunction("getOpenAIClient","resolveWriterModel","buildChatCompletionCreateParams","providerCreditExhausted",
  sdk.slice(sdk.indexOf("function redactSecrets")).replace("export async","async")+"\nreturn callOpenAIChat;");
const chat=await make(()=>({responses:{async create(body,options){
  calls++;
  assert.equal(options.maxRetries,0);
  throw Object.assign(new Error("429 You have no credits remaining."),{status:429});
}}}),()=>"model",x=>x,providerCreditExhausted);
await assert.rejects(chat([]),e=>e.code==="openai_quota" && e.message==="insufficient_quota");
assert.equal(calls,1);

const operator=read("components/admin/OperatorBatch.jsx");
const start=operator.slice(operator.indexOf("async function start()"),operator.indexOf("  function stop()"))
  .replace('await import("@/lib/generation/operatorBatch")', "deps");
const rows=Array.from({length:30},(_,n)=>({n,input:{}}));
let requests=0,notice="",busy=false;
const active={current:null};
await new AsyncFunction("active","pending","rows","deps","setNotice","setBusy","setRows",start+"\nawait start()")(
  active,rows.length,rows,{async runProductionBlog(){
    requests++;
    throw Object.assign(new Error("provider limit"),{code:"provider_limit"});
  }},s=>notice=s,val=>busy=val,()=>{});
assert.equal(requests,1);
assert.match(notice,/잔액/);
assert.equal(busy,false);
assert.equal(active.current,null);
console.log("PASS: quota classification, one SDK attempt and one request out of 30 on empty credit");
