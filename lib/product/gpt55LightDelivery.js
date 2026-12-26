/**
 * GPT-5.6 Light Delivery — 조사 → Writer(GPT) → 경량 점검 → 발행 전 화자·최종 마감
 * Mission/Editor/2차 GPT Writer는 fallback·심각 미달 때만.
 */
import { editGuideCopy } from "./guideCopy.mjs";
import { countBlogBodyCharsWithSpaces } from "@/lib/prompts/engine/textUtils";
import { resolveBlogLengthTier, DEFAULT_BLOG_LENGTH_TIER } from "@/lib/constants";
import { isGpt55WriterDominant } from "@/lib/llm/llmProvider";
import {
  isGpt55LlmPack,
  shouldPreserveGpt55LlmPackBody,
} from "@/lib/product/gpt55LlmPackGuard";
import { detectCatalogContamination, stripCatalogContaminationFromBlogPack } from "@/lib/product/catalogContaminationGuard";
import {
  applyDuplicateKiller,
  stripGlobalExactDuplicateSentences,
} from "@/lib/content/duplicateKillerEngine";
import { stripSearchSnippetLeakFromPack } from "@/lib/product/brandJournalistDirective";
import { stripContentGateViolationsFromPack } from "@/lib/product/contentGateSystem";
import { sanitizeVerbatimTopicInPack } from "@/lib/content/informationUnitEngine";
import { sanitizeBlogPackMetaLayer } from "@/lib/content/metaLayerSeparation";
import { stripBlogPackHashtags } from "@/lib/content/informationalTopicPackGate";
import { scrubCustomerForbiddenSurfaceInPack } from "@/lib/copy/customerFacing";
import { applyDisplayBodyGuardPack } from "@/lib/content/displayBodyGuards";
import { collapseMechanicalHookFlood } from "@/lib/content/mechanicalHookGuard";
import { ensureNaverChannelClean } from "@/lib/content/v17PostProcess";
import { polishNaverBlogVoice } from "@/lib/channel/naverBlogEngineRules";
import { applyGoldenSafeEdit } from "@/lib/golden/goldenSafeEditEngine";
import { assertNoPlaceholderContamination } from "@/lib/content/placeholderContaminationEngine";
import { guardPackAgainstShrink } from "@/lib/product/packShrinkGuard";
import { stampDeliveryGradeMeta } from "@/lib/product/deliveryGrade";
import {
  finalizeWriterFirstBlogDelivery,
  isWriterFirstDeliveryEnabled,
} from "@/lib/product/writerFirstDelivery";
import { HUMAN_MIN_SECTIONS } from "@/lib/product/deliveryGrade";
import { formatBlogFullCopy } from "@/utils/copyFormatter";
import { ensureMinBlogSections } from "@/lib/content/blogLengthControl";
import {
  applyMasterRebuildPostWritePass,
  isBriclogMasterRebuildEnforced,
} from "@/lib/product/briclogMasterRebuildPipeline";
import { assessHumanColumnContract } from "@/lib/product/humanColumnContract";
import { assessColumnVisitNorthStar } from "@/lib/product/columnVisitNorthStar";
import { isBriclogMaxQualityEnabled } from "@/lib/config/briclogMaxQuality";
import { isCustomerTwoMinuteSlaMode } from "@/lib/config/briclogFastPipeline";
import { isLlmOriginatedPack } from "@/lib/product/llmPackOrigin";
import { weaveResearchFactsIntoPack } from "@/lib/content/researchGroundedHumanPack";
import { applyExperienceRepairToPack } from "@/lib/product/briclogExperienceOpinionEngine";

export const GPT55_LIGHT_DELIVERY_VERSION = "gpt55-light-v1";

export function isGpt55LightPathEnabled() {
  return isGpt55WriterDominant();
}

/** GPT-5.6 LLM 원고 — Max Quality 시 풀 humanity·에디터 경로 */
export function shouldUseGpt55LightDelivery(pack, input = {}) {
  if (isBriclogMaxQualityEnabled()) return false;
  if (!isGpt55LightPathEnabled()) return false;
  return shouldPreserveGpt55LlmPackBody(pack, input) || isGpt55LlmPack(pack, input);
}

/** GPT-5.6 LLM 원고 — Max Quality·미달 시 Writer·풀 에디터 항상 실행 */
export function shouldSkipWriterEngineForGpt55(pack, input = {}) {
  if (isBriclogMaxQualityEnabled()) return false;
  if (!shouldUseGpt55LightDelivery(pack, input)) return false;
  if (!pack?.sections?.length) return true;
  if ((pack.sections?.length || 0) < HUMAN_MIN_SECTIONS) return false;
  const contract = assessHumanColumnContract(pack, input);
  return contract.ok && contract.humanVoiceMet;
}

function polishGpt55VoiceField(text = "") {
  return polishNaverBlogVoice(String(text || "").trim());
}

/** 발행 직전 — GPT 원고 화자·말투만 (칼럼 소제목·Mission arc 주입 없음) */
export function applyGpt55VoiceFinalPass(pack, input = {}, options = {}) {
  if (!pack?.sections?.length) return pack;
  if (!options.force && pack._meta?.gpt55VoiceFinalPass) return pack;

  const sections = (pack.sections || []).map((sec) => ({
    ...sec,
    body: polishGpt55VoiceField(sec.body),
    heading: polishGpt55VoiceField(sec.heading),
  }));

  return {
    ...pack,
    sections,
    conclusion: pack.conclusion ? polishGpt55VoiceField(pack.conclusion) : pack.conclusion,
    _meta: {
      ...(pack._meta || {}),
      gpt55VoiceFinalPass: true,
      humanVoiceDeliveryPass: true,
    },
  };
}

/** 중간·발행 전 — 사실·중복·오염만 정리 (본문 재작성·tier 패딩 없음) */
export function applyGpt55PrePublishChecks(pack, input = {}, {expertGuide=false} = {}) {
  if (!pack?.sections?.length) return pack;
  // A useful instruction in an expert guide is not checklist filler.
  const contaminated=expertGuide && [pack.title,pack.conclusion,...pack.sections.flatMap(s=>[s.heading,s.body])].some(detectCatalogContamination);
  let next = expertGuide && !contaminated ? pack : stripCatalogContaminationFromBlogPack(pack);
  next = stripSearchSnippetLeakFromPack(next, input);
  next = stripContentGateViolationsFromPack(next, input, {expertGuide});
  // The review rewriter and topic padding can invent a store visit or
  // replace an entire advisory sentence. No such additions for guides.
  if (expertGuide) {
    next = editGuideCopy(next);
  } else {
    next = sanitizeVerbatimTopicInPack(next, input, "blog");
    next = applyDuplicateKiller(next, { input }, "blog");
    next = stripGlobalExactDuplicateSentences(next);
    next = applyDuplicateKiller(next, { input }, "blog");
  }
  next = sanitizeBlogPackMetaLayer(next);
  if (!expertGuide) next = ensureNaverChannelClean(next, input);
  next = stripBlogPackHashtags(next);
  next = scrubCustomerForbiddenSurfaceInPack(next);
  next = applyDisplayBodyGuardPack(next, input);
  if (!expertGuide) next = collapseMechanicalHookFlood(next, input);
  if (!expertGuide) {
    next = weaveResearchFactsIntoPack(next, input);
    next = applyExperienceRepairToPack(next, input);
    next = applyGoldenSafeEdit(next, input, {
      forceVoice: "seupnida",
      forceApply: true,
    });
  }
  return {
    ...next,
    _meta: {
      ...(next._meta || {}),
      expertGuide,
      gpt55PrePublishChecks: true,
    },
  };
}

/**
 * UI 송출 — finalizeBlogPackForUi 대체 (GPT-5.6 LLM)
 */
export function finalizeGpt55BlogPackForUi(pack, input = {}) {
  if (!pack?.sections?.length) return pack;
  if (
    pack._meta?.columnistSovereignLlm &&
    pack._meta?.visitReviewBenchmarkOk &&
    isCustomerTwoMinuteSlaMode()
  ) {
    let next = pack._meta?.expertGuide ? pack : stripGlobalExactDuplicateSentences(pack);
    next = applyDisplayBodyGuardPack(next, input);
    if (!pack._meta?.expertGuide) next = applyGpt55VoiceFinalPass(next, input, { force: true });
    return {
      ...next,
      _meta: {
        ...(next._meta || {}),
        gpt55LightDelivery: true,
        columnistFastUi: true,
        gpt55LightDeliveryVersion: GPT55_LIGHT_DELIVERY_VERSION,
        generationMode: next._meta?.generationMode || "columnist_sovereign",
      },
    };
  }
  const inbound = pack;
  let next = applyGpt55PrePublishChecks(pack, input);
  if (isBriclogMasterRebuildEnforced()) {
    next = applyMasterRebuildPostWritePass(next, input, { force: true });
  }
  next = applyGpt55VoiceFinalPass(next, input, { force: true });
  next = guardPackAgainstShrink(inbound, next, { stage: "gpt55LightDelivery" });
  next = isWriterFirstDeliveryEnabled()
    ? finalizeWriterFirstBlogDelivery(next, input)
    : finalizeContentQualityForDelivery(next, input, "blog", {
        afterWriterEngine: Boolean(next._meta?.briclogWriterEngine),
      });
  return {
    ...next,
    _meta: {
      ...(next._meta || {}),
      gpt55LightDelivery: true,
      gpt55LightDeliveryVersion: GPT55_LIGHT_DELIVERY_VERSION,
      generationMode:
        next._meta?.generationMode ||
        pack._meta?.generationMode ||
        "llm_gpt55",
    },
  };
}

/**
 * 화면 표시 — ensureBlogDisplayPack 대체 (GPT-5.6 LLM)
 */
export function ensureGpt55BlogDisplayPack(blog, input = {}) {
  if (!blog?.sections?.length) return blog;

  let pack = applyGpt55PrePublishChecks(blog, input);
  pack = applyGpt55VoiceFinalPass(pack, input, { force: true });
  pack = stampDeliveryGradeMeta(pack, input);

  const primaryTitle = String(
    pack.representativeTitle || pack.title || blog.representativeTitle || blog.title || ""
  ).trim();
  if (primaryTitle) {
    pack = {
      ...pack,
      title: primaryTitle,
      representativeTitle: primaryTitle,
      titles: [primaryTitle],
    };
  }

  const placeholderGate = assertNoPlaceholderContamination(pack, input);
  pack = isWriterFirstDeliveryEnabled()
    ? finalizeWriterFirstBlogDelivery(pack, input)
    : finalizeContentQualityForDelivery(pack, input, "blog", {
        afterWriterEngine: Boolean(pack._meta?.briclogWriterEngine),
      });
  return {
    ...pack,
    fullCopyText: formatBlogFullCopy(pack, {
      includeSubheadings: pack._meta?.includeSubheadings !== false,
    }),
    _meta: {
      ...(pack._meta || {}),
      gpt55LightDisplay: true,
      gpt55LightDeliveryVersion: GPT55_LIGHT_DELIVERY_VERSION,
      displayLightPath: true,
      placeholderContamination: placeholderGate.counts,
      placeholderWithheld: !placeholderGate.ok || undefined,
    },
  };
}

/** postProcessLlmBlog — delivery 전 경량 마감 (finalizeContentQuality는 UI 송출에서 1회) */
export function applyGpt55PostWriteLightPass(pack, input = {}) {
  if (!pack?.sections?.length) return pack;
  const inbound = pack;
  let next = applyGpt55PrePublishChecks(pack, input);
  if (isBriclogMasterRebuildEnforced()) {
    next = applyMasterRebuildPostWritePass(next, input, { force: true });
  }
  next = applyGpt55VoiceFinalPass(next, input, { force: true });
  next = guardPackAgainstShrink(inbound, next, { stage: "gpt55PostWrite" });
  return {
    ...next,
    _meta: {
      ...(next._meta || {}),
      gpt55PostWriteLight: true,
      gpt55LightDeliveryVersion: GPT55_LIGHT_DELIVERY_VERSION,
    },
  };
}

/** humanityFinishPass 대체 — Mission tier refill 루프 없음 */
export function applyGpt55HumanityLightFinish(pack, ctx = {}, channel = "blog") {
  if (channel !== "blog" || !pack?.sections?.length) return pack;
  const input = ctx.input || ctx;
  const inbound = pack;
  let next = applyGpt55PrePublishChecks(pack, input);
  if (isBriclogMasterRebuildEnforced()) {
    next = applyMasterRebuildPostWritePass(next, input, { force: true });
  }
  next = applyGpt55VoiceFinalPass(next, input, { force: true });
  next = guardPackAgainstShrink(inbound, next, { stage: "gpt55HumanityLight" });
  next = finalizeContentQualityForDelivery(next, input, "blog", {
    afterWriterEngine: Boolean(next._meta?.briclogWriterEngine),
  });
  return {
    ...next,
    _meta: {
      ...(next._meta || {}),
      humanityFinishPass: {
        applied: true,
        channel: "blog",
        gpt55Light: true,
        beliefScore: next._meta?.humanBeliefScore,
        beliefOk: next._meta?.humanBelief?.ok,
      },
      gpt55LightDelivery: true,
    },
  };
}

/** salvage·postVerify — Mission tier·editor structure 패딩 없이 중복·오염만 정리 */
export function applyGpt55SalvageLightPass(pack, input = {}) {
  if (!pack?.sections?.length) return pack;
  const ctx = { input, ...input };
  const inbound = pack;
  let next = applyDuplicateKiller(pack, ctx, "blog");
  next = stripGlobalExactDuplicateSentences(next);
  if ((next.sections || []).length < HUMAN_MIN_SECTIONS) {
    next = ensureMinBlogSections(next, ctx, input, HUMAN_MIN_SECTIONS);
  }
  next = applyGpt55PrePublishChecks(next, input);
  if (isBriclogMasterRebuildEnforced()) {
    next = applyMasterRebuildPostWritePass(next, input, { force: true });
  }
  next = applyGpt55VoiceFinalPass(next, input, { force: true });
  next = applyDisplayBodyGuardPack(next, input);
  next = guardPackAgainstShrink(inbound, next, { stage: "gpt55SalvageLight" });
  return {
    ...next,
    _meta: {
      ...(next._meta || {}),
      postVerifySalvaged: true,
      gpt55SalvageLight: true,
      llmSalvageLight: true,
      blocked: false,
    },
  };
}

/** Heavy v2 gate 실패 시 — writer-first light path로 칼럼 복붙 가능 여부 재판정 */
export function tryWriterFirstOrchestratorDelivery(pack, input = {}) {
  if (!isWriterFirstDeliveryEnabled() || !pack?.sections?.length) return null;
  if (
    !isLlmOriginatedPack(pack, input) &&
    !isGpt55LlmPack(pack, input) &&
    !shouldPreserveGpt55LlmPackBody(pack, input)
  ) {
    return null;
  }

  const north = assessColumnVisitNorthStar(pack, input);
  const chars = countBlogBodyCharsWithSpaces(pack);
  const canEscape =
    north.spam.ok &&
    (pack.sections?.length || 0) >= 3 &&
    chars >= 400 &&
    north.readability.hitCount >= 2;
  if (!canEscape) return null;

  let light = applyGpt55SalvageLightPass(pack, input);
  if (!light?.sections?.length) light = pack;

  const readAloud = light._meta?.readAloudHumanGate;
  const engineSpam = readAloud?.hardReasons?.includes("engine_spam_draft");
  if (engineSpam || light._meta?.regionBrandMashOk === false) return null;

  return {
    ...light,
    _meta: {
      ...light._meta,
      outputWithheld: false,
      withholdReason: undefined,
      publishReady: true,
      columnVisitNorthStarOk: north.publishOk,
      writerFirstDelivery: true,
      writerFirstOrchestratorEscape: true,
      passOutput: true,
      columnistDeliveryOk: true,
      generationMode: light._meta?.generationMode || "llm_gpt55",
    },
  };
}

export function scoreGpt55LightDeliveryReadiness(pack, input = {}) {
  const placeholder = assertNoPlaceholderContamination(pack, input);
  const tier = resolveBlogLengthTier(input.blogLengthTier || DEFAULT_BLOG_LENGTH_TIER);
  const chars = countBlogBodyCharsWithSpaces(pack);
  return {
    ok: placeholder.ok && (pack.sections?.length || 0) >= HUMAN_MIN_SECTIONS,
    chars,
    tierMin: tier.min,
    placeholderOk: placeholder.ok,
  };
}
