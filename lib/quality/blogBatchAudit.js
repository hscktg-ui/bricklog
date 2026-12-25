/**
 * Observe the actual text without changing pack metadata or granting delivery.
 * A local draft can be graded against the same rubric as a finished article.
 * Only a completed delivery can contribute to the final publication count.
 */
import {
  assessUneditedPublishGrade,
  resolveUneditedPublishMinChars,
  UNEDITED_PUBLISH_MIN_SCORE,
} from "@/lib/product/uneditedPublishGradeGate";
import { countBlogBodyCharsWithSpaces } from "@/lib/prompts/engine/textUtils";
import { resolveDeliveryTrustBadge } from "@/lib/product/deliveryTrustDisplay";
import { resolvePublishReadiness } from "@/lib/product/publishUiDisplay";
import { isMissionFallbackPack } from "@/lib/product/briclogWriterEngine";
import { assessFirstDeliveryQuality } from "@/lib/product/firstDeliveryQuality";

export const BLOG_AUDIT_VERSION = 2;

export function auditBlogText(pack, input = {}, { finalDelivery = false } = {}) {
  const meta = pack?._meta || {};
  // A benchmark cached before the last edit cannot certify the new text.
  const fresh = { ...pack, _meta: { ...meta, visitReviewBenchmark: undefined } };
  const grade = assessUneditedPublishGrade(fresh, input);
  const first = assessFirstDeliveryQuality(fresh, input);
  const preview = Boolean(pack?.isPreview || pack?.localGuidePreview ||
    meta.isPreview || meta.localGuidePreview || meta.deliveryPreview || meta.localDeliveryPreview);
  const draft = preview || isMissionFallbackPack(fresh, input) || meta.deliveryGrade === "draft";
  const minChars = resolveUneditedPublishMinChars(input);
  const reasons = new Set(grade.reasons || []);
  if (countBlogBodyCharsWithSpaces(fresh) < minChars) reasons.add("length_under_publish_min");
  if (preview) reasons.add("preview_only");
  if (draft) reasons.add("draft_only");
  if (meta.outputWithheld || meta.placeholderWithheld || meta.softPass || meta.passOutput === false) {
    reasons.add("delivery_restricted");
  }
  const firstReady = first.scores?.skipped ? null : first.displayReady;
  const raw = typeof meta.publishReady === "boolean" ? meta.publishReady : null;
  const evaluated = finalDelivery && !draft && !meta.localBatchFinish &&
    meta.contentQualityDelivered === true && raw !== null && firstReady !== null;
  const meetsGrade = grade.ok && grade.publishOk && grade.score >= UNEDITED_PUBLISH_MIN_SCORE &&
    reasons.size === 0;
  return {
    auditVersion: BLOG_AUDIT_VERSION,
    publishSource: evaluated ? "final_delivery" : "draft",
    publishReady: evaluated ? Boolean(raw && meetsGrade && firstReady &&
      resolvePublishReadiness(fresh).status === "ready" &&
      resolveDeliveryTrustBadge(fresh, { channel: "blog" }).tier === "publish") : null,
    rawPublishReady: raw,
    firstReady,
    firstReasons: [...new Set(first.reasons || [])],
    minPublishChars: minChars,
    uneditedReady: Boolean(meetsGrade),
    uneditedReasons: [...reasons],
  };
}

export function summarizeBlogAudit(rows) {
  // Legacy reports converted undefined to false. Do not reuse those decisions.
  const audited = rows.filter(r => r.auditVersion === BLOG_AUDIT_VERSION && !r.error);
  const measured = audited.filter(r => r.publishSource === "final_delivery" &&
    typeof r.publishReady === "boolean");
  const count = (key, value) => audited.filter(r => r[key] === value).length;
  const reasons = (key) => {
    const counts = new Map();
    for (const row of audited) {
      for (const reason of new Set(row[key] || [])) {
        counts.set(reason, (counts.get(reason) || 0) + 1);
      }
    }
    return Object.fromEntries(counts);
  };
  return {
    auditVersion: BLOG_AUDIT_VERSION,
    publishReadyCount: measured.filter(r => r.publishReady).length,
    publishEvaluatedCount: measured.length,
    publishUnmeasuredCount: rows.length - measured.length,
    rawMissingCount: count("rawPublishReady", null),
    rawFalseCount: count("rawPublishReady", false),
    firstDeliveryEvaluatedCount: count("firstReady", true) + count("firstReady", false),
    firstDeliveryReadyCount: count("firstReady", true),
    firstDeliveryWarningCount: count("firstReady", false),
    firstDeliveryReasons: reasons("firstReasons"),
    uneditedEvaluatedCount: count("uneditedReady", true) + count("uneditedReady", false),
    uneditedReadyCount: count("uneditedReady", true),
    uneditedReasons: reasons("uneditedReasons"),
  };
}
