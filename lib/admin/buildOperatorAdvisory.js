import { getQualityOpsSnapshot } from "@/lib/admin/qualityOpsSnapshot";
import { startOfTodayKstIso } from "@/lib/admin/kstTime";
import { getEngineOpsStatus } from "@/lib/brand/engineOpsStatus";
import { fetchAdminLiveMetrics } from "@/lib/admin/liveMetrics";
import { listPendingInsights } from "@/lib/feedback/globalInsights";
import {
  hintForErrorMessage,
  hintForFailReason,
  isLikelyStaleUniformErrors,
} from "@/lib/admin/operatorErrorHints";
import {
  classifyEngineOpsNote,
  hasCriticalNowAction,
} from "@/lib/admin/engineOpsNotePriority";

const PRIORITY = {
  now: { label: "지금", order: 0, tone: "urgent" },
  soon: { label: "이번 주", order: 1, tone: "focus" },
  watch: { label: "관찰", order: 2, tone: "muted" },
};

/**
 * 운영자용 조언 카드 — 랜딩·가입·공개 테스트 로직은 변경하지 않음
 * @param {object} ctx
 */
export async function buildOperatorAdvisory(ctx = {}) {
  const {
    db,
    dashboard = null,
    errors = [],
    feedback = null,
    userCount = 0,
    qtReport = null,
  } = ctx;

  const [engineOps, live, pendingInsights] = await Promise.all([
    getEngineOpsStatus(),
    ctx.live ?? (db ? fetchAdminLiveMetrics(db).catch(() => null) : null),
    db ? listPendingInsights(db).catch(() => []) : [],
  ]);

  // Use the quality panel's existing freshness rules. An undated artifact is stale.
  const snapshot = ctx.qualityOps ?? getQualityOpsSnapshot();
  const readiness = snapshot.readiness?.freshness?.stale === false ? snapshot.readiness : null;
  const crossBatch = snapshot.crossChannel?.freshness?.stale === false ? snapshot.crossChannel : null;
  const publicTest = dashboard?.publicBrandTest || {};
  const cards = dashboard?.cards || {};
  const charts = dashboard?.charts || {};
  const quality = dashboard?.quality || {};
  const dailyCron = dashboard?.dailyCron || null;

  const actions = [];
  const sampleRuns7d = publicTest.tableReady ? publicTest.runs7d ?? null : null;
  const sampleUsers = publicTest.tableReady ? publicTest.totalSampleUsers ?? null : null;
  const signups30d = charts.signups30?.length
    ? charts.signups30.reduce((sum, p) => sum + (p.count || 0), 0)
    : null;
  const signupsToday = live?.signupsToday ?? null;
  const visitsToday = live?.visitsToday ?? null;
  const dayStart = Date.parse(startOfTodayKstIso());
  const todayErrors = errors.filter((e) => {
    const at = Date.parse(e.created_at);
    return at >= dayStart && at < dayStart + 86_400_000;
  });
  const errorsToday = live?.errorsToday ?? todayErrors.length;

  for (const note of engineOps.notes || []) {
    if (!note) continue;
    const tier = classifyEngineOpsNote(note);
    actions.push({
      id: `engine_${note.slice(0, 24)}`,
      priority: tier.priority,
      critical: tier.critical,
      title: tier.title,
      advice: note,
      action: tier.action,
    });
  }

  if ((pendingInsights?.length || 0) > 0) {
    actions.push({
      id: "pending_insights",
      priority: "soon",
      title: `전역 품질 인사이트 ${pendingInsights.length}건`,
      advice:
        "피드백·이벤트에서 뽑은 후보입니다. 승인하면 global_engine_rules와 프롬프트에 반영됩니다.",
      action: "아래 인사이트를 검토하고 승인하세요.",
      count: pendingInsights.length,
    });
  }

  if (errorsToday > 0) {
    const topRoute = todayErrors[0]?.route || "unknown";
    const topMessage = todayErrors[0]?.message || "";
    const sameMessageCount = todayErrors.length
      ? todayErrors.filter((e) => e.message === topMessage).length
      : errorsToday;
    const errHint = hintForErrorMessage(topMessage);
    const staleUniform =
      Boolean(topMessage) &&
      isLikelyStaleUniformErrors(todayErrors, topMessage);
    const resolvedStale = staleUniform && errHint?.staleIfUniform;
    const summary =
      errHint?.summary || topMessage.slice(0, 100) || "메시지 없음";
    actions.push({
      id: "errors_today",
      priority: resolvedStale ? "watch" : errorsToday >= 5 ? "now" : "soon",
      critical: !resolvedStale,
      title: resolvedStale
        ? `오늘 오류 ${errorsToday}건 (패치 전 로그 — 신규만 확인)`
        : `오늘 오류 ${errorsToday}건`,
      advice: topRoute !== "unknown"
        ? `최근 오류 경로 ${topRoute} · ${summary}${sameMessageCount > 1 ? ` (동일 ${sameMessageCount}회)` : ""}`
        : `오늘 ${errorsToday}건 · 시스템 탭에서 최근 오류를 확인하세요.`,
      action: resolvedStale
        ? errHint?.action ||
          "최근 배포 이후에도 같은 오류가 발생하는지 확인하세요."
        : errHint?.action ||
          "시스템 탭의 최근 오류에서 경로와 메시지를 확인하세요.",
    });
  }

  const topFails = charts.topFailReasons || feedback?.topFailReasons || [];
  if (topFails.length > 0) {
    const top = topFails[0];
    const reasonKey = top.reason || top.label || "";
    const failHint = hintForFailReason(reasonKey);
    actions.push({
      id: "top_fail_reason",
      priority: "soon",
      title: "생성 실패·품질 이슈",
      advice: `가장 잦은 사유 · ${reasonKey} (${top.count || "—"}회)${failHint?.summary ? ` — ${failHint.summary}` : ""}`,
      action: failHint?.summary
        ? "npm run test:research-human-pack · test:research-channel-pack · test:human-writing-gate 로 회귀 확인."
        : qtReport?.weakestCategory
          ? `품질 자동 테스트에서 ${qtReport.weakestCategory} 업종을 우선 보강하세요.`
          : "품질 자동 테스트를 돌려 약한 업종을 확인하세요.",
    });
  }

  if (publicTest.tableReady && sampleRuns7d >= 3 && signups30d === 0) {
    actions.push({
      id: "funnel_sample_no_signup",
      priority: "watch",
      title: "샘플 이용과 전체 가입 현황",
      advice: `최근 7일 공개 샘플 ${sampleRuns7d}건 · 최근 30일 사이트 전체 가입 0명`,
      action:
        "가입·유입 탭에서 가입 화면을 연 기록과 완료 기록을 각각 확인하세요.",
    });
  } else if (publicTest.tableReady && sampleRuns7d > 0) {
    actions.push({
      id: "funnel_sample_ok",
      priority: "watch",
      title: "공개 샘플 이용 현황",
      advice: `최근 7일 공개 샘플 ${sampleRuns7d}건${sampleUsers == null ? "" : " · 누적 샘플 이용자 " + sampleUsers + "명"}`,
      action: null,
    });
  }

  if (!dailyCron?.ranAt) {
    actions.push({
      id: "cron_stale",
      priority: "soon",
      title: "일일 집계 기록 없음",
      advice: "전일 지표와 개선 후보를 만들기 위한 일일 작업 기록을 확인할 수 없습니다.",
      action: "일일 집계 작업의 최근 실행 시각과 예약 설정을 확인하세요.",
    });
  }

  if (crossBatch?.byChannel?.blog) {
    const blog = crossBatch.byChannel.blog;
    const blogRate = blog.passRate;
    const blogTarget = blog.target;
    if (blogRate != null && blogTarget != null && blogRate < blogTarget) {
      const needed = Math.max(
        0,
        Math.ceil((blogTarget / 100) * (blog.total || 0)) - (blog.pass || 0)
      );
      actions.push({
        id: "cross_channel_blog_gap",
        priority: blogRate < blogTarget - 1 ? "now" : "soon",
        critical: blogRate < blogTarget - 1,
        title: `블로그 배치 ${blogRate}% — 목표 ${blogTarget}%`,
        advice: `${blog.pass}/${blog.total} 통과 · 같은 검사에서 ${needed}건이 더 통과해야 목표에 도달합니다.`,
        action:
          "품질 탭에서 통과하지 못한 글과 실패 사유를 확인하세요.",
      });
    }
  }

  for (const gap of readiness?.gaps || []) {
    if ((gap.pct ?? 100) >= 85) continue;
    actions.push({
      id: `gap_${gap.id}`,
      priority: gap.pct < 60 ? "soon" : "watch",
      title: `${gap.label} 보완 여지`,
      advice: `최근 평가 시점의 준비도 ${gap.pct}%`,
      action:
        gap.id === "billing"
          ? "가격 안내와 실제 결제 설정이 일치하는지 확인하세요."
          : gap.id === "multi_channel"
            ? "품질 탭에서 최근 채널별 검사 시각과 실패 사유를 확인하세요."
            : gap.id === "first_use"
              ? "처음 가입한 사용자도 작업실에서 첫 고객 링크를 만들 수 있는지 확인하세요."
              : null,
    });
  }

  actions.sort(
    (a, b) => (PRIORITY[a.priority]?.order ?? 9) - (PRIORITY[b.priority]?.order ?? 9)
  );

  let headline = "운영 지표와 확인할 항목을 모았습니다.";
  const staleErrorOnly = actions.some(
    (a) => a.id === "errors_today" && a.priority === "watch"
  );
  if (hasCriticalNowAction(actions)) {
    headline = "지금 손봐야 할 인프라·오류가 있습니다.";
  } else if (staleErrorOnly && errorsToday > 0) {
    headline = `오늘 오류 ${errorsToday}건 — 패치 전 로그 가능, 신규 발생 모니터링.`;
  } else if (pendingInsights.length > 0) {
    headline = `품질 인사이트 ${pendingInsights.length}건 검토가 우선입니다.`;
  } else if (sampleRuns7d >= 3 && signups30d === 0) {
    headline = "최근 30일 동안 사이트 전체 가입 기록이 없습니다.";
  }

  // Different windows and no matched cohort. Keep the API key for older clients.
  const sampleToSignupPct = null;

  return {
    generatedAt: new Date().toISOString(),
    headline,
    healthScore: readiness?.total ?? null,
    healthBand: readiness?.band ?? null,
    funnel: {
      visitsToday,
      signupsToday,
      signups30d,
      sampleRuns7d,
      sampleUsers,
      sampleToSignupPct,
      introNote: "전체 가입과 공개 샘플 이용은 별도로 집계합니다. 샘플 이용자의 가입 여부는 확인할 수 없습니다.",
    },
    engineOps: {
      ok: engineOps.ok,
      notes: (engineOps.notes || []).filter(Boolean),
    },
    live: live
      ? {
          onlineUsers: live.onlineUsers?.length ?? 0,
          activeUsersToday: live.activeUsersToday ?? 0,
          errorsToday: live.errorsToday ?? null,
          signupIntentsToday: live.signupIntentsToday ?? null,
          uniqueVisitorsToday: live.uniqueVisitorsToday ?? null,
        }
      : null,
    pendingInsightsCount: pendingInsights.length,
    topTopics: publicTest.topTopics?.slice(0, 5) || [],
    topBrands: publicTest.topBrands?.slice(0, 5) || [],
    quality: {
      avg30d: quality.avgScore30d ?? cards.avgQuality30d ?? null,
      pendingInsights: quality.pendingInsightsCount ?? pendingInsights.length,
      goodFeedbackPct: charts.feedbackPie?.goodPct ?? null,
    },
    actions: actions.slice(0, 12),
    readinessGaps: (readiness?.gaps || []).slice(0, 4).map(gap => ({ ...gap, note: gap.pct == null ? "미집계" : `최근 평가 ${gap.pct}%` })),
  };
}

export { PRIORITY };
