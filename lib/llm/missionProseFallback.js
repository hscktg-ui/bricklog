/**
 * Mission UI fallback — 사실에 근거한 안내와 예시 초안을 구분합니다.
 */
import { localGuidePreview, missionPlanningPreview } from "@/lib/generation/localGuidePreview";
import { getBlogFullText } from "@/utils/qualityCheck";
import { countBlogBodyCharsWithSpaces } from "@/lib/prompts/engine/textUtils";
import { resolveBlogLengthTier } from "@/lib/constants";
import { resolveCustomerDeliveryBlogTargetChars } from "@/lib/content/missionProseGate";
import {
  deriveTopicWritingContext,
  isInformationalTopicInput,
  isVisitReviewTopicInput,
  topicRaw,
  topicWritingFacet,
} from "@/lib/content/topicFacetEngine";
import { buildSignatureWhyHeading } from "@/lib/product/signatureWritingEngine";
import { buildHumanStoryProblemOpening } from "@/lib/product/humanStoryEngine";
import { scoreChecklistVoice } from "@/lib/product/checklistVoiceEngine";
import {
  buildMissionConclusionLine,
  buildMissionExperienceCatalog,
  deepenDensityFirstPack,
  finalizeMissionProsePack,
  filterMissionExperienceParagraphs,
  leadMissionGiParagraphs,
  missionProseClean,
  polishMissionProsePack,
} from "@/lib/product/missionProseEngine";
import { getIndustryFlavorForInput } from "@/lib/product/industryContextEngine";
import { shouldSuppressLengthTopoff } from "@/lib/product/coreContentEngine";
import { isFurnitureIndustry, isExhibitionTopic, resolveBriclogIndustryKey } from "@/lib/product/industryContextEngine";
import { isBriclogMissionEnforced } from "@/lib/product/missionFlags";
import { buildStoryTargetSceneLines } from "@/lib/product/storyTargetEngine";
import {
  buildTopicArcSectionHeadings,
  mapSectionArcRoles,
  applyHumanColumnPolish,
} from "@/lib/content/humanColumnPolishEngine";
import {
  buildResearchFactLines,
  planningFactLines,
  buildResearchGroundedHumanPack,
  hasUsableResearchFacts,
  weaveResearchFactsIntoPack,
} from "@/lib/content/researchGroundedHumanPack";
import { finishBlogFallbackHumanProse } from "@/lib/content/humanProseFallbackFinish";
import { wordOverlapRatio } from "@/lib/content/duplicateKillerEngine";
import {
  buildEditorialQualityPack,
  shouldUseEditorialQualityPath,
} from "@/lib/product/editorialQualityStandard";
import { applyNarrativeArcShape } from "@/lib/product/narrativeArcShapeEngine";
import { resolvePersonaEngineProfile } from "@/lib/persona/personaEngineProfile";
import { buildSectionPlan } from "@/lib/content/sectionPlannerEngine";
import { shouldForceMissionProseOnlyPath, shouldResearchHeavyMissionRescue } from "@/lib/product/missionProseRouteFlags";
import { isGpt55WriterDominant, isOpenAIConfigured } from "@/lib/llm/llmProvider";
import {
  isFlowerRecommendationTopic,
  scrubFlowerRecommendationPack,
} from "@/lib/product/flowerRecommendationProseEngine";
import { buildFlowerRecommendationEditorialPack } from "@/lib/product/flowerNarrativeProse";
import {
  isFurnitureChairProductTopic,
  scrubFurnitureChairPack,
  extractFurnitureProductLabel,
} from "@/lib/product/furnitureProductProseEngine";
import { stripIndustryContaminationFromPack } from "@/lib/product/industryContaminationEngine";
import { RESEARCH_FIRST_WITHHOLD_MESSAGE } from "@/lib/config/researchFirstFlags";

import { BRICLOG_BASELINE_V2 } from "@/lib/product/briclogUltimateV20";

const TIER_MIN_SECTIONS = BRICLOG_BASELINE_V2.missionSectionGoal;

const clean = missionProseClean;

function paragraphKey(text) {
  return String(text || "")
    .replace(/\s/g, "")
    .slice(0, 56);
}

export function isCoverageSlotDumpPack(pack) {
  if (!pack?.sections?.length) return false;
  const full = getBlogFullText(pack);
  const checklist = scoreChecklistVoice(full, pack);
  if (!checklist.ok) return true;
  if ((full.match(/당일 안내(?:로)? 짚어/g) || []).length >= 3) return true;
  if ((full.match(/에\s*직접\s*가서\s+.+?\s+관련\s+안내를\s+들었어요/g) || []).length >= 2) return true;
  if ((full.match(/응대을|이용를|쇼룸를/g) || []).length >= 1) return true;
  if (/입력·공개 맥락|방문·예약 전에 일정을|조건 조건|이용을 직접 확인/.test(full)) {
    return true;
  }
  if (/(?:확인하세요|권합니다|정리해 두세요|안내받으세요)/.test(full)) return true;
  const confirmRatio = checklist.confirmRatio || 0;
  if (confirmRatio >= 0.12) return true;
  if (checklist.templateHits >= 2) return true;
  return false;
}

function researchExperienceLines(input = {}, limit = 6) {
  return planningFactLines(input, limit);
}

function genericParagraphCatalog(p, input) {
  const researchLines = shouldForceMissionProseOnlyPath(input)
    ? []
    : researchExperienceLines(input, 5);
  return buildMissionExperienceCatalog(p, input, researchLines);
}

function buildFlowerSectionSets(p, input) {
  const facts = planningFactLines(input);
  return [
    [`${p.brand}에서 꽃을 고르기 전에 언제 어디에서 건넬지 먼저 떠올려 보세요.`, "약속 장소까지 얼마나 걸어야 할지, 꽃을 받은 뒤에는 어디에 두게 될지도 중요합니다."],
    ["같은 분홍색이라도 주변에 어떤 색이 놓이는지에 따라 인상이 달라져요.", "사진을 참고할 때는 포장을 가리고 꽃 자체의 색과 모양도 한 번 보세요."],
    ["선물할 때 들고 가기 편한 크기와 집에 두기 좋은 크기는 다를 수 있어요.", "꽃병 입구의 폭과 깊이를 함께 생각하면 여러 다발을 두고 고민할 때 도움이 됩니다."],
    ["꼭 원하는 꽃이 있다면 방문할 날에 해당 품종을 볼 수 있는지 직접 문의해 보세요.", "같은 품종이 없을 때는 비슷한 색을 고를지, 다른 날에 다시 알아볼지 미리 정해 두면 편합니다."],
    ["가격을 비교할 때는 포장을 포함한 전체 크기와 꽃이 차지하는 부분을 나눠 보세요.", "다른 선물도 함께 들고 갈 예정이라면 두 손에 짐이 얼마나 될지도 생각해 보세요."],
    ["꽃을 건넨 뒤 바로 물에 꽂기 어려운 경우가 있죠.", "이동 시간이 길다면 꽃 종류와 포장 상태에 맞는 관리 방법을 물어보세요."],
  ].map((row, i) => [...row, facts[i]].filter(Boolean).map(clean));
}

function experienceLineForPlanSlot(slot, p, input, role) {
  const subject = topicRaw(input) || p.topicFacet || "이용";
  const id = String(slot?.id || "").replace(/_x\d+$/i, "");
  const bySlot = {
    product: `${p.regionBit}${p.brand} 진열대에서 ${subject} 구성을 하나씩 비교해 봤어요.`,
    menu: `메뉴판에서 시그니처와 시즌 메뉴를 나눠 보며 고를 항목을 좁혀 갔어요.`,
    space: `좌석·테이블 간격과 실내 분위기를 체류 시간까지 염두에 두고 봤어요.`,
    price: `가격대별 옵션을 메모해 두고 집에서 다시 비교했어요.`,
    reserve: `예약·주문 가능 시간을 상담 초반에 확인해 두니 일정 맞추기가 수월했어요.`,
    pack: `포장·리본·카드 문구 샘플을 같이 보며 톤을 맞췄어요.`,
    delivery: `당일 픽업과 배송 시간대를 따로 안내받고 메모했어요.`,
    visit: `${p.regionBit}방문 전 주차·영업 시간을 확인하고 평일 오전에 갔어요.`,
    location: `${p.regionBit}동선·주차 위치를 미리 확인해 두니 찾아가기 수월했어요.`,
    care: `${subject} 관련 관리·보관 포인트를 매장에서 들은 대로 메모했어요.`,
    flow: `매장 안내·동선을 따라가며 ${subject} 체험 순서를 짚어 봤어요.`,
    treatment: `시술·관리 과정을 짧게 설명해 주셔서 기대치를 맞춰 볼 수 있었어요.`,
  };
  const roleFallback = {
    gi: `${subject} 알아보던 중 ${p.regionBit}${p.brand}가 눈에 들어왔어요.`,
    seung: `${p.regionBit}${p.brand}에 들어가 ${subject}를 직접 봤어요.`,
    jeon: `두 가지 안을 놓고 보니 ${subject} 고를 때 기준이 조금씩 달랐어요.`,
    gyeol: `당일 들은 조건은 메모해 두고 집에서 본인 기준으로 다시 정리했어요.`,
  };
  return bySlot[id] || roleFallback[role] || roleFallback.seung;
}

function buildVisitIndustrySectionSets(p, input, sectionCount) {
  const plan = buildSectionPlan({}, input);
  const roles = mapSectionArcRoles(sectionCount);
  const research = researchExperienceLines(input, sectionCount + 2);
  const scenes = buildStoryTargetSceneLines(input, sectionCount);
  const sets = [];

  for (let i = 0; i < sectionCount; i += 1) {
    const role = roles[i] || "seung";
    const slot = plan.sections[i % Math.max(1, plan.sections.length)] || {};
    const paras = [];
    if (i === 0 && role === "gi") {
      paras.push(buildHumanStoryProblemOpening(input));
    }
    paras.push(experienceLineForPlanSlot(slot, p, input, role));
    if (scenes[i]) paras.push(scenes[i]);
    if (research[i]) paras.push(research[i]);
    if (role === "jeon" && paras.length < 3) {
      paras.push(
        `${topicRaw(input) || p.topicFacet}를 비교해 보니 가격·구성·조건 기준이 조금씩 보였어요.`
      );
    }
    if (role === "gyeol" && paras.length < 3) {
      paras.push(`정리하면 본인 용도에 맞춰 고르면 될 것 같아요.`);
    }
    sets.push(paras.filter(Boolean).map(clean));
  }
  return sets;
}

function buildFurnitureSectionSets(p, input) {
  const facts = planningFactLines(input);
  return [
    [`${p.brand} 방문 전 어떤 제품을 비교할지 먼저 정해 보세요.`, "제품이 놓일 자리와 집 안의 이동 경로를 각각 재어 두면 상담에 도움이 됩니다."],
    ["사진에서 마음에 드는 부분과 실제로 필요한 기능을 나누어 보세요.", "마감이나 색상이 궁금하다면 같은 소재의 견본을 볼 수 있는지 물어보세요."],
    ["제품 크기를 비교할 때는 가장 넓은 부분과 가장 높은 부분을 기준으로 삼으세요.", "문이나 서랍을 열어야 하는 공간도 남겨 두세요."],
    ["기본 가격과 선택 사양을 구분하고 배송이나 설치에 드는 비용을 별도로 살펴보세요.", "같은 조건의 총액을 놓고 비교하면 예산을 정하기가 쉽습니다."],
    ["포장 크기와 분리 가능한 부분을 미리 알아보세요.", "현관 앞에서 방향을 틀 수 있는지, 건물에 작업 시간 제한이 있는지도 중요합니다."],
    ["주문을 결정하기 전에 모델명과 색상, 인도 시점이 맞는지 살펴보세요.", "교환과 사후 지원 조건은 주문할 제품의 설명을 기준으로 확인하세요."],
  ].map((row, i) => [...row, facts[i]].filter(Boolean).map(clean));
}

function poolByArcRole(catalog, role, input = {}) {
  const tests = {
    gi: /(?:왜|찾|고민|솔직|처음|알아보|검색|헷갈|걱정|당김|각질)/,
    seung: /(?:직접|방문|매장|다녀|확인|체험|누워|들었|상담|진단|시술)/,
    jeon: /(?:비교|기준|조건|막히|달랐|차이|견적|톤|채도)/,
    gyeol: /(?:본인|메모|다시|집에서|정리|결정|재방|맞을)/,
  };
  const re = tests[role] || tests.seung;
  const cleanCatalog = filterMissionExperienceParagraphs(catalog, input);
  const hit = cleanCatalog.filter((para) => re.test(para));
  return hit.length ? hit : cleanCatalog;
}

function buildCatalogSectionSets(p, input, sectionCount) {
  const catalog = filterMissionExperienceParagraphs(
    buildMissionExperienceCatalog(p, input, [])
  );
  const usedGlobal = new Set();
  const perSection = Math.max(2, Math.min(3, Math.ceil(catalog.length / sectionCount)));
  const sets = [];
  for (let i = 0; i < sectionCount; i += 1) {
    sets.push(pickUniqueParagraphs(catalog, usedGlobal, i, perSection));
  }
  return sets;
}

function buildInformationalSectionSets(p, input, sectionCount) {
  if (isFlowerRecommendationTopic(input) || isFurnitureChairProductTopic(input)) {
    return buildCatalogSectionSets(p, input, sectionCount);
  }
  const subject = topicRaw(input) || p.topicFacet || "안내";
  const catalog = filterMissionExperienceParagraphs(
    buildMissionExperienceCatalog(p, input, []),
    input
  );
  const usedGlobal = new Set();
  const roles = mapSectionArcRoles(sectionCount);
  const { key, flavor } = getIndustryFlavorForInput(input);
  const m0 = flavor.moodWords?.[0] || "분위기";
  const m1 = flavor.moodWords?.[1] || "응대";
  const industryRolePads = {
    education: {
      gi: [
        ...leadMissionGiParagraphs(input),
        `방학 특강을 알아보면 과목·시간·반 편성부터 막히는 날이 있습니다.`,
      ],
      seung: [
        `${p.brand} 상담실에서 ${subject} 대상 학년·특강 기간을 확인했습니다.`,
        `수업 시간표·커리큘럼 설명을 들으며 메모해 두었습니다.`,
      ],
      jeon: [
        `${subject} 비교 시 반 편성·수업 시간·등록 절차를 나눠 보면 기준이 분명해집니다.`,
        `방학 일정과 기존 학원 시간이 겹치는지 상담에서 짚어 봤습니다.`,
      ],
      gyeol: [
        `${p.regionBit}${p.brand} ${subject} — 대상 학년·특강 일정·등록 안내를 함께 보면 비교가 수월합니다.`,
        `궁금한 점은 상담으로 확인하시면 됩니다.`,
      ],
    },
    craft: {
      gi: [
        ...leadMissionGiParagraphs(input),
        `원데이 클래스를 찾다 보면 소요 시간·난이도부터 막히는 날이 있습니다.`,
      ],
      seung: [
        `${p.brand} 체험실에서 ${subject} 소요 시간·난이도·인원 제한을 확인했습니다.`,
        `완성품 사진과 작업 과정 설명을 함께 들었습니다.`,
      ],
      jeon: [
        `${subject} 비교 시 준비물·취소 규정·주차를 나눠 보면 기준이 분명해집니다.`,
        `예약금·취소 규칙은 예약 전에 확인하는 편이 좋습니다.`,
      ],
      gyeol: [
        `${p.regionBit}${p.brand} ${subject} — 소요 시간·예약·준비물을 함께 보면 선택이 수월합니다.`,
        `궁금한 점은 매장 문의로 확인하시면 됩니다.`,
      ],
    },
    flower: {
      gi: [...leadMissionGiParagraphs(input), `꽃을 고를 때 색감·포장·픽업 시간부터 확인하는 편이 좋습니다.`],
      seung: [
        `${p.brand}에서 ${subject} 관련 진열·포장 안내를 정리해 봤습니다.`,
        `색감·보관은 매장에서 직접 보면서 비교했습니다.`,
      ],
      jeon: [
        `선물 목적별로 ${subject} 구성이 달라질 수 있습니다.`,
        `비슷한 구성을 비교할 때는 포장·픽업 시간을 나란히 보면 수월합니다.`,
      ],
      gyeol: [
        `${p.regionBit}${p.brand} ${subject} — 종류·포장·픽업 시간을 함께 보면 선택이 수월합니다.`,
        `궁금한 점은 매장 문의로 확인하시면 됩니다.`,
      ],
    },
    default: {
      gi: [
        ...leadMissionGiParagraphs(input),
        `검색만 하다 보면 기준이 많아서 어디서부터 볼지 막히는 날이 있습니다.`,
      ],
      seung: [
        `${p.brand}에서 안내하는 ${subject} 관련 조건을 정리해 봤습니다.`,
        `${p.regionBit}${p.brand} ${flavor.spaceWord}에서 ${m0}·${m1} 안내를 들었습니다.`,
      ],
      jeon: [
        `${subject} 비교 시 ${m0}·${m1}·이용 목적을 함께 보면 기준이 분명해집니다.`,
        `두 가지 안을 놓고 보면 ${subject} 선택 기준이 조금씩 달라질 수 있습니다.`,
      ],
      gyeol: [
        `${p.regionBit}${p.brand} ${subject} — ${flavor.visitReason}에 맞는 ${flavor.productWord} 안내를 함께 보면 비교가 수월합니다.`,
        `궁금한 점은 매장 문의로 확인하시면 됩니다.`,
      ],
    },
  };
  const defaultByRole = industryRolePads[key] || industryRolePads.default;
  const sets = [];
  for (let i = 0; i < sectionCount; i += 1) {
    const role = roles[i] || "seung";
    const pool = [...poolByArcRole(catalog, role, input), ...defaultByRole[role]];
    sets.push(pickUniqueParagraphs(pool, usedGlobal, i, Math.max(4, 5)));
  }
  return sets;
}

function buildGenericSectionSets(p, input, sectionCount) {
  if (isInformationalTopicInput(input)) {
    return buildInformationalSectionSets(p, input, sectionCount);
  }
  const catalog = genericParagraphCatalog(p, input);
  const usedGlobal = new Set();
  const roles = mapSectionArcRoles(sectionCount);
  const { flavor } = getIndustryFlavorForInput(input);
  const defaultByRole = {
    gi: [
      ...leadMissionGiParagraphs(input),
      `요즘 ${p.topicFacet} 알아보던 중 ${p.regionBit}${p.brand}에 직접 가볼 일이 생겼어요.`,
    ],
    seung: [
      `${p.regionBit}${p.brand}에 들어가 ${p.topicFacet}를 직접 봤어요.`,
      `현장에서 ${flavor?.productWord || "안내"}·조건을 하나씩 확인했어요.`,
    ],
    jeon: [
      `${p.topicFacet}를 고를 때 가격·구성·이용 방식을 함께 비교했어요.`,
      `두 가지 안을 놓고 보니 기준이 조금씩 달라 보였어요.`,
    ],
    gyeol: [
      `마지막으로 당일 들은 조건은 메모해 두고 집에서 다시 검토했어요.`,
      `일정·예산은 그 메모를 보며 맞춰 보면 될 것 같아요.`,
    ],
  };
  const sets = [];
  for (let i = 0; i < sectionCount; i += 1) {
    const role = roles[i] || "seung";
    const pool = [...poolByArcRole(catalog, role, input), ...defaultByRole[role]];
    let paras = pickUniqueParagraphs(pool, usedGlobal, i, Math.max(5, 7));
    if (i === 0 && role === "gi") {
      const lead = buildHumanStoryProblemOpening(input);
      paras = [lead, ...paras.filter((para) => para !== lead && !/염색은 하고 싶은데/.test(para))];
    }
    sets.push(paras);
  }
  return sets;
}

/** 글자수 보강 — missionProseEngine SSOT */
export function deepenMissionProseToMin(pack, minChars, input = {}) {
  if (!pack?.sections?.length) return pack;
  const mode = String(pack?._meta?.generationMode || "");
  const llmPack =
    pack?._meta?.llmGenerated === true ||
    mode.startsWith("llm_") ||
    pack?._meta?.briclogWriterEngine;
  if (isGpt55WriterDominant() && llmPack) return pack;

  if (shouldSuppressLengthTopoff(pack, input)) {
    const researchLines = hasUsableResearchFacts(input)
      ? buildResearchFactLines(input, 12)
      : [];
    const before = countBlogBodyCharsWithSpaces(pack);
    let best = pack;
    let bestChars = before;
    for (let round = 0; round < 72 && bestChars < minChars; round += 1) {
      const next = dedupeMissionPackGlobally(
        deepenDensityFirstPack(best, minChars, input, {
          polishAfter: false,
          seedOffset: round,
          researchLines,
        })
      );
      const chars = countBlogBodyCharsWithSpaces(next);
      if (chars > bestChars && (next.sections?.length || 0) >= 3) {
        best = next;
        bestChars = chars;
      }
    }
    return bestChars >= before ? best : pack;
  }

  return dedupeMissionPackGlobally(
    finalizeMissionProsePack(dedupeMissionPackGlobally(pack), input, {
      min: minChars,
      target: minChars,
    })
  );
}

function buildMissionSectionHeadings(input = {}, count = 6) {
  if (isFlowerRecommendationTopic(input) || isFurnitureChairProductTopic(input)) {
    return buildTopicArcSectionHeadings(input, count).slice(0, Math.max(1, count));
  }
  if (isVisitReviewTopicInput(input)) {
    const arc = buildTopicArcSectionHeadings(input, count);
    return arc.length >= count ? arc : arc;
  }
  const arc = buildTopicArcSectionHeadings(input, count);
  if (arc.length >= count) return arc;
  const why = buildSignatureWhyHeading(input);
  return [why, ...arc].slice(0, Math.max(1, count));
}

function pickUniqueParagraphs(catalog, usedGlobal, startIdx, count) {
  const picked = [];
  let idx = startIdx;
  let guard = 0;
  while (picked.length < count && guard < catalog.length * 2) {
    const para = catalog[idx % catalog.length];
    const key = paragraphKey(para);
    if (!usedGlobal.has(key)) {
      usedGlobal.add(key);
      picked.push(para);
    }
    idx += 1;
    guard += 1;
  }
  return picked;
}

function buildSectionBodies(input, sectionCount) {
  const p = deriveTopicWritingContext(input);
  if (shouldForceMissionProseOnlyPath(input)) {
    return buildInformationalSectionSets(p, input, sectionCount).map((paras) =>
      paras.join("\n\n")
    );
  }
  if (isVisitReviewTopicInput(input)) {
    return buildVisitIndustrySectionSets(p, input, sectionCount).map((paras) =>
      paras.join("\n\n")
    );
  }
  const industryKey = resolveBriclogIndustryKey(input);
  const visitIndustry = [
    "cafe",
    "restaurant",
    "salon",
    "beauty",
    "pet_cafe",
    "hospital",
    "education",
    "craft",
    "pension",
    "construction",
    "marketing",
  ].includes(industryKey);
  const sectionSets = isFurnitureIndustry(input)
    ? buildFurnitureSectionSets(p, input)
    : industryKey === "flower"
      ? buildFlowerSectionSets(p, input)
      : visitIndustry
        ? buildVisitIndustrySectionSets(p, input, sectionCount)
        : buildGenericSectionSets(p, input, sectionCount);

  const sections = [];
  for (let i = 0; i < sectionCount; i += 1) {
    const paras = sectionSets[i] || sectionSets[sectionSets.length - 1] || [];
    sections.push(paras.join("\n\n"));
  }
  return sections;
}

export function stripTitleEchoParagraphs(pack) {
  const title = String(pack?.representativeTitle || pack?.title || "").trim();
  const titleKey = paragraphKey(title);
  if (!titleKey || titleKey.length < 12) return pack;
  const sections = (pack.sections || []).map((sec) => {
    const kept = String(sec.body || "")
      .split(/\n\n+/)
      .map((p) => p.trim())
      .filter((p) => {
        const key = paragraphKey(p);
        return key !== titleKey && !p.includes(title);
      });
    return { ...sec, body: kept.join("\n\n").trim() };
  });
  return { ...pack, sections };
}

export function dedupeMissionPackGlobally(pack) {
  const seen = new Set();
  const seenNorms = [];
  const isNearDup = (text) => {
    for (const prev of seenNorms) {
      if (wordOverlapRatio(prev, text) >= 0.72) return true;
    }
    return false;
  };
  const tryKeep = (t, force = false) => {
    const trimmed = String(t || "").trim();
    if (trimmed.replace(/\s/g, "").length < 12) return null;
    const key = paragraphKey(trimmed);
    if (!force && (seen.has(key) || isNearDup(trimmed))) return null;
    if (!seen.has(key)) seen.add(key);
    seenNorms.push(trimmed);
    return trimmed;
  };

  const sections = (pack.sections || []).map((sec) => {
    const raw = String(sec.body || "")
      .split(/\n\n+/)
      .map((p) => p.trim())
      .filter((p) => p.replace(/\s/g, "").length >= 12);
    const kept = [];
    for (const para of raw) {
      const keptPara = tryKeep(para);
      if (keptPara) kept.push(keptPara);
    }
    if (!kept.length && raw.length) {
      const fallback = tryKeep(raw[0], true);
      if (fallback) kept.push(fallback);
    }
    return { ...sec, body: kept.join("\n\n").trim() };
  });

  const minKeep = pack?._meta?.researchGroundedHumanPack
    ? Math.min(4, (pack.sections || []).length)
    : Math.min(3, (pack.sections || []).length);
  let safeSections = sections.filter((s) => s.body.replace(/\s/g, "").length >= 40);
  if (safeSections.length < minKeep) {
    safeSections = sections.filter((s) => s.body.replace(/\s/g, "").length >= 20);
  }
  if (!safeSections.length) {
    safeSections = (pack.sections || []).filter(
      (s) => String(s.body || "").replace(/\s/g, "").length >= 20
    );
  }

  let conclusion = String(pack.conclusion || "").trim();
  if (conclusion.replace(/\s/g, "").length >= 12) {
    const concKey = paragraphKey(conclusion);
    if (seen.has(concKey) || isNearDup(conclusion)) {
      conclusion = "";
    } else {
      seen.add(concKey);
      seenNorms.push(conclusion);
    }
  }

  return { ...pack, sections: safeSections, conclusion };
}

function buildHashtags(input = {}) {
  const p = deriveTopicWritingContext(input);
  const raw = [
    p.region,
    p.brand,
    topicWritingFacet(input).replace(/\s+/g, ""),
    input.mainKeyword?.split(/[,，]/)[0]?.trim()?.replace(/\s+/g, ""),
  ].filter(Boolean);
  return [...new Set(raw)].slice(0, 6).map((t) => `#${t}`);
}

function buildResearchFirstWithheldPack(input = {}, reason = "research_first_blocked") {
  return {
    sections: [],
    title: "",
    representativeTitle: "",
    _meta: {
      researchFirstWithheld: true,
      researchFirstBlocked: true,
      draftFallback: true,
      generationMode: "research_first_withheld",
      withholdReason: reason,
      userMessage: RESEARCH_FIRST_WITHHOLD_MESSAGE,
      gpt55FallbackBlocked: true,
    },
  };
}

export function buildMissionProseFallbackPack(input = {}) {
  const researchHeavyRescue = shouldResearchHeavyMissionRescue(input);
  const forcedMissionOnly = shouldForceMissionProseOnlyPath(input);
  const hasResearch = hasUsableResearchFacts(input);

  if (
    hasResearch &&
    !forcedMissionOnly &&
    !input.batchLocalFinish &&
    isOpenAIConfigured() &&
    process.env.BRICLOG_COLUMNIST_SOVEREIGN !== "false"
  ) {
    return buildResearchFirstWithheldPack(input, "columnist_sovereign_required");
  }

  if (!hasResearch && !forcedMissionOnly && !input.batchLocalFinish) {
    return buildResearchFirstWithheldPack(input);
  }

  // A location, opening time or product sheet cannot establish a visit.
  // Do not synthesize a first-person review in this fallback.
  const request = String(input.topic || input.mainKeyword || "");
  if (/후기|내돈내산|다녀왔|실제\s*경험/.test(request)) {
    return buildResearchFirstWithheldPack(input, "visit_evidence_required");
  }
  const planning = missionPlanningPreview(input, hasResearch ? planningFactLines(input) : []);
  if (planning) return planning.blogContent;
  if (!hasResearch) {
    return localGuidePreview(input, { allowPlanning: true })?.blogContent ||
      buildResearchFirstWithheldPack(input);
  }
  if (isFlowerRecommendationTopic(input)) {
    return buildFlowerRecommendationEditorialPack(input);
  }

  const shouldUseResearchGroundedPack =
    hasResearch &&
    !isFurnitureChairProductTopic(input) &&
    !isFlowerRecommendationTopic(input) &&
    !(isFurnitureIndustry(input) && isExhibitionTopic(input));

  if (hasResearch && !forcedMissionOnly && !input.batchLocalFinish) {
    if (
      isVisitReviewTopicInput(input) &&
      isOpenAIConfigured() &&
      process.env.BRICLOG_VISIT_REVIEW_SOVEREIGN !== "false"
    ) {
      return buildResearchFirstWithheldPack(input, "visit_review_sovereign_required");
    }
    const researchPack = buildResearchGroundedHumanPack(input);
    if (researchPack?.sections?.length >= 1) {
      return finishBlogFallbackHumanProse(
        stripIndustryContaminationFromPack(researchPack, input),
        input
      );
    }
  }

  const researchGroundedFailed = shouldUseResearchGroundedPack && hasResearch;
  const missionProseFallback =
    forcedMissionOnly ||
    researchHeavyRescue ||
    researchGroundedFailed ||
    !shouldUseResearchGroundedPack ||
    input.batchLocalFinish === true;

  if (
    isGpt55WriterDominant() &&
    !researchHeavyRescue &&
    !forcedMissionOnly &&
    !missionProseFallback
  ) {
    return buildResearchFirstWithheldPack(input, "gpt55_research_required");
  }

  if (!missionProseFallback && !hasResearch && !forcedMissionOnly) {
    return buildResearchFirstWithheldPack(input);
  }

  const p = deriveTopicWritingContext(input);
  const forcedMission =
    forcedMissionOnly || researchHeavyRescue || researchGroundedFailed || missionProseFallback;
  const tierKey = input.blogLengthTier || "medium";
  const tier = resolveBlogLengthTier(tierKey);
  let sectionCount = TIER_MIN_SECTIONS[tierKey] || TIER_MIN_SECTIONS.medium;
  if (missionProseFallback) {
    if (
      isOpenAIConfigured() &&
      hasResearch &&
      process.env.BRICLOG_COLUMNIST_SOVEREIGN !== "false"
    ) {
      return buildResearchFirstWithheldPack(input, "columnist_sovereign_required");
    }
    if (
      isVisitReviewTopicInput(input) &&
      isOpenAIConfigured() &&
      process.env.BRICLOG_VISIT_REVIEW_SOVEREIGN !== "false"
    ) {
      return buildResearchFirstWithheldPack(input, "visit_review_sovereign_required");
    }
    const catalogSize = filterMissionExperienceParagraphs(
      buildMissionExperienceCatalog(p, input, [])
    ).length;
    const tierFloor =
      tierKey === "long" ? 6 : tierKey === "medium" ? 5 : 4;
    const catalogCap = Math.max(tierFloor, Math.ceil(Math.max(catalogSize, 1) / 2));
    sectionCount = Math.max(tierFloor, Math.min(sectionCount, catalogCap));
  }
  const headings = buildMissionSectionHeadings(input, sectionCount);
  const bodies = buildSectionBodies(input, sectionCount);

  const displayTopic = String(topicWritingFacet(input) || p.topicFacet || "이용").trim();
  const titleTopic =
    isFurnitureChairProductTopic(input)
      ? extractFurnitureProductLabel(input) || topicRaw(input) || displayTopic
      : topicWritingFacet(input) || displayTopic;
  const title = `${p.regionBit}${p.brand} ${titleTopic}`.trim();

  let pack = {
    title,
    representativeTitle: title,
    sections: headings.map((heading, i) => ({
      heading: clean(heading),
      body: bodies[i] || bodies[bodies.length - 1] || "",
    })),
    conclusion: buildMissionConclusionLine(p, input, displayTopic),
    hashtags: isInformationalTopicInput(input) ? [] : buildHashtags(input),
    _meta: {
      missionProseFallback: true,
      isBriefOnly: false,
      draftFallback: true,
      forcedMissionProseRoute: forcedMission || undefined,
    },
  };

  pack = dedupeMissionPackGlobally(pack);
  pack = stripTitleEchoParagraphs(pack);
  pack = polishMissionProsePack(pack, input);
  if (!forcedMission) {
    pack = applyNarrativeArcShape(pack, input, { force: true });
    const profile = resolvePersonaEngineProfile(input);
    if (profile.archetype === "field_review" && isVisitReviewTopicInput(input)) {
      pack = applyHumanColumnPolish(pack, input, { lightAnchors: true, force: true });
    }
  }
  pack = finalizeMissionProsePack(pack, input, tier);
  pack = polishMissionProsePack(pack, input);
  pack = dedupeMissionPackGlobally(pack);
  pack = stripTitleEchoParagraphs(pack);
  if (isFlowerRecommendationTopic(input)) {
    pack = scrubFlowerRecommendationPack(pack, input);
  }
  if (isFurnitureChairProductTopic(input)) {
    pack = scrubFurnitureChairPack(pack, input);
  }

  if (isFurnitureChairProductTopic(input)) {
    pack = scrubFurnitureChairPack(pack, input);
  }

  const deliveryTarget = resolveCustomerDeliveryBlogTargetChars(tierKey, tier);
  const lengthTarget = forcedMission ? deliveryTarget : tier.min;
  if (!forcedMission) {
    pack = applyNarrativeArcShape(pack, input, { force: true });
  }
  pack = dedupeMissionPackGlobally(pack);
  if (isFlowerRecommendationTopic(input)) {
    pack = scrubFlowerRecommendationPack(pack, input);
  }
  if (isFurnitureChairProductTopic(input)) {
    pack = scrubFurnitureChairPack(pack, input);
  }

  if (countBlogBodyCharsWithSpaces(pack) < lengthTarget) {
    let refill = 0;
    while (countBlogBodyCharsWithSpaces(pack) < lengthTarget && refill < 12) {
      pack = deepenMissionProseToMin(pack, lengthTarget, input);
      refill += 1;
    }
  }

  if (hasUsableResearchFacts(input)) {
    pack = weaveResearchFactsIntoPack(pack, input);
    pack = stripIndustryContaminationFromPack(pack, input);
    if (!pack._meta?.researchGroundedHumanPack) {
      pack = finishBlogFallbackHumanProse(pack, input);
    }
  } else {
    pack = stripIndustryContaminationFromPack(pack, input);
  }

  const chars = countBlogBodyCharsWithSpaces(pack);
  return {
    ...pack,
    _meta: {
      ...pack._meta,
      missionProseFallback: true,
      forcedMissionProseRoute: forcedMission || pack._meta?.forcedMissionProseRoute || undefined,
      missionProseChars: chars,
      customerDeliveryTarget: deliveryTarget,
      lengthTierMet: chars >= lengthTarget,
      lengthTierTarget: lengthTarget,
    },
  };
}

export function replaceCoverageDumpWithMissionProse(pack, input = {}) {
  if (!isBriclogMissionEnforced()) return pack;
  if (!isCoverageSlotDumpPack(pack)) return pack;
  if (hasUsableResearchFacts(input)) {
    return buildResearchGroundedHumanPack(input);
  }
  return buildMissionProseFallbackPack(input);
}

export function dedupeMissionProsePack(pack) {
  return dedupeMissionPackGlobally(pack);
}
