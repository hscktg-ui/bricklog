import { enrichMinimalBlogInput } from "@/lib/llm/blogDeliveryFallback";
import { prepareBriclogPreWriteContext } from "@/lib/content/briclogPreWriteContext";
import { applySignatureResearchServer } from "@/lib/content/applySignatureResearchServer";
import { generateBlogWithLLMFirst } from "@/lib/llm/contentOrchestrator";
import { assertPublicTestSampleGate } from "@/lib/publicTest/publicTestGate";
import { buildPublicTestPreview } from "@/lib/publicTest/buildPublicTestPreview";
import { buildPublicTestMetrics } from "@/lib/publicTest/publicTestMetrics";
import {
  PUBLIC_TEST_GATE_FAIL,
  PUBLIC_TEST_SAMPLES,
} from "@/lib/publicTest/publicTestConfig";
import {
  buildInstantPublicTestPack,
} from "@/lib/publicTest/publicTestInstantSample";
import { resolveIndustryFromFreeText } from "@/lib/simpleIndustry";
import { deliveryConflict } from "@/lib/operations/deliveryGuard.mjs";

function inferPublicTestIndustry(rawInput = {}, sample = null) {
  if (sample?.industry) return sample.industry;
  if (rawInput.industry) return rawInput.industry;
  const haystack = [rawInput.topic, rawInput.brandName, rawInput.storeFeatures]
    .filter(Boolean)
    .join(" ");
  return resolveIndustryFromFreeText(haystack)?.industryLabel || undefined;
}

function buildPublicTestInput(sample, rawInput = {}) {
  const brandName = String(rawInput.brandName || sample?.brandName || "").trim();
  const region = String(rawInput.region || sample?.region || "").trim();
  const topic =
    String(rawInput.topic || sample?.topic || "").trim() ||
    String(rawInput.mainKeyword || "").trim();

  return enrichMinimalBlogInput({
    brandName,
    region,
    topic,
    mainKeyword: topic,
    industry: inferPublicTestIndustry(rawInput, sample),
    includePhrases: sample?.topicTrait || rawInput.includePhrases,
    storeFeatures: rawInput.storeFeatures,
    brandDescription: rawInput.brandDescription,
    blogLengthTier: "short",
    publicTestMode: true,
    v2AxisRequired: true,
    v2PipelineEnforced: true,
    v3EngineEnforced: true,
    betaTestGuardEnforced: true,
    skipAutoPipeline: true,
    directorBriefAddon:
      "【가입 전 샘플】허구 체험·반복·주제 복붙 없이, 브랜드·지역·주제에 맞는 짧고 구체적인 정보만.",
  });
}

export function tryInstantPublicTestSample(rawInput = {}) {
  // Never substitute an industry template for a custom request, including
  // modified topics submitted with a stale sampleId from the form.
  const sample = PUBLIC_TEST_SAMPLES.find((s) =>
    s.brandName === String(rawInput.brandName || "").trim() &&
    s.region === String(rawInput.region || "").trim() &&
    s.topic === String(rawInput.topic || rawInput.mainKeyword || "").trim() &&
    (!rawInput.mainKeyword || s.topic === String(rawInput.mainKeyword).trim()) &&
    ![rawInput.storeFeatures, rawInput.includePhrases, rawInput.brandDescription]
      .some((v) => String(v || "").trim())
  );
  if (!sample) return null;

  const base = buildPublicTestInput(sample, rawInput);
  const preWrite = prepareBriclogPreWriteContext(base);
  const input = {
    ...base,
    ...preWrite,
    contextLock: preWrite.contextLock,
    informationUnits: preWrite.informationUnits,
    knowledgeExpansionReady: preWrite.knowledgeExpansionReady,
    publicTestMode: true,
    sampleId: sample.id,
  };
  const pack = buildInstantPublicTestPack(sample);
  const gate = assertPublicTestSampleGate(input, pack);
  if (!gate.ok) return null;

  return {
    ok: true,
    withheld: false,
    preview: buildPublicTestPreview(pack),
    metrics: buildPublicTestMetrics(input, pack, gate),
    publishReady: false,
    instant: true,
    llmGenerated: false,
    source: "sample",
  };
}

/** Compatibility for prior callers. Custom requests have no demo fallback. */
export function tryDynamicPublicTestInstant() {
  return null;
}

function withhold(userMessage = PUBLIC_TEST_GATE_FAIL) {
  return {
    ok: false, withheld: true, publishReady: false, llmGenerated: false,
    userMessage, retryable: true,
  };
}

async function generatePublicTestPack(input) {
  let result;
  try {
    result = await generateBlogWithLLMFirst(input);
  } catch {
    return {
      pack: null,
      gate: { ok: false, userMessage: "AI 연결이 원활하지 않습니다. 잠시 후 다시 시도해 주세요.", reasons: ["llm_error"] },
    };
  }

  const pack = result?.blogContent;
  if (!result?.ok || result.withheld || result.mode !== "llm" ||
      result.meta?.draftFallback || pack?._meta?.instantSample || pack?._meta?.draftFallback) {
    return { gate: { ok: false, userMessage: "맞춤 초안을 만들지 못했습니다. 잠시 후 다시 시도해 주세요." } };
  }
  const gate = assertPublicTestSampleGate(input, pack);
  return { pack, gate };
}

/**
 * 가입 전 브랜드 테스트 — 검수 미통과 시 본문 미노출 (옵션 2)
 */
export async function runPublicBrandTest(rawInput = {}) {
  const brandName = String(rawInput.brandName || "").trim();
  const region = String(rawInput.region || "").trim();
  const topic =
    String(rawInput.topic || "").trim() ||
    String(rawInput.mainKeyword || "").trim();

  if (!brandName || !region || !topic) {
    return {
      ok: false,
      withheld: true,
      userMessage: "브랜드 · 지역 · 오늘의 주제를 모두 입력해 주세요.",
    };
  }

  const instant = tryInstantPublicTestSample(rawInput);
  if (instant?.ok) return instant;

  const base = buildPublicTestInput(null, rawInput);

  const research = await applySignatureResearchServer(base, "blog").catch(() => null);
  if (!research?.ok) {
    return withhold("브랜드 정보를 확인하지 못했습니다. 매장 특징을 주제에 추가한 뒤 다시 시도해 주세요.");
  }

  const preWrite = prepareBriclogPreWriteContext(research.input);
  const input = {
    ...research.input,
    ...preWrite,
    contextLock: preWrite.contextLock,
    informationUnits: preWrite.informationUnits,
    knowledgeExpansionReady: preWrite.knowledgeExpansionReady,
    v2ResearchReady: true,
    v2PreWriteVerified: true,
    v2AxisVerified: true,
    v2PipelineStage: "information_research_verified",
    publicTestMode: true,
    blogLengthTier: "short",
    skipAutoPipeline: true,
  };

  const { pack, gate } = await generatePublicTestPack(input);
  if (!gate.ok) {
    return withhold(gate.userMessage || PUBLIC_TEST_GATE_FAIL);
  }

  const conflict = deliveryConflict(pack, rawInput, { strict: true });
  if (conflict) return { ...conflict, retryable: true };
  const preview = buildPublicTestPreview(pack);
  const metrics = buildPublicTestMetrics(input, pack, gate);

  return {
    ok: true,
    withheld: false,
    preview,
    metrics,
    publishReady:
      pack._meta?.publishReady === true ||
      pack._meta?.aiEditorAudit?.publishReady === true,
    llmGenerated: true,
    source: "generated",
  };
}
