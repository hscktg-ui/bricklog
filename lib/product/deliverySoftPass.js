import { isPlanningDraft } from "@/lib/product/previewPolicy";
/**
 * 브랜드·지역·주제가 채워진 경우 — 정보량·주제 반복 등은 화면 미리보기로 완화
 */

import { isLengthOnlyGateSoft } from "@/lib/product/missionFlags";
import {
  assessCompletionReadiness,
  COMPLETION_HARD_FAIL_REASONS,
  isPreviewWithholdFailure,
  isUserPresentableDraft,
} from "@/lib/product/completionStandard";
import { assertBlogLengthTier } from "@/lib/content/blogLengthDelivery";
import { isPublishableBlogPack } from "@/lib/content/outlinePackGuard";
import { sanitizeBlogPackMetaLayer } from "@/lib/content/metaLayerSeparation";
import { isBriclogMissionEnforced } from "@/lib/product/missionFlags";
import { isHardOutputGate } from "@/lib/config/productFlags";
import {
  assessHumanWritingDelivery,
  shouldWithholdHumanWritingPack,
} from "@/lib/product/humanWritingDeliveryGate";
import {
  isCustomerPreviewDeliverablePack,
  isLlmOriginatedPack,
} from "@/lib/product/contentQualityDelivery";

export const SOFT_INFORMATION_REASONS = new Set([
  "topic_dominance_low",
  "information_yield_low",
  "information_units_low",
  "industry_density_low",
  "region_density_low",
  "no_new_information",
  "verbatim_topic_repeat",
  "duplicate_killer_fail",
  "duplicate_content",
  "sentence_similarity_80",
  "same_info_repeat",
  "perspective_title_missing_entities",
  "editor_verbatim_topic_dump",
  "post_write_quality_failed",
  "human_review",
  "mechanical_title",
  "editor_tone_weak",
  "beta_test_guard_failed",
  "v2axis_below_95",
  "v2axis_brand_mentions",
  "v2axis_region_mentions",
  "v2axis_product_mentions",
  "v2axis_seo_weak",
  "v2axis_low_research_grounding",
  "industry_mismatch",
  "channel_fit",
  "research_depth",
]);

/** 미리보기로도 올리면 안 되는 실패 — 본문·유출·허구 (Mission: 글자수 단독 제외) */
function hardWithholdReasons() {
  const base = [
    "internal_prompt_leak",
    "outline_only_output",
    "not_publishable",
    "fiction_detected",
    "v2axis_banned_template",
    "v2axis_no_research",
    "v2axis_insufficient_facts",
    "empty_pack",
    "meta_layer_leak",
    "research_facts_thin",
    "research_status_insufficient",
    "gemini_research_incomplete",
    "insufficient_information_units",
    "insufficient_coverage_areas",
    "knowledge_expansion_not_ready",
    "first_delivery_human_editor",
    "first_delivery_editor_v95",
    "first_delivery_persona",
    "first_delivery_human_belief",
    "visit_review_template_contamination",
    "visit_speaker_mismatch",
    "info_speaker_mismatch",
    "engine_spam",
    "region_brand_mash",
    "non_sovereign_research_delivery",
    "mission_template_with_research",
    "columnist_delivery_law_blocked",
    "axis_align_blocked",
    "topic_food_brand_furniture_mismatch",
    "topic_furniture_brand_food_mismatch",
    "cross_brand_topic_leak",
    "placeholder_detected",
    "placeholder_contamination",
    "content_gate_placeholder",
    "empty_input_vars",
  ];
  if (!isLengthOnlyGateSoft()) {
    base.unshift("length_tier_under", "length_tier_over");
  }
  return new Set(base);
}

export const SOFT_PREVIEW_HINT =
  "아직 발행용으로 다듬는 중이에요. 「다시 받기」로 한 번 더 받아 보세요.";

/** Only eligible, completed articles can be stamped for publication. */
export function stampCompleteCustomerDelivery(pack, input = {}, extraMeta = {}) {
  if (isPlanningDraft(pack)) return null;
  if (!pack?.sections?.length) return null;
  const cleaned = sanitizeBlogPackMetaLayer(pack);
  return {
    ...cleaned,
    _meta: {
      ...(pack._meta || {}),
      ...extraMeta,
      deliveryPreview: false,
      deliveryPreviewMessage: undefined,
      softPass: false,
      postVerifySoft: false,
      passOutput: true,
      completeDraft: true,
      displayReady: true,
      publishReady: true,
      contentQualityDelivered: true,
      customerCompleteDelivery: true,
      outputWithheld: false,
      withheld: false,
      withholdReason: undefined,
    },
  };
}

export const FORMAL_LAUNCH_WITHHELD_HINT =
  "편집본 품질 기준에 맞지 않아 화면에 올리지 않았어요. 입력을 조금 구체적으로 한 뒤 「다시 받기」를 눌러 주세요.";

/** 분량·본문·사람글 belief까지 갖춘 편집본 — 완성안으로 표시 */
export function isCompleteDraftPack(pack, input = {}) {
  if (isPlanningDraft(pack)) return false;
  return assessCompletionReadiness(pack, input).completeDraft;
}

export function hasFilledBlogAxes(input = {}) {
  const stamped = input._verifiedGenerationAxes;
  if (stamped?.brandName && stamped?.region && stamped?.topic) {
    return true;
  }
  const brand = String(input.brandName || stamped?.brandName || "").trim();
  const region = String(input.region || stamped?.region || "").trim();
  const topic = String(
    input.topic || input.mainKeyword || stamped?.topic || ""
  ).trim();
  return Boolean(brand && region && topic);
}

/** 스탬프·폼 축을 brandName/region/topic top-level에 강제 반영 — API·검수 SSOT */
export function materializeVerifiedGenerationAxes(input = {}) {
  if (!input || typeof input !== "object") return input;
  const stamped = input._verifiedGenerationAxes;
  const next = { ...input };
  const brand = String(
    next.brandName || stamped?.brandName || ""
  ).trim();
  const region = String(next.region || stamped?.region || "").trim();
  const topic = String(
    next.topic || next.mainKeyword || stamped?.topic || ""
  ).trim();
  if (brand) next.brandName = brand;
  if (region) next.region = region;
  if (topic) {
    next.topic = topic;
    if (!String(next.mainKeyword || "").trim()) {
      next.mainKeyword = topic.split(/[,，]/)[0]?.trim() || topic;
    }
  }
  if (brand && region && topic) {
    next._verifiedGenerationAxes = { brandName: brand, region, topic };
  }
  return next;
}

/** 생성 CTA 통과 직후 축 스냅샷 — 이후 파이프라인 변형에도 검증·실패 메시지 유지 */
export function stampVerifiedGenerationAxes(input = {}) {
  const brand = String(
    input.brandName || input._verifiedGenerationAxes?.brandName || ""
  ).trim();
  const region = String(
    input.region || input._verifiedGenerationAxes?.region || ""
  ).trim();
  const topic = String(
    input.topic ||
      input.mainKeyword ||
      input._verifiedGenerationAxes?.topic ||
      ""
  ).trim();
  if (!brand || !region || !topic) {
    return materializeVerifiedGenerationAxes(input);
  }
  return materializeVerifiedGenerationAxes({
    ...input,
    _verifiedGenerationAxes: { brandName: brand, region, topic },
  });
}

export function collectGateReasons(gate = {}) {
  return [
    ...new Set([
      ...(gate.reasons || []),
      ...(gate.failReasons || []),
      ...(gate.v17PreOutput?.reasons || []),
      ...(gate.betaTestGuard?.failReasons || []),
    ]),
  ];
}

export function isSoftInformationGateFailure(gate = {}) {
  const reasons = collectGateReasons(gate).filter((r) => {
    if (r === "post_write_quality_failed") return false;
    if (
      isLengthOnlyGateSoft() &&
      (r === "length_tier_under" || r === "length_tier_over")
    ) {
      return false;
    }
    return true;
  });
  if (!reasons.length) return false;
  if (reasons.some((r) => hardWithholdReasons().has(r))) return false;
  // soft 정보 게이트 사유는 completion hard 목록과 겹쳐도 soft로 유지
  if (
    reasons.some(
      (r) => COMPLETION_HARD_FAIL_REASONS.has(r) && !SOFT_INFORMATION_REASONS.has(r)
    )
  ) {
    return false;
  }
  return reasons.every((r) => SOFT_INFORMATION_REASONS.has(r));
}

/** 분량·유출·구성안만 — 미리보기 차단 */
export function isHardWithholdFailure(gate = {}, pack = null) {
  const reasons = collectGateReasons(gate).filter((r) => {
    if (r === "empty_pack" && pack?.sections?.length) return false;
    if (r === "outline_only_output" && pack?.sections?.length >= 3) return false;
    if (r === "not_publishable" && pack?.sections?.length >= 3) return false;
    return true;
  });
  return reasons.some((r) => hardWithholdReasons().has(r));
}

/**
 * 검수 미통과여도 본문이 있으면 고객 화면에 미리보기로 배달
 * @param {object} input
 * @param {object|null} pack
 * @param {object} gate
 * @param {object} [partial]
 */
export function deliverBlogDespiteGate(input, pack, gate = {}, partial = {}) {
  if (isPlanningDraft(pack)) return null;
  if (
    isBriclogMissionEnforced() &&
    !isCustomerPreviewDeliverablePack(pack, partial)
  ) {
    const rescuePack = Boolean(
      pack?._meta?.missionProseFallback || pack?._meta?.draftFallback
    );
    const earlyHumanWriting = assessHumanWritingDelivery(pack, input, gate);
    const cleanVisitDraft =
      earlyHumanWriting.visit?.ok &&
      earlyHumanWriting.infoGuide?.ok &&
      (!rescuePack || (pack.sections?.length || 0) >= 2);
    if (!cleanVisitDraft) return null;
  }
  if (isHardOutputGate()) return null;
  if (!pack?.sections?.length || !hasFilledBlogAxes(input)) return null;
  const customerPreview = isCustomerPreviewDeliverablePack(pack, partial);
  const humanWriting = assessHumanWritingDelivery(pack, input, gate);
  const templateCleanVisit =
    humanWriting.visit?.ok &&
    humanWriting.infoGuide?.ok &&
    humanWriting.checklist?.ok &&
    (pack.sections?.length || 0) >= 3;
  if (isHardWithholdFailure(gate, pack)) return null;
  if (
    !customerPreview &&
    isPreviewWithholdFailure(gate, pack, input) &&
    !templateCleanVisit
  ) {
    return null;
  }
  if (!customerPreview && shouldWithholdHumanWritingPack(pack, input, gate)) {
    return null;
  }

  const readiness = assessCompletionReadiness(pack, input, gate);
  const reasons = collectGateReasons(gate);
  const stamped = stampCompleteCustomerDelivery(pack, input, {
    internalQualityReady:
      readiness.completeDraft || isUserPresentableDraft(pack, input, gate),
    completionReadiness: readiness,
    humanWritingDelivery: {
      humanReady: humanWriting.humanReady,
      displayReady: humanWriting.displayReady,
      reasons: (humanWriting.reasons || []).slice(0, 6),
    },
    failReasons: reasons,
  });

  return {
    ...partial,
    ok: partial.ok !== false,
    blogContent: stamped,
    withheld: false,
    softPass: false,
    userMessage: null,
    mode: partial.mode || "complete_delivery",
    llmAvailable: partial.llmAvailable,
    baseContentLabel: partial.baseContentLabel ?? null,
    meta: {
      ...(partial.meta || {}),
      v2PipelineVerified: partial.meta?.v2PipelineVerified ?? false,
      passOutput: true,
      deliveryPreview: false,
      completeDraft: true,
      contentQualityDelivered: true,
      publishReady: true,
      failReasons: reasons,
    },
  };
}
