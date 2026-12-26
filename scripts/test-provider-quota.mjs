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

// Some provider errors carry a structured credit code without a message.
const creditCodeOnly=[
  {code:"credit_balance_exhausted"},
  {type:"credit_balance_exhausted"},
  {error:{code:"credit_balance_exhausted"}},
  {error:{type:"credit_balance_exhausted"}},
  {status:429,code:"credit_balance_exhausted"},
  {status:429,error:{code:"credit_balance_exhausted"}},
];
for (const error of creditCodeOnly) assert.equal(providerCreditExhausted(error),true);
for (const error of [
  {status:429,code:"rate_limit_exceeded"},
  {status:429,error:{type:"requests",code:"rate_limit_exceeded"}},
  {message:"429 requests per minute",type:"rate_limit_error"},
  {code:"credit_balance_exhausted_retryable"},
]) assert.equal(providerCreditExhausted(error),false);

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

// Exercise the actual SDK entry's catch/backoff ordering with injected responses,
// without initializing the real provider or issuing a network request.
for (const error of creditCodeOnly) {
  let attempts=0;
  const send=await make(()=>({responses:{async create(_body,options){
    attempts++;
    assert.equal(options.maxRetries,0);
    throw error;
  }}}),()=>"model",x=>x,providerCreditExhausted);
  await assert.rejects(send([]),e=>e.code==="openai_quota" && e.status===429 && e.message==="insufficient_quota");
  assert.equal(attempts,1);
}
let rpmAttempts=0;
const rpm=await make(()=>({responses:{async create(_body,options){
  rpmAttempts++;
  assert.equal(options.maxRetries,0);
  if(rpmAttempts===1) throw Object.assign(new Error("429 requests per minute"),{status:429,code:"rate_limit_exceeded"});
  return {output_text:"synthetic-recovery"};
}}}),()=>"model",x=>x,providerCreditExhausted);
assert.equal(await rpm([],{emptyRetries:2}),"synthetic-recovery");
assert.equal(rpmAttempts,2);
let terminalRpmAttempts=0;
const terminalRpm=await make(()=>({responses:{async create(){
  terminalRpmAttempts++;
  throw Object.assign(new Error("429 requests per minute"),{status:429,code:"rate_limit_exceeded"});
}}}),()=>"model",x=>x,providerCreditExhausted);
await assert.rejects(terminalRpm([],{emptyRetries:1}),e=>e.code==="rate_limit_exceeded" && e.status===429);
assert.equal(terminalRpmAttempts,1);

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
console.log("PASS: quota classification (5 legacy + 6 code-only + 8 ordinary), SDK credit one attempt (7 fixtures), RPM retry/recovery and ordinary terminal error, one request out of 30 on empty credit");
