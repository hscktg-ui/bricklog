import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withholdPublicTest } from "../lib/publicTest/publicTestFailure.mjs";

// Load the actual custom-brief path with only network and editorial boundaries
// replaced. No API key, DB access, customer data or external requests.
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const src = read("lib/publicTest/runPublicBrandTest.js");
const build = new Function(
  "withholdPublicTest", "generateBlogWithLLMFirst", "assertPublicTestSampleGate",
  "applySignatureResearchServer", "prepareBriclogPreWriteContext", "deliveryConflict",
  "buildPublicTestPreview", "buildPublicTestMetrics", "tryInstantPublicTestSample",
  "buildPublicTestInput", "PUBLIC_TEST_GATE_FAIL",
  src.slice(src.indexOf("async function generatePublicTestPack"))
    .replace("export async function", "async function") + "\nreturn runPublicBrandTest;"
);
const custom = {brandName:"synthetic",region:"서울",topic:"test-only-topic"};
const success = {ok:true,mode:"llm",blogContent:{sections:[{body:"example"}]}};
const events = [];
const warn = console.warn;
let checks = 0;
try {
  console.warn = (...args) => events.push(args);
  async function verify(opts, reason, retryable = false) {
    events.length = 0;
    let writers = 0;
    const run = build(
      withholdPublicTest,
      async (_input, config) => {
        assert.equal(config.requireLive,true);
        writers++;
        if (opts.error) throw opts.error;
        return opts.result || success;
      },
      () => opts.gate || {ok:true},
      async (input, channel, config) => {
        assert.equal(channel,"blog");
        assert.equal(config.requireLive,true);
        if (opts.researchError) throw opts.researchError;
        return {ok:true,input};
      },
      () => ({}), () => opts.conflict, () => ({title:"test"}), () => ({}),
      () => null, (_sample, input) => input, "blocked"
    );
    const result = await run(custom);
    assert.equal(writers,opts.researchError ? 0 : 1);
    assert.equal(result.llmGenerated, !reason);
    assert.equal(result.ok, !reason);
    assert.equal(events.length, reason ? 1 : 0);
    if (reason) {
      assert.equal(result.withheld,true);
      assert.equal(result.preview,undefined);
      assert.equal(result.retryable,retryable);
      assert.equal(events[0][1].reason,reason);
      assert.doesNotMatch(JSON.stringify([events,result]), /test-only-topic|synthetic|example|secret-detail/);
      assert.equal(result.reason,undefined);
    }
    checks++;
  }
  await verify({});
  await verify({researchError:{code:"insufficient_quota",message:"secret-detail"}},"credit_exhausted");
  await verify({error:{code:"openai_quota",status:429}},"credit_exhausted");
  await verify({error:{status:429}},"rate_limit",true);
  await verify({error:new Error("OPENAI_NOT_CONFIGURED")},"provider_config");
  await verify({error:new Error("TIME_BUDGET_EXCEEDED")},"time_budget_exceeded",true);
  await verify({error:new Error("LLM_PARSE_FAILED")},"incomplete_response",true);
  await verify({error:new Error("secret-detail")},"service_error",true);
  await verify({result:{ok:false,withheld:true,meta:{failReasons:["unedited_publish_not_a"]}}},"unedited_publish_not_a");
  await verify({result:{...success,mode:"research_heavy_rescue"}},"non_llm");
  await verify({result:{...success,blogContent:{_meta:{missionProseFallback:true}}}},"fallback");
  await verify({gate:{ok:false,reasons:["industry_contamination","secret-detail"]}},"industry_contamination");
  await verify({gate:{ok:false,reasons:["secret-detail"]}},"quality");
  await verify({conflict:{mode:"operation_conflict",userMessage:"blocked"}},"operation_conflict");
} finally {
  console.warn = warn;
}
console.log("PASS:",checks,"public live draft outcomes, retry behavior and log privacy");
