import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api/adminGuard";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getDailyLimit } from "@/lib/api/usageQuota";
import { PLANS } from "@/lib/billing/plans";
import { aggregateFeedbackStats } from "@/lib/feedback/adminStats";
import { fetchAdminDashboardExtras } from "@/lib/admin/fetchDashboardData";
import { startOfTodayKstIso } from "@/lib/admin/kstTime";

export const runtime = "nodejs";

export async function GET(request) {
  const gate = await requireAdminApi(request);
  if (gate.denied) return gate.denied;
  if (gate.rateLimited) return gate.rateLimited;
  const { auth } = gate;

  const db = createServiceSupabase() || auth.supabase;
  const todayIsoKst = startOfTodayKstIso();
  const tomorrowIsoKst = new Date(Date.parse(todayIsoKst) + 86_400_000).toISOString();
  const aiErrorFilter = ["memory", "quality", "openai", "generate"]
    .flatMap((term) => ["route", "message"].map((field) => field + ".ilike.*" + term + "*"))
    .join(",");

  const [
    brandsRes,
    gensTodayRes,
    usageTodayRes,
    errorsRes,
    aiErrorsTodayRes,
    contentItemsRes,
    brandAssetsRes,
    performanceRes,
    channelBlogRes,
    channelPlaceRes,
    channelInstagramRes,
    channelImageRes,
    imageTodayRes,
    subsFreeRes,
    subsBrandRes,
    subsStudioRes,
    subsProRes,
    itemsTodayRes,
    eventsTodayRes,
    feedbackRes,
    brandsActiveRes,
  ] = await Promise.all([
    db.from("brands").select("id", { count: "exact", head: true }),
    db
      .from("generations")
      .select("id", { count: "exact", head: true })
      .gte("created_at", todayIsoKst)
      .lt("created_at", tomorrowIsoKst),
    db
      .from("usage_logs")
      .select("id", { count: "exact", head: true })
      .eq("action", "blog_generate")
      .gte("created_at", todayIsoKst)
      .lt("created_at", tomorrowIsoKst),
    db
      .from("error_logs")
      .select("id, route, message, created_at, user_id")
      .order("created_at", { ascending: false })
      .limit(30),
    db
      .from("error_logs")
      .select("id", { count: "exact", head: true })
      .gte("created_at", todayIsoKst)
      .lt("created_at", tomorrowIsoKst)
      .or(aiErrorFilter),
    db.from("content_items").select("id", { count: "exact", head: true }),
    db.from("brand_assets").select("id", { count: "exact", head: true }),
    db.from("content_performance").select("id", { count: "exact", head: true }),
    db
      .from("content_items")
      .select("id", { count: "exact", head: true })
      .eq("channel", "blog"),
    db
      .from("content_items")
      .select("id", { count: "exact", head: true })
      .eq("channel", "place"),
    db
      .from("content_items")
      .select("id", { count: "exact", head: true })
      .eq("channel", "instagram"),
    db
      .from("content_items")
      .select("id", { count: "exact", head: true })
      .eq("channel", "image"),
    db
      .from("usage_logs")
      .select("id", { count: "exact", head: true })
      .eq("action", "image_generate")
      .gte("created_at", todayIsoKst)
      .lt("created_at", tomorrowIsoKst),
    db
      .from("user_subscriptions")
      .select("user_id", { count: "exact", head: true })
      .eq("plan", "free"),
    db
      .from("user_subscriptions")
      .select("user_id", { count: "exact", head: true })
      .eq("plan", "brand"),
    db
      .from("user_subscriptions")
      .select("user_id", { count: "exact", head: true })
      .in("plan", ["studio", "pro"]),
    db
      .from("user_subscriptions")
      .select("user_id", { count: "exact", head: true })
      .eq("plan", "pro"),
    db
      .from("content_items")
      .select("id, channel, quality_score, prompt_input, brand_id")
      .gte("created_at", todayIsoKst)
      .lt("created_at", tomorrowIsoKst),
    db
      .from("content_events")
      .select("event_type, channel, brand_id")
      .gte("created_at", todayIsoKst)
      .lt("created_at", tomorrowIsoKst),
    db.from("content_feedback").select("reaction").limit(4000),
    db
      .from("content_events")
      .select("brand_id")
      .gte("created_at", todayIsoKst)
      .lt("created_at", tomorrowIsoKst)
      .not("brand_id", "is", null),
  ]);

  const channelScanFailed = [
    channelBlogRes,
    channelPlaceRes,
    channelInstagramRes,
    channelImageRes,
  ].some((r) => r.error);
  const channelUsage = {
    blog: channelBlogRes.error ? 0 : channelBlogRes.count ?? 0,
    place: channelPlaceRes.error ? 0 : channelPlaceRes.count ?? 0,
    instagram: channelInstagramRes.error ? 0 : channelInstagramRes.count ?? 0,
    image: channelImageRes.error ? 0 : channelImageRes.count ?? 0,
    other: 0,
  };
  const memoryTablesReady = !contentItemsRes.error && !channelScanFailed;

  const exactCount = (result) => result.error ? null : result.count ?? null;
  const memoryStats = {
    memoryTablesReady,
    contentItemsCount: contentItemsRes.error ? null : contentItemsRes.count ?? 0,
    brandAssetsCount: brandAssetsRes.error ? null : brandAssetsRes.count ?? 0,
    performanceCount: performanceRes.error ? null : performanceRes.count ?? 0,
    channelUsage,
    aiFailuresToday: exactCount(aiErrorsTodayRes),
  };

  let feedbackStats = null;
  if (!itemsTodayRes.error && !eventsTodayRes.error) {
    const activeBrands = new Set(
      (brandsActiveRes.data || []).map((r) => r.brand_id)
    );
    feedbackStats = aggregateFeedbackStats({
      itemsToday: itemsTodayRes.data || [],
      eventsToday: eventsTodayRes.data || [],
      feedbackAll: feedbackRes.error ? [] : feedbackRes.data || [],
      brandsActive: activeBrands.size,
    });
  } else {
    feedbackStats = { feedbackTablesReady: false };
  }

  let userCount = null;
  const service = createServiceSupabase();
  if (service) {
    const { count, error } = await service
      .from("profiles")
      .select("id", { count: "exact", head: true });
    if (!error) userCount = count ?? 0;
  }

  const billing = {
    plans: PLANS,
    subscriptionsFree: exactCount(subsFreeRes),
    subscriptionsBrand: exactCount(subsBrandRes),
    subscriptionsStudio: exactCount(subsStudioRes),
    subscriptionsProLegacy: exactCount(subsProRes),
    contentLimitFree: PLANS.free.contentPerMonth,
    contentLimitBrand: PLANS.brand.contentPerMonth,
    contentLimitStudio: PLANS.studio.contentPerMonth,
    imageLimitBrand: PLANS.brand.imagesPerMonth,
    imageLimitStudio: PLANS.studio.imagesPerMonth,
    devProEnv: process.env.BRICLOG_DEV_PRO === "true",
  };

  const { dashboard, warnings: dashWarnings, warning: dashWarning } =
    await fetchAdminDashboardExtras({
      userCount,
      feedbackStats:
        feedbackStats?.feedbackTablesReady !== false ? feedbackStats : null,
    });

  const warnings = [];
  if ([subsFreeRes, subsBrandRes, subsStudioRes, subsProRes].some((r) => exactCount(r) === null)) {
    warnings.push("요금제별 구독 수 중 일부를 집계하지 못했습니다.");
  }
  if ([gensTodayRes, usageTodayRes, imageTodayRes].some((r) => exactCount(r) === null)) {
    warnings.push("오늘 생성 건수 중 일부를 집계하지 못했습니다.");
  }
  if (memoryStats.aiFailuresToday === null) {
    warnings.push("오늘 AI 관련 오류 수를 집계하지 못했습니다.");
  }
  if (!service) {
    warnings.push(
      "SUPABASE_SERVICE_ROLE_KEY 없음 — 사용자 수는 표시되지 않을 수 있습니다.",
    );
  }
  if (dashWarning) warnings.push(dashWarning);
  if (dashWarnings?.length) warnings.push(...dashWarnings);

  return NextResponse.json({
    ok: true,
    stats: {
      userCount,
      brandCount: brandsRes.count ?? 0,
      generationsToday: exactCount(gensTodayRes),
      aiGenerationsToday: exactCount(usageTodayRes),
      openaiCallsToday: exactCount(usageTodayRes),
      imageGenerationsToday: exactCount(imageTodayRes),
      dailyLimitPerUser: getDailyLimit(),
      memory: memoryStats,
      feedback: feedbackStats,
      billing,
      dashboard,
    },
    errors: errorsRes.data ?? [],
    warnings,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
