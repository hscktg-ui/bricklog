// Client-side, same authenticated pipeline as a normal blog request. One row,
// one start, one run. Never attach the operator's active workspace or request
// a publication. Only return the original pack for a separate delivery audit.
import { fetchWithAuth } from "@/lib/api/clientAuth";
import { applyV2AxisResearch } from "@/lib/content/applyV2AxisResearch";
import { mergeWorkspaceBrandIntoInput } from "@/lib/workspace/brandFormSync";
import { slimBlogApiPayload } from "@/lib/generation/slimBlogApiPayload";
import { applySimpleWorkspaceDefaults } from "@/lib/product/simpleWorkspaceDefaults";
import {
  getAsyncBlogPollDeadlineMs,
  getAsyncRunAwaitTimeoutMs,
  getDefaultAsyncPollIntervalMs,
} from "@/lib/config/briclogDefaults";

const messages = {
  invalid_input: "상호, 지역, 업종, 주제를 확인해 주세요.",
  cancelled: "중지했습니다. 이미 접수한 작업은 서버에서 끝날 수 있습니다.",
  auth_required: "로그인 상태와 계정 권한을 확인해 주세요.",
  rate_limit: "요청 횟수 또는 생성 한도에 도달했습니다.",
  research_failed: "자료 조사 결과를 확인하지 못해 원고 생성을 시작하지 않았습니다.",
  start_failed: "생성 작업의 접수 여부를 확인할 수 없습니다.",
  job_missing: "접수한 작업을 찾을 수 없습니다.",
  timeout: "대기 시간 안에 결과를 확인하지 못했습니다.",
  withheld: "운영 검수에서 원고 전달이 보류됐습니다.",
  provider_limit: "AI 서비스의 사용 한도에 도달했습니다.",
  generation_failed: "운영 AI가 원고를 반환하지 않았습니다.",
  service_error: "운영 서버 오류로 요청이 중단됐습니다.",
  network: "서버 응답을 확인할 수 없습니다.",
};
function failure(code) {
  return Object.assign(new Error(messages[code]), {code});
}
// The run route returns the provider mode directly. A failed poll wraps it
// inside result and uses "async_job" as the outer mode.
function providerFailure(payload) {
  const result = payload?.result || payload;
  const markers = [result?.mode, result?.code];
  if (markers.some(value => value === "provider_limit" || /^openai_quota(?:_|$)/.test(value))) {
    return failure("provider_limit");
  }
  if (markers.includes("openai_rate_limit")) return failure("rate_limit");
}
function classify(err, fallback = "network") {
  const provider = providerFailure(err?.payload);
  if (provider) return provider;
  if (Object.hasOwn(messages, err?.code)) return failure(err.code);
  if ([401,403].includes(err?.status)) return failure("auth_required");
  if (err?.status === 429) return failure("rate_limit");
  if (err?.status >= 500) return failure("service_error");
  if (err?.status === 404) return failure("job_missing");
  if (err?.status === 422) return failure("withheld");
  if (err?.code === "GENERATION_TIMEOUT") return failure("timeout");
  return failure(fallback);
}
function wait(ms, signal) {
  return new Promise((resolve,reject)=>{
    if (signal?.aborted) return reject(failure("cancelled"));
    const stop = () => {clearTimeout(timer); reject(failure("cancelled"));};
    const timer = setTimeout(()=>{signal?.removeEventListener("abort",stop); resolve();},ms);
    signal?.addEventListener("abort",stop,{once:true});
  });
}

export async function runProductionBlog(input, {onStage,onJob,signal} = {}) {
  const t0 = Date.now();
  let jobId = "";
  const stop = () => { if (signal?.aborted) throw failure("cancelled"); };
  async function request(path, body, ms) {
    stop();
    // fetchWithAuth only starts its own timeout when no external signal exists.
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, {once:true});
    const timer = setTimeout(abort, ms);
    try {
      const result = await fetchWithAuth(path,{
        method: body == null ? "GET" : "POST",
        ...(body == null ? {cache:"no-store"} : {body:JSON.stringify(body)}),
        redirect:"error",signal:controller.signal,
      });
      stop();
      return result;
    } catch (err) {
      stop();
      if (controller.signal.aborted) throw failure("timeout");
      throw classify(err);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort",abort);
    }
  }
  try {
    stop();
    const axes = {};
    for (const k of ["brandName","region","industry","topic"]) {
      const value = input?.[k];
      if (typeof value !== "string" || !value.trim() || /[<>\r\n]/.test(value)) throw failure("invalid_input");
      axes[k] = value.trim();
    }
    const pipelineInput = applySimpleWorkspaceDefaults(mergeWorkspaceBrandIntoInput({
      ...axes, mainKeyword:axes.topic, blogLengthTier:"medium", v4Speaker:"expert_info",
      researchEnabled:true,skipAutoPipeline:true,v2AxisRequired:true,
      v2PipelineEnforced:true,v3EngineEnforced:true,
    }));
    let researchFailure, researchConfirmed = false;
    onStage?.("자료 조사 중");
    const axis = await applyV2AxisResearch({
      pipelineInput,onStep:onStage,
      generateResearchAsync: async fv=>{
        try {
          const result = await request("/api/content/research",{
            ...axes,mainKeyword:axes.topic,
            researchQuery:fv.researchQuery || (axes.brandName+" "+axes.region+" "+axes.topic),
            researchTypes:fv.researchTypes || ["latest","local","keyword","trend"],
            researchMode:"v2_axis",
          },55_000);
          // A timeout or offline brief is usable as an editor hint, but it
          // cannot establish a successful production research request.
          if (result?.ok !== true || !String(result.research?.mode || "").trim() ||
              ["sla_budget_contextual","offline_fallback","insufficient"].includes(result.research.mode) ||
              result.research.v2Axis?.insufficient === true) {
            throw failure("research_failed");
          }
          researchConfirmed = true;
          return result;
        } catch(err) {
          // The editor may fall back to hints; a production test must not
          // silently lose an authentication or throttling failure.
          researchFailure = classify(err,"research_failed");
          throw researchFailure;
        }
      },
    });
    stop();
    if (researchFailure) throw researchFailure;
    if (!researchConfirmed || !axis?.ok) throw failure("research_failed");
    Object.assign(pipelineInput,axis.input);
    if (input.reference) {
      const ref = input.reference.trim();
      if (ref.length < 12 || ref.length > 300 || /[<>\r\n]/u.test(ref)) throw failure("invalid_input");
      pipelineInput.researchFacts=[{fact:ref,source:"editor_reference"},...(pipelineInput.researchFacts||[])];
    }
    const payload=slimBlogApiPayload(pipelineInput);
    if (payload.brandId || Object.keys(axes).some(k=>payload[k]!==axes[k])) throw failure("invalid_input");
    onStage?.("운영 생성 접수 중");
    const start = await request("/api/content/blog/async/start",payload,20_000);
    if (start?.ok === false || typeof start?.jobId !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(start.jobId)) throw failure("start_failed");
    jobId=start.jobId;
    onJob?.(jobId);
    onStage?.("운영 AI 작성 중");
    const url="/api/content/blog/async/"+jobId;
    const deadline=Date.now()+getAsyncBlogPollDeadlineMs();
    const interval=Math.max(getDefaultAsyncPollIntervalMs(),Number(start.pollIntervalMs)||0);
    let run, runError;
    void request(url+"/run",{},getAsyncRunAwaitTimeoutMs()).then(
      data=>{run=data;},err=>{runError=err;}
    );
    while (Date.now()<deadline) {
      await wait(Math.min(interval,deadline-Date.now()),signal);
      stop();
      if (runError && !["timeout","network"].includes(runError.code)) throw runError;
      let snap = run;
      if (!snap?.blogContent && !snap?.withheld && snap?.ok!==false && !["failed","done"].includes(snap?.status)) {
        try {snap=await request(url,null,15_000);}
        catch(err) {
          if (["timeout","network"].includes(err.code)) continue;
          throw err;
        }
      }
      if (snap?.jobId && snap.jobId!==jobId) throw failure("job_missing");
      const result = snap?.result || snap;
      const provider = providerFailure(snap);
      if (provider) throw provider;
      if (result?.withheld) throw failure("withheld");
      if (snap?.status==="failed" || snap?.ok===false || result?.ok===false) throw failure("generation_failed");
      const pack = result?.blogContent;
      if (pack?.sections?.length) {
        return {jobId,pack,input:pipelineInput,elapsedMs:Date.now()-t0};
      }
      if (snap?.status==="done") throw failure("generation_failed");
    }
    throw failure("timeout");
  } catch (err) {
    const safe=signal?.aborted ? failure("cancelled") : classify(err,"generation_failed");
    safe.elapsedMs=Date.now()-t0;
    if (jobId) safe.jobId=jobId;
    throw safe;
  }
}
