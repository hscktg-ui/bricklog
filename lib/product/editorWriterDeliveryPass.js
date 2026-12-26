/**
 * 에디터·작가 관점 송출 — 반복 제거 후 분량·서사 보강
 */
import { resolveBlogLengthTier, DEFAULT_BLOG_LENGTH_TIER } from "@/lib/constants";
import { countBlogBodyCharsWithSpaces } from "@/lib/prompts/engine/textUtils";
import { getBlogFullText } from "@/utils/qualityCheck";
import { isBriclogMissionEnforced } from "@/lib/product/missionFlags";
import { isClientResearchPreVerified } from "@/lib/config/briclogFastPipeline";
import {
  applyEditorDuplicateSweep,
  detectDuplicateKillerIssues,
} from "@/lib/content/duplicateKillerEngine";
import {
  weaveSectionPlanGaps,
  ensureTierMinConclusion,
} from "@/lib/content/editorQualityEngine";
import { ensureMissionProseTierLength } from "@/lib/content/missionProseGate";
import { deepenMissionProseToMin } from "@/lib/llm/missionProseFallback";
import { finalizeMissionProsePack, deepenDensityFirstPack } from "@/lib/product/missionProseEngine";
import { deepenPackBodiesToMin } from "@/lib/content/blogLengthDeepen";
import {
  buildResearchFactLines,
  hasUsableResearchFacts,
  weaveResearchFactsIntoPack,
  buildResearchGroundedHumanPack,
} from "@/lib/content/researchGroundedHumanPack";
import { scoreInformationYield } from "@/lib/content/informationEngine";
import {
  applyHumanColumnProsePass,
  scoreHumanColumnProseContamination,
} from "@/lib/product/humanColumnProseEngine";
import { applyDisplayBodyGuardPack } from "@/lib/content/displayBodyGuards";
import { resolveBriclogIndustryKey } from "@/lib/product/industryContextEngine";
import { stripFurnitureIndustryLeakFromPack } from "@/lib/product/briclogEngineV4";
import { shouldSuppressLengthTopoff } from "@/lib/product/coreContentEngine";
import { shouldPreferNaturalnessOverDensity } from "@/lib/product/naturalVoiceDelivery";
import { assessHumanColumnContract } from "@/lib/product/humanColumnContract";
import { isMissionFallbackPack } from "@/lib/product/briclogWriterEngine";
import { isVisitReviewSovereignEligible } from "@/lib/product/visitReviewSovereignEngine";
import { getChannelFullText } from "@/lib/content/channelPack";
import { weaveResearchFactsIntoChannelPack } from "@/lib/content/researchGroundedHumanPack";
import { PLACE_CHANNEL } from "@/styles/channels/placeStyle";
import { strengthenInstagramCaption } from "@/lib/channel/instagramExpertPanel";


/**
 * 중복 제거 후 tier min 미달이면 — 조사·섹션 플랜·칼럼 서사로 분량 보강 (패딩 문장 금지)
 * @param {object} pack
 * @param {object} input
 * @param {object} [ctx]
 */
export function applyEditorWriterLengthPass(pack, input = {}, ctx = {}) {
  if (!pack?.sections?.length || !isBriclogMissionEnforced()) return pack;
  if (pack?._meta?.visitReviewSovereignLlm) return pack;
  if (
    isVisitReviewSovereignEligible(input) &&
    isMissionFallbackPack(pack, input)
  ) {
    return pack;
  }

  const tier = resolveBlogLengthTier(input.blogLengthTier || DEFAULT_BLOG_LENGTH_TIER);
  const target = tier.min;
  const inboundChars = countBlogBodyCharsWithSpaces(pack);
  let next = pack;
  let chars = inboundChars;

  const finishPass = (dupOk = true) => ({
    ...next,
    _meta: {
      ...(next._meta || {}),
      editorWriterLengthPass: true,
      editorWriterLengthMet: chars >= target,
      editorWriterLengthChars: chars,
      editorWriterLengthTarget: target,
      editorWriterLengthDupOk: dupOk,
    },
  });

  const applyLightSweep = () => {
    const dupBefore = detectDuplicateKillerIssues(getBlogFullText(next));
    if (!dupBefore.ok) {
      next = applyEditorDuplicateSweep(next, { input, ...ctx }, "blog");
      chars = countBlogBodyCharsWithSpaces(next);
    }
    next = applyDisplayBodyGuardPack(next, input);
    chars = countBlogBodyCharsWithSpaces(next);
    if (chars < inboundChars) {
      next = pack;
      chars = inboundChars;
      next = {
        ...next,
        _meta: { ...(next._meta || {}), editorWriterShrinkGuard: true },
      };
    }
    if (resolveBriclogIndustryKey(input) === "furniture") {
      const beforeStrip = chars;
      next = stripFurnitureIndustryLeakFromPack(next, input);
      chars = countBlogBodyCharsWithSpaces(next);
      if (chars < beforeStrip * 0.9 && beforeStrip >= 120) {
        next = pack;
        chars = inboundChars;
      }
    }
    return finishPass(detectDuplicateKillerIssues(getBlogFullText(next)).ok);
  };

  if (shouldSuppressLengthTopoff(pack, input) && inboundChars >= 240) {
    return applyLightSweep();
  }

  if (shouldPreferNaturalnessOverDensity(pack, input)) {
    const voiceContract = assessHumanColumnContract(pack, input);
    if (voiceContract.humanVoiceMet || voiceContract.beliefScore >= 85) {
      return applyLightSweep();
    }
  }

  if (chars >= target) {
    next = applyEditorDuplicateSweep(next, { input, ...ctx }, "blog");
    next = applyDisplayBodyGuardPack(next, input);
    chars = countBlogBodyCharsWithSpaces(next);
    const dupFinal = detectDuplicateKillerIssues(getBlogFullText(next));
    return {
      ...next,
      _meta: {
        ...(next._meta || {}),
        editorWriterLengthPass: true,
        editorWriterLengthMet: true,
        editorWriterLengthChars: chars,
        editorWriterLengthTarget: target,
        editorWriterLengthDupOk: dupFinal.ok,
      },
    };
  }

  if (hasUsableResearchFacts(input)) {
    next = weaveResearchFactsIntoPack(next, input);
    chars = countBlogBodyCharsWithSpaces(next);
  }

  if (chars < target) {
    next = weaveSectionPlanGaps(next, input);
    chars = countBlogBodyCharsWithSpaces(next);
  }

  if (chars < target) {
    next = ensureTierMinConclusion(next, input);
    chars = countBlogBodyCharsWithSpaces(next);
  }

  const yieldBefore = scoreInformationYield(getBlogFullText(next), { input }, "blog");
  if (chars < target && (!yieldBefore.ok || chars < target * 0.82)) {
    const researchLines = hasUsableResearchFacts(input)
      ? buildResearchFactLines(input, 10)
      : [];
    next = deepenPackBodiesToMin(
      next,
      target,
      { ...ctx, input, researchLines },
      input
    );
    chars = countBlogBodyCharsWithSpaces(next);
  }

  const proseScore = scoreHumanColumnProseContamination(next, input);
  if (
    chars < target * 0.9 &&
    (!next._meta?.humanColumnProsePass || !proseScore.ok)
  ) {
    next = applyHumanColumnProsePass(next, input);
    chars = countBlogBodyCharsWithSpaces(next);
  }

  if (chars < target) {
    next = ensureMissionProseTierLength(next, { input, ...ctx });
    chars = countBlogBodyCharsWithSpaces(next);
  }

  if (chars < target) {
    next = deepenMissionProseToMin(next, target, input);
    chars = countBlogBodyCharsWithSpaces(next);
  }

  if (chars < target) {
    let round = 0;
    const densityCap = shouldPreferNaturalnessOverDensity(next, input) ? 2 : isClientResearchPreVerified(input) ? 5 : 8;
    const researchLines = hasUsableResearchFacts(input)
      ? buildResearchFactLines(input, 12)
      : [];
    while (chars < target && round < densityCap) {
      next = deepenDensityFirstPack(next, target, input, {
        polishAfter: true,
        seedOffset: round + 4,
        researchLines,
      });
      const afterRound = countBlogBodyCharsWithSpaces(next);
      if (afterRound <= chars) break;
      chars = afterRound;
      round += 1;
    }
  }

  if (chars < target) {
    next = finalizeMissionProsePack(next, input, { min: target, target });
    chars = countBlogBodyCharsWithSpaces(next);
  }

  if (chars < target && hasUsableResearchFacts(input)) {
    const grounded = buildResearchGroundedHumanPack({
      ...input,
      blogLengthTier: input.blogLengthTier || DEFAULT_BLOG_LENGTH_TIER,
    });
    const groundedChars = countBlogBodyCharsWithSpaces(grounded);
    if (groundedChars > chars && groundedChars >= inboundChars * 0.92) {
      next = {
        ...grounded,
        title: next.title || grounded.title,
        representativeTitle:
          next.representativeTitle || grounded.representativeTitle,
        conclusion: next.conclusion || grounded.conclusion,
        _meta: {
          ...(next._meta || {}),
          ...(grounded._meta || {}),
          editorWriterGroundedRefill: true,
        },
      };
      chars = groundedChars;
    }
  }

  if (chars < target) {
    let round = 0;
    const researchLines = hasUsableResearchFacts(input)
      ? buildResearchFactLines(input, 14)
      : [];
    while (chars < target && round < 4) {
      next = deepenDensityFirstPack(next, target, input, {
        polishAfter: true,
        seedOffset: round + 12,
        researchLines,
      });
      const afterRound = countBlogBodyCharsWithSpaces(next);
      if (afterRound <= chars) break;
      chars = afterRound;
      round += 1;
    }
  }

  next = applyEditorDuplicateSweep(next, { input, ...ctx }, "blog");
  chars = countBlogBodyCharsWithSpaces(next);

  if (chars < target) {
    next = deepenMissionProseToMin(next, target, input);
    chars = countBlogBodyCharsWithSpaces(next);
    next = applyEditorDuplicateSweep(next, { input, ...ctx }, "blog");
  }

  next = applyDisplayBodyGuardPack(next, input);
  chars = countBlogBodyCharsWithSpaces(next);
  if (chars < inboundChars * 0.9 && inboundChars >= 120) {
    next = pack;
    chars = inboundChars;
    next = {
      ...next,
      _meta: {
        ...(next._meta || {}),
        editorWriterShrinkGuard: true,
      },
    };
  }
  const dupFinal = detectDuplicateKillerIssues(getBlogFullText(next));

  if (resolveBriclogIndustryKey(input) === "furniture") {
    const beforeStrip = chars;
    next = stripFurnitureIndustryLeakFromPack(next, input);
    chars = countBlogBodyCharsWithSpaces(next);
    if (chars < beforeStrip * 0.9 && beforeStrip >= 120) {
      next = pack;
      chars = inboundChars;
    }
  }

  if (chars < inboundChars) {
    next = pack;
    chars = inboundChars;
  }

  return finishPass(dupFinal.ok);
}

/**
 * 반복 제거 + (필요 시) 작가 관점 분량 보강 — 송출 직전 SSOT
 */
export function applyEditorWriterDeliveryPass(pack, input = {}, ctx = {}) {
  if (!pack?.sections?.length) return pack;
  return applyEditorWriterLengthPass(pack, input, ctx);
}

function resolveInstaMinChars(input = {}) {
  const len = String(input.instaBodyLength || "medium").toLowerCase();
  if (len === "short") return 120;
  if (len === "long") return 260;
  return 180;
}

function resolvePlaceMinChars() {
  return PLACE_CHANNEL.totalChars?.min || 180;
}

/**
 * place · instagram — 반복 제거 후 채널 발행 구조·분량 보강 (블로그 editorWriter와 동일 축)
 * @param {object} pack
 * @param {"place"|"instagram"} channel
 * @param {object} input
 * @param {object} [ctx]
 */
export function applyChannelEditorWriterDeliveryPass(
  pack,
  channel = "place",
  input = {},
  ctx = {}
) {
  if (!pack || !isBriclogMissionEnforced()) return pack;
  if (channel !== "place" && channel !== "instagram") return pack;

  const stackCtx = { input, ...ctx };
  const inboundChars = getChannelFullText(pack, channel).replace(/\s/g, "").length;
  const minChars = channel === "place" ? resolvePlaceMinChars() : resolveInstaMinChars(input);

  let next = applyEditorDuplicateSweep(pack, stackCtx, channel);
  // The duplicate detector compares sentences of 18+ non-space characters.
  // Preserve shorter fragments (dates, prices, opening times) as written.
  const field = channel === "place" ? "detailBody" : pack.lineBreakBody ? "lineBreakBody" : "body";
  const missing = String(pack[field] || "").split(/\n+/).map(s => s.trim())
    .filter(s => s && s.replace(/\s/g, "").length < 18 &&
      !getChannelFullText(next, channel).includes(s));
  if (missing.length) {
    next = { ...next, [field]: [...new Set(missing), next[field]].filter(Boolean).join("\n\n") };
  }
  if (channel === "place" && !next.shortNotice && pack.shortNotice) {
    next = { ...next, shortNotice: pack.shortNotice, shortBody: pack.shortNotice };
  }

  if (hasUsableResearchFacts(input) && inboundChars < minChars && !pack._meta?.channelNorthStarPack) {
    next = weaveResearchFactsIntoChannelPack(next, channel, input);
  }

  if (channel === "place") {
    if (!String(next.shortNotice || "").trim() && String(next.detailBody || "").trim()) {
      const lead = String(next.detailBody || "")
        .split(/\n+/)
        .map((l) => l.replace(/^·\s*/, "").trim())
        .find((l) => l.length >= 12);
      if (lead) {
        const detailBody = next.detailBody.split(/\n+/)
          .filter(line => line.replace(/^·\s*/, "").trim() !== lead).join("\n\n");
        if (detailBody && lead.length <= 120) {
          next = { ...next, shortNotice: lead, shortBody: lead, detailBody };
        }
      }
    }
    next = { ...next, body: [next.shortNotice, next.detailBody].filter(Boolean).join("\n\n") };
  } else {
    next = strengthenInstagramCaption(next, stackCtx);
  }

  const afterChars = getChannelFullText(next, channel).replace(/\s/g, "").length;
  const dupOk = next._meta?.editorDuplicateOk !== false;

  return {
    ...next,
    _meta: {
      ...(next._meta || {}),
      channelEditorWriterPass: true,
      channelEditorWriterChannel: channel,
      channelEditorWriterChars: afterChars,
      channelEditorWriterMin: minChars,
      channelEditorWriterLengthMet: afterChars >= minChars,
      channelEditorWriterDupOk: dupOk,
    },
  };
}
