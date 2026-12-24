import { NextResponse } from "next/server";
import {
  assessPublicTestQuota,
  recordPublicTestRun,
} from "@/lib/publicTest/publicTestQuotaServer";
import {
  runPublicBrandTest,
  tryInstantPublicTestSample,
} from "@/lib/publicTest/runPublicBrandTest";
import { PUBLIC_TEST_QUOTA_EXCEEDED } from "@/lib/publicTest/publicTestConfig";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const sessionId = String(searchParams.get("sessionId") || "").slice(0, 64);
  const quota = await assessPublicTestQuota(request, sessionId);
  if (quota.reason === "burst") {
    return NextResponse.json({ ok: false, retryable: true }, { status: 429 });
  }
  return NextResponse.json({
    ok: true,
    remaining: quota.remaining ?? 0,
    used: quota.used ?? 0,
    resetsAt: quota.resetsAt,
    limited: !quota.ok,
  });
}

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, userMessage: "입력을 확인해 주세요." },
      { status: 400 }
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ ok: false, userMessage: "입력을 확인해 주세요." }, { status: 400 });
  }

  const sessionId = String(body.sessionId || "").slice(0, 64);
  const quota = await assessPublicTestQuota(request, sessionId);

  if (!quota.ok) {
    const instant = quota.reason === "burst" ? null : tryInstantPublicTestSample(body);
    if (instant?.ok) {
      return NextResponse.json({
        ok: true,
        source: "sample",
        llmGenerated: false,
        preview: instant.preview,
        metrics: instant.metrics,
        publishReady: instant.publishReady === true,
        instant: instant.instant === true,
        demoFallback: instant.demoFallback === true,
        templateId: instant.templateId,
        instantQuotaBypass: true,
        quota: {
          remaining: 0,
          used: quota.used,
          resetsAt: quota.resetsAt,
        },
      });
    }
    if (quota.reason === "burst") {
      return NextResponse.json({
        ok: false, retryable: true,
        userMessage: "요청이 몰렸습니다. 1분 뒤 다시 시도해 주세요.",
      }, { status: 429 });
    }
    return NextResponse.json({
      ok: false,
      withheld: true,
      quotaExceeded: true,
      userMessage: PUBLIC_TEST_QUOTA_EXCEEDED,
      quota: {
        remaining: 0,
        used: quota.used,
        resetsAt: quota.resetsAt,
      },
    });
  }

  const result = await runPublicBrandTest(body).catch(() => ({
    ok: false, withheld: true, retryable: true,
    userMessage: "맞춤 초안을 완성하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  }));
  // Usage and the public_test_runs success counter are only for AI drafts.
  const nextQuota = result.ok && result.llmGenerated === true
    ? await recordPublicTestRun(request, sessionId, {
        brandName: body.brandName,
        region: body.region,
        topic: body.topic,
      })
    : {
        remaining: quota.remaining,
        used: quota.used,
        resetsAt: quota.resetsAt,
      };

  if (!result.ok) {
    return NextResponse.json({
      ...result,
      quota: nextQuota,
    });
  }

  return NextResponse.json({
    ok: true,
    source: result.source,
    instantQuotaBypass: result.instant === true,
    preview: result.preview,
    metrics: result.metrics,
    publishReady: result.publishReady === true,
    instant: result.instant === true,
    demoFallback: result.demoFallback === true,
    templateId: result.templateId,
    llmGenerated: result.llmGenerated === true,
    quota: nextQuota,
  });
}
