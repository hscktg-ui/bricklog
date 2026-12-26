/**
 * Channel Visit North Star — 플레이스·인스타 GPT 품질 vs 로컬 엔진 스팸 SSOT
 */
import { channelAdvice, channelTags } from "@/lib/content/channelGuideCopy";
import { getChannelFullText } from "@/lib/content/channelPack";
import { sentenceExperienceOpinionAxes } from "@/lib/product/briclogExperienceOpinionEngine";
import { assessPlaceStructureSignals } from "@/lib/quality/structureScoreKpi";
import { enrichChannelInput, resolveChannelBrandName } from "@/lib/content/channelBrandResolve";
import {
  assessEngineSpamDraft,
  ENGINE_SPAM_HARD_RES,
} from "@/lib/product/columnVisitNorthStar";

export const CHANNEL_VISIT_NORTH_STAR_VERSION = "channel-visit-north-star-v1";

/** 채널 전용 스팸 — 1회라도 송출 금지 */
export const CHANNEL_SPAM_HARD_RES = [
  ...ENGINE_SPAM_HARD_RES,
  { id: "compare_suwol", re: /비교·예약\s*판단이\s*수월/g, max: 0 },
  { id: "criteria_compare", re: /기준으로\s*보면\s*비교/g, max: 0 },
  { id: "search_only", re: /검색만\s*하다\s*보면/g, max: 0 },
  { id: "local_store", re: /로컬\s*매장\s*운영/g, max: 0 },
  { id: "bullet_leak", re: /^>\s*·/gm, max: 0 },
  { id: "notice_template", re: /관련해\s*이번\s*달\s*확인할\s*포인트/g, max: 0 },
  { id: "choice_suwol", re: /선택이\s*수월/g, max: 0 },
  { id: "compare_visit", re: /직접\s*비교해\s*보세요/g, max: 1 },
];

function topicHead(input = {}) {
  const raw = String(
    input.topic || input.mainKeyword || input.placeHeadline || "소식"
  ).trim();
  return raw.split(/[,，]/)[0]?.trim() || raw;
}

function cleanFactLine(line = "") {
  return String(line || "")
    .replace(/^·\s*/, "")
    .replace(/\s*—\s*[^.\n]+기준으로\s*보면[^.\n]*/g, "")
    .replace(/\s*—\s*비교·예약\s*판단이\s*수월해요\.?/g, "")
    .trim();
}

export function buildPlaceNorthStarPromptBlock() {
  return `【플레이스 목표 품질 — 스마트플레이스 공지】
짧은 매장 공지 4~6문단. 불릿(·)·SEO·후기 톤 금지.

형식:
- title: 이모지 1개 + 브랜드 + 주제 (44자 이내)
- shortNotice: 오픈·소식 한 줄 (120자)
- detailBody: 3~4개 짧은 문단. 연락·예약 수단과 시설은 제공된 사실에 있을 때만 표기

절대 금지: "근처목마", "· 팩트 나열", "비교·예약 판단이 수월", "기준으로 보면", "로컬 매장 운영"`;
}

export function buildInstagramNorthStarPromptBlock() {
  return `【인스타 목표 품질 — 감성 캡션】
hook 1줄 + 짧은 줄바꿈 본문 6~10줄 + 해시태그 4~6개.

시설·경험·문의 경로를 추측하지 말고 입력과 관련된 해시태그만 사용.
리듬: 한 줄에 한 생각. "~없이," "~함께." 같은 짧은 호흡.
절대 금지: 동일 문장 반복, "— 기준으로 보면 비교·예약", "검색만 하다 보면", 블로그 톤`;
}

export function assessChannelEngineSpam(text = "") {
  const full = String(text || "");
  const violations = [];

  const base = assessEngineSpamDraft(full);
  if (!base.ok) violations.push(...base.violations);

  for (const rule of CHANNEL_SPAM_HARD_RES) {
    if (ENGINE_SPAM_HARD_RES.some((e) => e.id === rule.id)) continue;
    const count = (full.match(rule.re) || []).length;
    if (count > rule.max) {
      violations.push({ id: rule.id, count, max: rule.max });
    }
  }

  const bulletLines = (full.match(/^\s*·\s+/gm) || []).length;
  if (bulletLines >= 2) {
    violations.push({ id: "place_bullet_spam", count: bulletLines, max: 1 });
  }

  return {
    ok: violations.length === 0,
    violations,
    version: CHANNEL_VISIT_NORTH_STAR_VERSION,
  };
}

function scorePlaceShape(pack = {}) {
  const detail = String(pack.detailBody || "");
  const paras = detail.split(/\n\n+/).filter((p) => p.trim().length >= 8);
  const hasFooter = /📍|문의/.test(detail);
  const noBullets = !/^\s*·\s+/m.test(detail);
  const hasExperience = sentenceExperienceOpinionAxes(detail).length >= 1;
  let score = 40;
  if (paras.length >= 2 && paras.length <= 6) score += 20;
  if (hasFooter) score += 15;
  if (noBullets) score += 15;
  if (String(pack.shortNotice || "").length >= 12) score += 10;
  if (hasExperience) score += 10;
  return {
    ok: score >= 65,
    score,
    paras: paras.length,
    hasFooter,
    noBullets,
    hasExperience,
  };
}

function scoreInstagramShape(pack = {}) {
  const body = String(pack.lineBreakBody || pack.body || "");
  const lines = body.split(/\n+/).filter((l) => l.trim().length >= 4);
  const tags = Array.isArray(pack.hashtags) ? pack.hashtags : [];
  let score = 35;
  if (lines.length >= 4 && lines.length <= 14) score += 25;
  if (String(pack.hook || "").length >= 8) score += 15;
  if (tags.length >= 3 && tags.length <= 10) score += 15;
  const dupHook =
    pack.hook &&
    body.includes(String(pack.hook).trim()) &&
    body.split(String(pack.hook).trim()).length > 2;
  if (dupHook) score -= 20;
  return { ok: score >= 60, score, lines: lines.length, tagCount: tags.length };
}

export function assessChannelVisitNorthStar(pack, channel = "place", input = {}) {
  const full = getChannelFullText(pack, channel);
  const spam = assessChannelEngineSpam(full);
  const chars = full.replace(/\s/g, "").length;
  const shape =
    channel === "instagram"
      ? scoreInstagramShape(pack)
      : scorePlaceShape(pack);

  const issues = [];
  if (!spam.ok) issues.push({ type: "channel_engine_spam", violations: spam.violations });
  if (!shape.ok) issues.push({ type: "channel_shape_weak", shape });
  if (chars < (channel === "instagram" ? 80 : 100)) issues.push({ type: "too_short" });

  const brand = String(input.brandName || "").trim();
  if (brand && !full.includes(brand)) {
    issues.push({ type: "brand_missing" });
  }

  if (channel === "place") {
    const structure = assessPlaceStructureSignals(full, input);
    if (!structure.experienceSentence) {
      issues.push({ type: "experience_observation_missing", structure });
    }
  }

  const publishOk = spam.ok && shape.ok && chars >= (channel === "instagram" ? 80 : 100);

  return {
    ok: publishOk,
    publishOk,
    shouldWithhold: !spam.ok || chars < 60,
    spam,
    shape,
    issues,
    channel,
    version: CHANNEL_VISIT_NORTH_STAR_VERSION,
  };
}

// Never turn template copy from a fallback blog into a claim about the store.
function channelFacts(input, factLines) {
  const supplied = [input.placeOffer, input.placePeriod, input.placeKeyFacts, input.placeDetailHint];
  const prefix = [input.brandName, input.topic, "관련해"].filter(Boolean).join(" ") + " ";
  const lines = [...supplied, ...(Array.isArray(factLines) ? factLines : [])]
    .filter(v => typeof v === "string").flatMap(v => v.split(/\n+/))
    .map(cleanFactLine).map(line => line.startsWith(prefix) ? line.slice(prefix.length) : line).filter(Boolean)
    .filter(line => !/직접.{0,12}(?:봤|갔|가봤|들렀)|다녀왔|했더니|더라고요|현장 분위기가 사진과|기준으로 보면|검색만 하다|로컬 매장 운영|이어서|기준이 달라|수월해요/.test(line))
    .filter(line => ![input.topic, input.brandName, input.mainKeyword].includes(line));
  return [...new Set(lines)];
}

/** Input-specific notice. Keep the lead separate from the detail text. */
export function buildNorthStarPlacePack(input = {}, factLines = []) {
  input = enrichChannelInput(input);
  const brand = resolveChannelBrandName(input);
  const topic = topicHead(input).replace(/체크리스트/g, "확인 사항");
  const title = (topic.includes(brand) ? topic : [brand, topic].join(" | ")).trim().slice(0, 44);
  const facts = channelFacts(input, factLines);
  const [notice, , ...advice] = channelAdvice(input);
  const shortNotice = facts.find(line => line.length >= 12 && line.length <= 120) || notice;
  const paragraphs = [];
  for (const line of [...facts, ...advice]) {
    if (line === shortNotice || paragraphs.includes(line)) continue;
    if ([...paragraphs, line].join("\n\n").length > 520) continue;
    paragraphs.push(line);
    if (paragraphs.length >= 4) break;
  }
  const detailBody = paragraphs.join("\n\n");
  return {
    title, shortNotice, detailBody, shortBody: shortNotice,
    body: [shortNotice, detailBody].join("\n\n"),
    tags: channelTags(input),
    _meta: { channelNorthStarPack: true, channel: "place", researchFactCount: facts.length },
  };
}

export function buildNorthStarInstagramPack(input = {}, instaToneKey = "emotional", factLines = []) {
  input = enrichChannelInput(input);
  const brand = resolveChannelBrandName(input);
  const topic = topicHead(input).replace(/체크리스트/g, "확인 사항");
  const facts = channelFacts(input, factLines);
  const [, question, ...advice] = channelAdvice(input);
  const subject = topic.includes(brand) ? topic : [brand, topic].join(" · ");
  const hook = instaToneKey === "informative" ? subject : question;
  const lines = [instaToneKey === "informative" ? question : subject, ...facts.slice(0, 4)];
  for (const tip of advice) {
    if (lines.length >= 5 && lines.join("").replace(/\s/g, "").length >= 200) break;
    if (!lines.includes(tip)) lines.push(tip);
  }
  const ending = lines.pop();
  const body = lines.join("\n\n");
  return {
    hook, body, ending, lineBreakBody: [hook, body, ending].filter(Boolean).join("\n\n"),
    hashtags: channelTags(input),
    _meta: { channelNorthStarPack: true, channel: "instagram", researchFactCount: facts.length },
  };
}
