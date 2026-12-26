import { getPlanDefinition, resolveEffectivePlan } from "./plans";
import { computeUsageWarning } from "./planUx";
import { ownerPlanOverride } from "./adminEntitlement";
import { betaPlanOverride } from "./betaAccess";
import { E2E_TEST_EMAIL } from "@/lib/qa/e2eTestCredentials";
import {
  resolveEntitlementPlan,
  applyDuePlanChanges,
} from "./subscriptionService";
import { createServiceSupabase } from "@/lib/supabase/server";

export function currentPeriodYyyymm(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function isMissingBillingTable(error) {
  const msg = String(error?.message || error?.code || "");
  return (
    error?.code === "42P01" ||
    (/user_subscriptions|usage_monthly/i.test(msg) &&
      /does not exist|relation/i.test(msg))
  );
}

export async function fetchUserPlan(supabase, userId, userEmail = null) {
  const owner = ownerPlanOverride(userEmail);
  if (owner) {
    return { ...owner, billingReady: true };
  }

  if (
    process.env.BRICLOG_E2E_QUOTA_BYPASS !== "false" &&
    userEmail?.toLowerCase() === E2E_TEST_EMAIL.toLowerCase()
  ) {
    return {
      planId: "studio",
      source: "e2e_test",
      bypassQuotas: true,
      billingReady: true,
    };
  }

  const beta = betaPlanOverride();
  if (beta) {
    return { ...beta, billingReady: true };
  }

  if (process.env.BRICLOG_DEV_PRO === "true") {
    return { planId: "studio", source: "dev_env", bypassQuotas: false };
  }

  let row = null;
  const service = createServiceSupabase();
  if (service) {
    try {
      row = await applyDuePlanChanges(service, userId);
    } catch (e) {
      console.error("[usageLedger] applyDue", e);
    }
  }

  if (!row) {
    const { data, error } = await supabase
      .from("user_subscriptions")
      .select(
        "plan, status, pending_plan, plan_effective_at, cancel_at_period_end, current_period_end"
      )
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      if (isMissingBillingTable(error)) {
        return { planId: "free", source: "default", billingReady: false };
      }
      console.error("[usageLedger] subscription", error);
      return { planId: "free", source: "default", billingReady: true };
    }
    row = data;
  }

  const planId =
    row && row.status === "active"
      ? resolveEntitlementPlan(row)
      : resolveEffectivePlan("free");
  return { planId, source: row ? "subscription" : "default", billingReady: true };
}

// A quota check (including async/start) is not a billable event. User
// sessions have SELECT on their own monthly row, not permission to create it.
function reportUsageIssue(stage, error) {
  const code = String(error?.code || "");
  console.error("[usageLedger]", stage, /^(?:[0-9A-Z]{5}|PGRST\d{3})$/.test(code) ? code : "unconfirmed");
}

async function readMonthlyUsage(supabase, userId, period) {
  const period_yyyymm = period || currentPeriodYyyymm();
  const { data, error } = await supabase
    .from("usage_monthly")
    .select("id, content_count, image_count")
    .eq("user_id", userId)
    .eq("period_yyyymm", period_yyyymm)
    .maybeSingle();
  if (error) reportUsageIssue("monthly_read", error);

  return {
    period_yyyymm,
    content_count: data?.content_count ?? 0,
    image_count: data?.image_count ?? 0,
    billingReady: !isMissingBillingTable(error),
    monthlyStatus: error ? "unavailable" : data ? "present" : "no_row",
  };
}

// Only explicit metering code can reach the existing write path. Do not
// escalate privileges or update from an assumed zero after a failed read.
export async function getOrCreateMonthlyUsage(supabase, userId, period) {
  const row = await readMonthlyUsage(supabase, userId, period);
  if (row.monthlyStatus !== "no_row") return row;

  const { data, error } = await supabase
    .from("usage_monthly")
    .insert({
      user_id: userId,
      period_yyyymm: row.period_yyyymm,
      content_count: 0,
      image_count: 0,
    })
    .select("content_count, image_count")
    .single();

  if (error || !data) {
    reportUsageIssue("monthly_insert", error);
    return { ...row, monthlyStatus: "unavailable", billingReady: !isMissingBillingTable(error) };
  }
  return {
    ...row,
    content_count: data.content_count ?? 0,
    image_count: data.image_count ?? 0,
    monthlyStatus: "present",
  };
}

function usageWarning(used, limit) {
  if (limit == null || limit <= 0) return false;
  return used / limit >= WARNING_RATIO;
}

export async function getUsageSummary(supabase, userId, userEmail = null) {
  const { planId, source, billingReady, bypassQuotas } = await fetchUserPlan(
    supabase,
    userId,
    userEmail
  );
  const plan = getPlanDefinition(planId);
  const monthly = await readMonthlyUsage(supabase, userId);

  const contentUsed = monthly.content_count;
  const contentLimit = bypassQuotas ? null : plan.contentPerMonth;
  const imageUsed = monthly.image_count;
  const imageLimit = bypassQuotas ? null : plan.imagesPerMonth;

  return {
    planId,
    planLabel: source === "free_launch" ? `${plan.label} (무료)` : plan.label,
    displayPrice: plan.displayPrice,
    source,
    freeLaunch: source === "free_launch",
    billingReady,
    monthlyUsageStatus: monthly.monthlyStatus,
    period: monthly.period_yyyymm,
    content: {
      used: contentUsed,
      limit: contentLimit,
      remaining:
        contentLimit == null
          ? null
          : Math.max(0, contentLimit - contentUsed),
    },
    image: {
      used: imageUsed,
      limit: imageLimit,
      remaining:
        imageLimit == null ? null : Math.max(0, imageLimit - imageUsed),
    },
    bypassQuotas: Boolean(bypassQuotas),
    usageWarning: bypassQuotas
      ? false
      : computeUsageWarning(
          planId,
          { used: contentUsed, limit: contentLimit },
          { used: imageUsed, limit: imageLimit }
        ),
    entitlements: {
      brandToneMemory: true,
      brandAssetUploads: plan.brandAssetUploads ?? plan.brandMemory,
      brandMemory: plan.brandAssetUploads ?? plan.brandMemory,
      imageGeneration: plan.imageGeneration,
      sensitiveAudit: plan.sensitiveAudit,
      advancedAudit: plan.advancedAudit,
      topicRecommendations: plan.topicRecommendations,
      historyDays: plan.historyDays,
      maxBrands: plan.brands,
      pipelineChannels: plan.pipelineChannels,
    },
  };
}

// Keep the same user-scoped DB client, actions, and single usage event.
// RLS can filter an UPDATE to zero rows without returning an error.
async function incrementUsage(supabase, userId, field, action) {
  const period_yyyymm = currentPeriodYyyymm();
  const row = await getOrCreateMonthlyUsage(supabase, userId, period_yyyymm);
  let monthlyRecorded = false;
  if (row.monthlyStatus === "present") {
    const next = row[field] + 1;
    const { data, error } = await supabase
      .from("usage_monthly")
      .update({ [field]: next })
      .eq("user_id", userId)
      .eq("period_yyyymm", period_yyyymm)
      .select(field)
      .maybeSingle();
    if (!error && data?.[field] === next) {
      row[field] = next;
      monthlyRecorded = true;
    } else {
      reportUsageIssue("monthly_update", error);
    }
  }

  const { error } = await supabase.from("usage_logs").insert({
    user_id: userId,
    action,
    meta: row.billingReady ? { period_yyyymm } : { billingFallback: true },
  });
  if (error) reportUsageIssue("event_insert", error);
  return { ...row, monthlyRecorded, eventRecorded: !error };
}

/** @param {'blog_generate'|'draft_review_improve'} [action] */
export async function incrementContentUsage(supabase, userId, action = "blog_generate") {
  const logAction = action === "draft_review_improve" ? action : "blog_generate";
  return incrementUsage(supabase, userId, "content_count", logAction);
}

export async function incrementImageUsage(supabase, userId) {
  return incrementUsage(supabase, userId, "image_count", "image_generate");
}

export async function countImagesToday(supabase, userId) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const { count, error } = await supabase
    .from("usage_logs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("action", "image_generate")
    .gte("created_at", start.toISOString());

  if (error) return 0;
  return count ?? 0;
}
