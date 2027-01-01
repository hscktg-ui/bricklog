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

/* Run the operator client against synthetic research, start, run and poll
 * responses. Keep the editor's soft research fallback out of live checks. */
const runner = read("lib/generation/operatorBatch.js");
const runWith = new AsyncFunction(
  "fetchWithAuth", "applyV2AxisResearch", "mergeWorkspaceBrandIntoInput",
  "slimBlogApiPayload", "applySimpleWorkspaceDefaults", "getAsyncBlogPollDeadlineMs",
  "getAsyncRunAwaitTimeoutMs", "getDefaultAsyncPollIntervalMs",
  runner.slice(runner.indexOf("const messages =")).replace("export async", "async") +
    "\nreturn runProductionBlog;"
);
const synthetic = { brandName:"봄", region:"서울", industry:"서점", topic:"매장 안내" };
const identity = value => value;
async function testRun({ research, response, poll, expected, skipped = false }) {
  const paths = [];
  const execute = await runWith(async path => {
    paths.push(path);
    if (path.endsWith("/research")) return {ok:true, research};
    if (path.endsWith("/start")) return {ok:true, jobId:"job"};
    if (path.endsWith("/run")) {
      if (response instanceof Error) throw response;
      return response;
    }
    return poll;
  }, async ({generateResearchAsync}) => {
    if (!skipped) {
      // The editor catches failures and can proceed with context-only input.
      try { await generateResearchAsync({}); } catch {}
    }
    return {ok:true};
  }, identity, identity, identity, () => 250, () => 250, () => 1);
  if (expected) await assert.rejects(execute(synthetic), {code:expected});
  else assert.equal((await execute(synthetic)).pack.sections.length, 1);
  return paths;
}
for (const researchResult of [
  {}, {mode:"sla_budget_contextual"}, {mode:"offline_fallback"}, {mode:"insufficient"},
  {mode:"llm_synthesis",v2Axis:{insufficient:true}},
]) {
  assert.deepEqual(await testRun({research:researchResult,expected:"research_failed"}), ["/api/content/research"]);
}
assert.deepEqual(await testRun({skipped:true, expected:"research_failed"}), []);
const research = {mode:"llm_synthesis"};
for (const [mode,expected] of [["openai_rate_limit","rate_limit"],["openai_quota_exceeded","provider_limit"]]) {
  const failed = {ok:false,withheld:true,mode};
  const payload = {status:"failed",ok:false,mode:"async_job",result:failed};
  for (const sample of [
    {response:failed},
    {response:{status:"running"},poll:payload},
    {response:Object.assign(new Error("withheld"),{status:503,payload})}
  ]) await testRun({research,...sample,expected});
}
assert.equal((await testRun({research,response:{ok:true,blogContent:{sections:[{body:"검사용"}]}}})).length,3);
console.log("PASS: 6 missing or degraded research cases stop before generation, 6 throttle and quota cases, 1 normal generation");
