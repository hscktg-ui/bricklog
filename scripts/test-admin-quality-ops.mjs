import assert from "node:assert/strict";
import { buildSummary } from "./cross-channel-quality-batch.mjs";
import { buildAdminCommandCenter } from "../lib/admin/buildAdminCommandCenter.js";
import {
  buildQualityOpsSnapshot,
  getQualityOpsSnapshot,
  getQualityOpsSnapshotAsync,
  OPERATOR_ROLLOUT_CHECKLIST,
} from "../lib/admin/qualityOpsSnapshot.js";

// A passing scenario can still need editorial review. Never derive this flag from ok.
const syntheticBatch = buildSummary([
  { channel: "blog", ok: true, publishReady: false },
  { channel: "blog", ok: true, publishReady: false },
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
  { channel: "blog", ok: true, publishReady: true },
  { channel: "blog", ok: false, error: "skipped" },
], new Date().toISOString());
assert.match(buildQualityOpsSnapshot(partial).crossChannel.blogPublishNote, /1\/1건 · 검토 필요 0건 · 미측정 1건/);
delete blog.publishReadyCount;
delete blog.publishEvaluatedCount;
const old = buildQualityOpsSnapshot(syntheticBatch);
assert.equal(old.crossChannel.blogReviewCount, null);
assert.match(old.crossChannel.blogPublishNote, /미측정/);
assert.ok(!old.alerts.some((a) => a.id === "blog_publish_review"));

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
