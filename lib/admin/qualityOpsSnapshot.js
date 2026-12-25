import fs from "fs";
import path from "path";
import {
  DELIVERY_TRUST_PUBLISH,
  DELIVERY_TRUST_POLISH,
  DELIVERY_TRUST_REFERENCE,
} from "@/lib/product/deliveryTrustDisplay";
import { hintForFailReason } from "@/lib/admin/operatorErrorHints";
import { loadLatestCrossChannelBatchSummary } from "@/lib/ops/batchSummaryStore";

const CHANNEL_TARGETS = {
  blog: 90,
  place: 95,
  instagram: 88,
  overall: 92,
};

/** 오늘 배포·모니터링 체크리스트 (관리자용) */
export const OPERATOR_ROLLOUT_CHECKLIST = [
  {id:"live_delivery",label:"고객 안내·QR",module:"고객 링크",watch:"공개 화면의 수정 시각과 지점별 QR 파일을 확인하세요."},
  {id:"live_counts",label:"조회와 문의 분리",module:"주간 분석",watch:"미리보기는 테스트 기록에만 들어가며 통합 조회는 별도 표시됩니다."},
  {id:"live_inbox",label:"답변을 기다리는 문의",module:"내 고객 링크",watch:"답변은 같은 브라우저에서 30일 동안 확인할 수 있습니다."},
  {
    id: "cta_ssot",
    label: "「조사 후 글 받기」 CTA SSOT",
    module: "lib/product/blogCtaCopy.js",
    watch: "작업실·랜딩 CTA 문구 일치, 실패 시 단일 행동 유도",
  },
  {
    id: "delivery_trust",
    label: "송출 신뢰 배지 (발행 가능 / 다듬기 / 참고용)",
    module: "DeliveryTrustBadge · deliveryTrustDisplay.js",
    watch: "rescue·preview 경로에서 참고용 과다 노출 여부",
  },
  {
    id: "blog_gen_hint",
    label: "생성 실패·대기 UX (BlogGenHintPanel)",
    module: "components/workspace/BlogGenHintPanel.jsx",
    watch: "「조사 중」+ 실패 메시지 중복 노출 없음",
  },
  {
    id: "briclog_next",
    label: "브릭로그 다음 · 월간 운영 리듬",
    module: "BriclogNextHomeStrip · BriclogNextPanel",
    watch: "홈 히어로·채널 이어 만들기 전환",
  },
  {
    id: "tablet_layout",
    label: "태블릿(768–1023) 작업실 분할",
    module: "channelWorkspaceLayout.js",
    watch: "md 구간 폼·원고 좌우 배치",
  },
  {
    id: "research_snippet",
    label: "생성 중 조사 스니펫",
    module: "GeneratingResultPlaceholder",
    watch: "대기 체감·조사 팩트 수 노출",
  },
  {
    id: "insta_caption",
    label: "인스타 캡션 휴먼 톤",
    module: "instaCaptionHumanize.js",
    watch: "「이어서」 반복 없음 · 피드 줄바꿈 리듬",
  },
  {
    id: "belief_boost",
    label: "블로그 belief·배치 부스트",
    module: "prodBeliefBoost · batchBeliefBoost",
    watch: "이야기 배치 목표 90%. 요약이 72시간을 넘으면 오늘 품질로 읽지 말 것.",
  },
];

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function hoursSince(iso) {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return null;
  return Math.round((ms / 3_600_000) * 10) / 10;
}

function freshness(iso, warnHours = 48) {
  const ageH = hoursSince(iso);
  if (ageH == null) return { at: null, ageHours: null, stale: true, label: "없음" };
  const stale = ageH > warnHours;
  return {
    at: iso,
    ageHours: ageH,
    stale,
    label: (ageH>=48?Math.floor(ageH/24)+"일 전":ageH+"시간 전")+(stale?" (갱신 필요)":""),
  };
}

function pct(part, whole) {
  if (!whole || whole <= 0) return null;
  return Math.round((part / whole) * 1000) / 10;
}

function channelStatus(passRate, target) {
  if (passRate == null) return "unknown";
  if (passRate >= target) return "ok";
  if (passRate >= target - 2) return "warn";
  return "fail";
}

function summarizeCrossBatch(raw) {
  if (!raw) return null;

  const byChannel = {};
  const src = raw.byChannel || {};
  for (const [ch, data] of Object.entries(src)) {
    const target = CHANNEL_TARGETS[ch] ?? 90;
    const passRate = data.passRate ?? pct(data.pass, data.total);
    byChannel[ch] = {
      ...data,
      passRate,
      target,
      gapToTarget: passRate != null ? Math.round((passRate - target) * 10) / 10 : null,
      status: channelStatus(passRate, target),
      neededForTarget:
        passRate != null && data.total
          ? Math.max(0, Math.ceil((target / 100) * data.total) - (data.pass ?? 0))
          : null,
    };
  }

  const failReasons = Object.entries(raw.failReasons || {})
    .map(([reason, count]) => ({
      reason,
      count,
      hint: hintForFailReason(reason)?.summary || null,
    }))
    .sort((a, b) => b.count - a.count);

  const failedSamples = (raw.failedSamples || []).slice(0, 12).map((s) => ({
    ...s,
    failHint: (s.failReasons || [])
      .map((r) => hintForFailReason(r)?.summary)
      .filter(Boolean)[0] || null,
  }));

  const beliefs = (raw.failedSamples || [])
    .map((s) => s.belief)
    .filter((n) => typeof n === "number");
  const beliefAvg =
    beliefs.length > 0
      ? Math.round(beliefs.reduce((a, b) => a + b, 0) / beliefs.length)
      : null;

  const finishedAt = raw.finishedAt ?? raw.generatedAt ?? raw.startedAt;
  const blog = byChannel.blog || {};
  const { publishReadyCount: ready, publishEvaluatedCount: measured, total } = blog;
  const valid = blog.auditVersion === 2 && [ready, measured, total].every(Number.isInteger) &&
    ready >= 0 && ready <= measured && measured > 0 && measured <= total;
  const blogReviewCount = valid ? measured - ready : null;
  const blogPublishNote = valid
    ? `블로그 발행 가능 ${ready}/${measured}건 · 검토 필요 ${blogReviewCount}건` +
      (measured < total ? ` · 미측정 ${total - measured}건` : "")
    : Number.isInteger(total) && total > 0
      ? `블로그 최종 발행 판정 미측정 ${total}건`
      : "블로그 최종 발행 판정 미측정";
  const blogAuditNotes = [];
  let blogFirstWarning = null;
  const validCounts = (pass, evaluated) => blog.auditVersion === 2 &&
    [total, pass, evaluated].every(Number.isInteger) && evaluated > 0 &&
    pass >= 0 && pass <= evaluated && evaluated <= total;
  const { firstDeliveryReadyCount: firstPass, firstDeliveryEvaluatedCount: firstTotal,
    uneditedReadyCount: gradePass, uneditedEvaluatedCount: gradeTotal } = blog;
  if (validCounts(firstPass, firstTotal)) {
    const note = `첫 화면 품질 통과 ${firstPass}/${firstTotal}건 · 경고 ${firstTotal - firstPass}건`;
    blogAuditNotes.push(note);
    if (firstTotal > firstPass) blogFirstWarning = `블로그 예시 원고 · ${note}`;
  }
  if (validCounts(gradePass, gradeTotal)) {
    blogAuditNotes.push(`검사 원고의 무편집 발행 기준 충족 ${gradePass}/${gradeTotal}건`);
    const labels = {
      draft_only: "참고용 초안", preview_only: "미리보기", length_under_publish_min: "분량 부족",
      benchmark_score_below_a: "평가 점수 미달", template_contamination: "상투적 표현",
      region_brand_mash: "지역·상호 표기 오류", engine_spam: "자동 생성 상투어",
      placeholder_contamination: "임시 문구", duplicate_headings: "소제목 중복",
    };
    const reasons = Object.entries(labels).flatMap(([key, label]) => {
      const count = blog.uneditedReasons?.[key];
      return Number.isInteger(count) && count > 0 && count <= gradeTotal ? [`${label} ${count}건`] : [];
    });
    if (reasons.length) blogAuditNotes.push(`보류 사유(중복 포함) · ${reasons.join(" · ")}`);
  }
  if (Number.isInteger(total) && total > 0 && blog.uneditedReasons?.draft_only === total) {
    blogAuditNotes.push("이 검사는 예시 초안만 사용합니다. 고객용 AI 최종 원고는 별도 검사가 필요합니다.");
  }

  return {
    startedAt: raw.startedAt ?? null,
    finishedAt,
    freshness: freshness(finishedAt, 72),
    total: raw.total ?? null,
    pass: raw.pass ?? null,
    fail: raw.fail ?? null,
    passRate: raw.passRate ?? pct(raw.pass, raw.total),
    target: CHANNEL_TARGETS.overall,
    status: channelStatus(raw.passRate ?? pct(raw.pass, raw.total), CHANNEL_TARGETS.overall),
    byChannel,
    blogReviewCount,
    blogPublishNote,
    blogAuditNotes,
    blogFirstWarning,
    failReasons,
    failedSamples,
    failedBeliefAvg: beliefAvg,
    blogGapNote:
      byChannel.blog?.status === "warn" || byChannel.blog?.status === "fail"
        ? `블로그 ${byChannel.blog.pass}/${byChannel.blog.total} (${byChannel.blog.passRate}%) — 목표 ${CHANNEL_TARGETS.blog}%까지 ${byChannel.blog.neededForTarget ?? "?"}건 추가 통과 필요`
        : null,
  };
}

function summarizeReadiness(raw) {
  if (!raw) return null;
  return {
    at: raw.at ?? null,
    freshness: freshness(raw.at, 168),
    total: raw.total ?? null,
    band: raw.band ?? null,
    functionalTotal: raw.functionalTotal ?? null,
    userTotal: raw.userTotal ?? null,
    functional: raw.functional || [],
    user: raw.user || [],
    gaps: (raw.gaps || []).map((g) => ({
      ...g,
      priority: (g.pct ?? 100) < 60 ? "soon" : (g.pct ?? 100) < 85 ? "watch" : "ok",
    })),
  };
}

function summarizeChannelSla(raw) {
  if (!raw) return null;
  const summary = raw.summary || {};
  const runs = raw.runs || [];
  const blogRuns = runs.filter((r) => r.channel === "blog");
  const blogMs = blogRuns
    .map((r) => r.elapsedMs ?? r.durationMs ?? r.ms)
    .filter((n) => typeof n === "number");
  const blogAvgSec =
    blogMs.length > 0
      ? Math.round(blogMs.reduce((a, b) => a + b, 0) / blogMs.length / 1000)
      : null;

  return {
    at: raw.at ?? null,
    freshness: freshness(raw.at, 168),
    skipped: summary.skipped === true || runs.length === 0,
    skipReason: summary.reason || (runs.length === 0 ? "no_runs" : null),
    slaMs: raw.slaMs ?? 300_000,
    summary: {
      total: summary.total ?? runs.length,
      passed: summary.passed ?? null,
      failed: summary.failed ?? 0,
      skipped: summary.skipped === true,
      reason: summary.reason || null,
    },
    blogAvgSec,
    withinSla: summary.withinSla || [],
    overSlaOrError: summary.overSlaOrError || [],
  };
}

function summarizeBlogProbe(raw) {
  if (!raw) return null;
  const results = raw.results || raw.samples || [];
  const failed = results.filter((r) => r.ok === false || r.pass === false);
  return {
    at: raw.at ?? raw.generatedAt ?? null,
    freshness: freshness(raw.at ?? raw.generatedAt, 168),
    total: results.length || raw.total || null,
    failed: failed.length,
    passRate:
      results.length > 0
        ? pct(results.length - failed.length, results.length)
        : raw.passRate ?? null,
    topFails: failed.slice(0, 5).map((r) => ({
      id: r.id ?? r.label,
      reasons: r.failReasons || r.reasons || [],
      belief: r.belief ?? null,
    })),
  };
}

export function buildQualityOpsSnapshot(crossBatch, { crossSource = "local_artifact" } = {}) {
  const root = process.cwd();
  const readiness = readJsonSafe(
    path.join(root, "config/product-readiness-score.json")
  );
  const channelSla = readJsonSafe(path.join(root, "config/channel-sla-report.json"));
  const blogProbe = readJsonSafe(
    path.join(root, "config/blog-category-probe-report.json")
  );

  const cross = summarizeCrossBatch(crossBatch);
  const readinessSummary = summarizeReadiness(readiness);
  const sla = summarizeChannelSla(channelSla);
  const probe = summarizeBlogProbe(blogProbe);

  const deliveryTrustTiers = [
    DELIVERY_TRUST_PUBLISH,
    DELIVERY_TRUST_POLISH,
    DELIVERY_TRUST_REFERENCE,
  ];

  const alerts = [];
  if (cross && cross.blogReviewCount > 0) {
    alerts.push({
      id: "blog_publish_review",
      severity: "warn",
      message: cross.blogPublishNote,
    });
  }
  if (cross?.blogFirstWarning) {
    alerts.push({ id: "blog_first_delivery", severity: "warn", message: cross.blogFirstWarning });
  }
  if (!cross) {
    alerts.push({
      id: "no_cross_batch",
      severity: "info",
      message:
        "cross-channel 배치 요약 없음 — npm run test:cross-channel-batch 후 artifacts/cross-channel-batch 확인",
    });
  } else if (cross.byChannel?.blog?.status !== "ok") {
    alerts.push({
      id: "blog_below_target",
      severity: "warn",
      message: cross.blogGapNote,
      action: "stampBatchBlogFirstDeliveryMeta · test:cross-channel-batch 재실행",
    });
  }
  if (cross?.byChannel?.instagram?.status === "warn") {
    alerts.push({
      id: "instagram_near_target",
      severity: "watch",
      message: `인스타 ${cross.byChannel.instagram.passRate}% — 목표 ${CHANNEL_TARGETS.instagram}%`,
    });
  }
  if (readinessSummary?.gaps?.some((g) => g.id === "speed" && (g.pct ?? 100) < 70)) {
    alerts.push({
      id: "speed_gap",
      severity: "watch",
      message: "속도·대기 체감 준비도 낮음 — 블로그 SLA·조사 스니펫 UX 모니터링",
    });
  }
  if (sla?.blogAvgSec && sla.slaMs && sla.blogAvgSec * 1000 > sla.slaMs) {
    alerts.push({
      id: "blog_sla_over",
      severity: "watch",
      message: `블로그 평균 ${sla.blogAvgSec}s — SLA ${Math.round(sla.slaMs / 1000)}s 초과`,
    });
  }
  if (cross?.freshness?.stale) {
    alerts.unshift({
      id: "cross_batch_stale",
      severity: "warn",
      message: `교차 채널 배치가 ${cross.freshness.label}입니다. 이 통과율은 오늘 품질이 아닙니다.`,
    });
  }
  if (readinessSummary?.freshness?.stale) {
    alerts.push({
      id: "readiness_stale",
      severity: "watch",
      message: `준비도 점수가 ${readinessSummary.freshness.label}입니다. 오늘 점수로 읽지 마세요.`,
    });
  }
  if (sla?.skipped) {
    alerts.push({
      id: "channel_sla_skipped",
      severity: "warn",
      message: `채널 SLA 측정이 건너뛰어졌습니다 (${sla.skipReason || "원인 없음"}). 통과로 읽지 마세요.`,
    });
  }
  if (probe?.freshness?.stale) {
    alerts.push({
      id: "blog_probe_stale",
      severity: "info",
      message: `블로그 카테고리 프로브가 ${probe.freshness.label}입니다. 오늘 근거가 아닙니다.`,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    targets: CHANNEL_TARGETS,
    rollout: OPERATOR_ROLLOUT_CHECKLIST,
    deliveryTrust: {
      tiers: deliveryTrustTiers,
      batchFailedBeliefAvg: cross?.failedBeliefAvg ?? null,
      note: "실사용 UI는 pack 메타 기준. 배치 실패 샘플 belief는 human_editor·CQ 게이트 미통과 지표.",
    },
    crossChannel: cross,
    readiness: readinessSummary,
    channelSla: sla,
    blogProbe: probe,
    alerts,
    dataSources: {
      crossChannelBatch: Boolean(crossBatch),
      crossChannelSource: crossBatch ? crossSource : null,
      readiness: Boolean(readiness),
      channelSla: Boolean(channelSla),
      blogProbe: Boolean(blogProbe),
      prodNote:
        "교차 채널 배치는 Supabase ops_batch_snapshots를 우선합니다. 로컬 artifacts는 폴백이며, 72시간 넘으면 오늘 품질로 읽지 마세요.",
    },
    commands: [
      "npm run test:cross-channel-batch",
      "npm run test:product-score",
      "npm run test:channel-sla:prod",
      "npm run test:batch-belief-boost",
      "npm run test:blog-cta-copy",
    ],
  };
}

/**
 * Admin 품질·운영 스냅샷 (동기·로컬 artifacts 폴백)
 */
export function getQualityOpsSnapshot() {
  const root = process.cwd();
  const crossBatch = readJsonSafe(
    path.join(root, "artifacts/cross-channel-batch/latest-summary.json")
  );
  return buildQualityOpsSnapshot(crossBatch, { crossSource: "local_artifact" });
}

/**
 * Prod/admin — Supabase ops_batch_snapshots 우선, 없으면 로컬 artifacts
 */
export async function getQualityOpsSnapshotAsync() {
  let crossBatch = null;
  let crossSource = "local_artifact";
  try {
    const remote = await loadLatestCrossChannelBatchSummary();
    if (remote) {
      crossBatch = remote;
      crossSource = remote._snapshotSource || "supabase";
    }
  } catch {
    crossBatch = null;
  }
  if (!crossBatch) {
    const root = process.cwd();
    crossBatch = readJsonSafe(
      path.join(root, "artifacts/cross-channel-batch/latest-summary.json")
    );
    crossSource = "local_artifact";
  }
  return buildQualityOpsSnapshot(crossBatch, { crossSource });
}
