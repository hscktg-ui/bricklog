import assert from "node:assert/strict";
import { auditBlogText, BLOG_AUDIT_VERSION } from "../lib/quality/blogBatchAudit.js";
import { localGuidePreview } from "../lib/generation/localGuidePreview.js";
import { canDeriveChannelFromVerifiedBlog } from "../lib/product/deriveChannelFromVerifiedBlog.js";
import { buildSummary } from "./cross-channel-quality-batch.mjs";
import { buildAdminCommandCenter } from "../lib/admin/buildAdminCommandCenter.js";
import {
  buildQualityOpsSnapshot,
  getQualityOpsSnapshot,
  getQualityOpsSnapshotAsync,
  OPERATOR_ROLLOUT_CHECKLIST,
} from "../lib/admin/qualityOpsSnapshot.js";

const delivered = { auditVersion: BLOG_AUDIT_VERSION, publishSource: "final_delivery" };
// A passing scenario can still need editorial review. Never derive this flag from ok.
const syntheticBatch = buildSummary([
  { ...delivered, channel: "blog", ok: true, publishReady: false },
  { ...delivered, channel: "blog", ok: true, publishReady: false },
  { channel: "place", ok: true, displayReady: true },
  { channel: "instagram", ok: true, displayReady: true },
], new Date().toISOString());
assert.equal(syntheticBatch.passRate, 100);
const blog = syntheticBatch.byChannel.blog;
assert.equal(blog.publishReadyCount, 0);
assert.equal(blog.publishEvaluatedCount, 2);
const reviewed = buildQualityOpsSnapshot(syntheticBatch);
assert.equal(reviewed.crossChannel.blogReviewCount, 2);
assert.match(reviewed.crossChannel.blogPublishNote, /발행 가능 0\/2건 · 검토 필요 2건/);
assert.ok(reviewed.alerts.some((a) => a.id === "blog_publish_review" && a.severity === "warn"));
const view = buildAdminCommandCenter({ qualityOps: reviewed });
assert.equal(view.pulse, "watch");
assert.match(view.subline, /로컬 시나리오 통과율 100%/);
assert.match(view.headline, /검토 필요 2건/);

const partial = buildSummary([
  { ...delivered, channel: "blog", ok: true, publishReady: true },
  { channel: "blog", ok: false, error: "skipped" },
], new Date().toISOString());
assert.match(buildQualityOpsSnapshot(partial).crossChannel.blogPublishNote, /1\/1건 · 검토 필요 0건 · 미측정 1건/);
delete blog.publishReadyCount;
delete blog.publishEvaluatedCount;
const old = buildQualityOpsSnapshot(syntheticBatch);
assert.equal(old.crossChannel.blogReviewCount, null);
assert.match(old.crossChannel.blogPublishNote, /미측정/);
assert.ok(!old.alerts.some((a) => a.id === "blog_publish_review"));

// An old boolean is not evidence that final delivery ever ran.
const input = {
  industry: "꽃집", topic: "첫 방문 준비", brandName: "예시꽃집",
  region: "파주", v2PreWriteVerified: true, blogLengthTier: "medium",
};
const rawDraft = { title: "확인용", sections: [{ heading: "주문", body: "수령일을 정하세요." }] };
const noFlag = auditBlogText(rawDraft, input, { finalDelivery: true });
assert.equal(noFlag.publishReady, null);
assert.equal(noFlag.rawPublishReady, null);
assert.equal(noFlag.uneditedReady, false);
assert.ok(noFlag.uneditedReasons.includes("length_under_publish_min"));
const preview = localGuidePreview(input, { allowPlanning: true }).blogContent;
assert.equal(preview._meta.publishReady, false);
assert.equal(preview._meta.passOutput, false);
assert.equal(canDeriveChannelFromVerifiedBlog(preview, { ...input, batchLocalFinish: true }), false);
const guide = auditBlogText(preview, input, { finalDelivery: true });
assert.equal(guide.rawPublishReady, false);
assert.equal(guide.publishReady, null);
assert.ok(guide.uneditedReasons.includes("preview_only"));
assert.equal(localGuidePreview({ ...input, topic: "직접 다녀온 후기" }, { allowPlanning: true }), null);
assert.equal(localGuidePreview({ ...input, topic: "장미 20송이 가격" }, { allowPlanning: true }), null);
assert.equal(localGuidePreview({ ...input, v2PreWriteVerified: false }, { allowPlanning: true }), null);
assert.equal(localGuidePreview({ ...input, industry: "병원" }, { allowPlanning: true }), null);
const staleScore = { ...rawDraft, _meta: { contentQualityDelivered: true, publishReady: true,
    visitReviewBenchmark: { publishOk: true, score: 100 }, outputWithheld: true } };
const blocked = auditBlogText(staleScore, input, { finalDelivery: true });
assert.equal(blocked.publishReady, false);
assert.equal(blocked.uneditedReady, false);
assert.equal(staleScore._meta.visitReviewBenchmark.score, 100);
assert.ok(blocked.uneditedReasons.includes("delivery_restricted"));
const offline = buildSummary([
  { channel: "blog", ok: true, ...noFlag },
  { channel: "blog", ok: true, ...guide },
  { channel: "blog", ok: true, publishReady: false },
  { channel: "blog", ok: true, publishReady: true },
  { channel: "blog", ok: false, error: "interrupted" },
  { channel: "place", ok: true, displayReady: true },
], new Date().toISOString());
assert.equal(offline.byChannel.blog.publishUnmeasuredCount, 5);
assert.equal(offline.byChannel.blog.uneditedEvaluatedCount, 2);
assert.equal(offline.byChannel.blog.uneditedReadyCount, 0);
assert.equal(offline.byChannel.blog.rawMissingCount, 1);
assert.equal(offline.byChannel.blog.rawFalseCount, 1);
assert.equal(offline.byChannel.place.publishReadyCount, undefined);
const localOps = buildQualityOpsSnapshot(offline).crossChannel;
assert.match(localOps.blogPublishNote, /미측정 5건/);
assert.ok(localOps.blogAuditNotes.some(note => /무편집 발행 기준 충족 0\/2건/.test(note)));
assert.equal(localOps.blogReviewCount, null);
const legacy = buildQualityOpsSnapshot({ byChannel: { blog: {
  publishReadyCount: 0, publishEvaluatedCount: 78, total: 78 } } });
assert.equal(legacy.crossChannel.blogReviewCount, null);

const snap = getQualityOpsSnapshot();

assert.ok(snap.generatedAt, "generatedAt");
assert.ok(Array.isArray(snap.rollout) && snap.rollout.length >= 5, "rollout checklist");
assert.equal(snap.rollout.length, OPERATOR_ROLLOUT_CHECKLIST.length, "rollout SSOT");
assert.ok(snap.targets.blog === 90, "blog target 90");
assert.ok(Array.isArray(snap.deliveryTrust.tiers) && snap.deliveryTrust.tiers.length === 3);
assert.ok(Array.isArray(snap.commands) && snap.commands.length >= 3);
assert.ok(snap.dataSources && typeof snap.dataSources.prodNote === "string");
assert.ok(String(snap.dataSources.prodNote).includes("Supabase"));
assert.equal(
  snap.rollout.some((item) => String(item.watch).includes("89.7")),
  false,
  "checklist must not freeze an old blog pass rate"
);

if (snap.crossChannel?.freshness?.stale) {
  assert.ok(
    snap.alerts.some((a) => a.id === "cross_batch_stale" && a.severity === "warn"),
    "stale batch must warn"
  );
}
if (snap.channelSla?.skipped) {
  assert.ok(
    snap.alerts.some((a) => a.id === "channel_sla_skipped"),
    "skipped SLA must alert"
  );
}

if (snap.crossChannel) {
  assert.ok(snap.crossChannel.byChannel?.blog, "blog channel when batch exists");
  assert.ok(typeof snap.crossChannel.passRate === "number", "passRate number");
}

if (snap.readiness) {
  assert.ok(Array.isArray(snap.readiness.functional), "functional rubric");
  assert.ok(Array.isArray(snap.readiness.gaps), "gaps");
}

const asyncSnap = await getQualityOpsSnapshotAsync();
assert.ok(asyncSnap.generatedAt, "async generatedAt");
assert.ok(
  asyncSnap.dataSources.crossChannelSource === null ||
    ["supabase", "local_artifact"].includes(asyncSnap.dataSources.crossChannelSource),
  "crossChannelSource tagged"
);

console.log("test:admin-quality-ops OK", {
  crossChannel: snap.crossChannel?.passRate ?? null,
  blog: snap.crossChannel?.byChannel?.blog?.passRate ?? null,
  readiness: snap.readiness?.total ?? null,
  alerts: snap.alerts?.length ?? 0,
  asyncSource: asyncSnap.dataSources.crossChannelSource,
  asyncAge: asyncSnap.crossChannel?.freshness?.ageHours ?? null,
});
