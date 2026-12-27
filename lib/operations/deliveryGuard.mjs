import { auditText, rulesFromText } from "./audit.mjs";
import { groundedEvidence } from "../content/groundedSafety.js";

// Only inspect copy a customer can see. Research, scores and private prompt
// metadata must never be treated as statements made by the generated draft.
export function visibleCopy(pack) {
  if (!pack) return "";
  if (typeof pack === "string") return pack;
  const sections = Array.isArray(pack.sections) ? pack.sections : [];
  const strings = [
    pack.representativeTitle, pack.title, pack.intro, pack.hook,
    pack.shortNotice, pack.shortBody, pack.detailBody, pack.short, pack.detail,
    pack.lineBreakBody, pack.body, pack.caption, pack.content, pack.text,
    ...sections.flatMap((s) => typeof s === "string" ? [s] : [s?.heading, s?.title, s?.body, s?.content, s?.text]),
    pack.conclusion, pack.cta, ...(Array.isArray(pack.hashtags) ? pack.hashtags : [pack.hashtags]),
  ];
  return [...new Set(strings.filter((s) => typeof s === "string" && s.trim()))].join("\n");
}

function inputFacts(input) {
  return [
    input.brandName, input.topic, input.mainKeyword, input.storeFeatures,
    input.includePhrases, input.brandDescription, input.topicDisplayRaw,
    // The final evidence gate already treats direct facts and accepted owner statements as required.
    // Use that same source set here so a later conflicting price cannot hide behind a correct mention.
    ...groundedEvidence(input).required,
    visibleCopy(input._sourceBlogPack || input.blogContent || input.sourceBlog),
  ].filter((s) => typeof s === "string" && s.trim()).join("\n");
}

export function deliveryConflict(pack, input = {}, { original = "", strict = false } = {}) {
  if (!pack) return null;
  const source = [inputFacts(input), original].filter(Boolean).join("\n");
  const rules = rulesFromText(source);
  const pieces = new Set();
  const queue = [pack];
  const seen = new Set();
  for (const part of queue) {
    if (!part || seen.has(part)) continue;
    seen.add(part);
    const segment = visibleCopy(part);
    if (segment) pieces.add(segment);
    if (typeof part !== "object") continue;
    for (const key of ["blogContent", "placeContent", "instagramContent", "blog", "place", "instagram", "insta"]) {
      if (part[key]) queue.push(part[key]);
    }
  }
  const copy = [...pieces].join("\n");
  const issues = auditText(copy, rules);
  const conflict = auditText(source).find((issue) => issue.severity === "block") ||
    issues.find((issue) => issue.severity === "block") || (strict && issues[0]);
  if (!conflict) return null;
  return {
    ok: false, withheld: true, publishReady: false, mode: "operation_conflict",
    userMessage: `초안을 보류했습니다. ${conflict.reason} ${conflict.suggestion}`,
    meta: { failReasons: ["operation_conflict"], field: conflict.field },
  };
}
