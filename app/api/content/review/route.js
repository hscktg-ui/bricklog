import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { checkRateLimit, getClientIp } from "@/lib/api/rateLimit";
import { checkContentGeneration } from "@/lib/billing/checkEntitlement";
import {
  incrementContentUsage,
  getUsageSummary,
} from "@/lib/billing/usageLedger";
import { auditPastedDraft } from "@/lib/review/auditPastedDraft";
import { auditText } from "@/lib/operations/audit.mjs";
import { improvePastedDraft } from "@/lib/review/improvePastedDraft";
import {
  buildPasteReviewText,
  getPasteReviewChannel,
} from "@/lib/review/pasteChannelConfig";
import { logError } from "@/lib/api/logEvent";
import { mapServiceError } from "@/lib/errors/serviceMessages";
import { loadBrandMemoryBundle } from "@/lib/memory/personalizationBrief";
import { applySignatureResearchServer } from "@/lib/content/applySignatureResearchServer";

export const runtime = "nodejs";
export const maxDuration = 90;

const MAX_PER_MIN = Number(process.env.BRICLOG_REVIEW_RATE_LIMIT_PER_MIN) || 10;

export async function POST(request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`review:${ip}`, {
    max: MAX_PER_MIN,
    windowMs: 60_000,
  });
  if (!limit.ok) {
    return NextResponse.json(
      { ok: false, userMessage: "요청이 많습니다. 잠시 후 다시 시도해 주세요." },
      { status: 429 }
    );
  }

  const auth = await requireUser(request);
  if (auth.error) {
    return NextResponse.json(
      { ok: false, userMessage: auth.error.message },
      { status: auth.error.status }
    );
  }

  try {
    const body = await request.json();
    const channelId =
      body.channel === "place" || body.channel === "instagram"
        ? body.channel
        : "blog";
    const channelConfig = getPasteReviewChannel(channelId);

    // Clients send either a full draft, separate fields, or a mix of both.
    const full = String(body.text || "").trim();
    const tags = body.instaTags ?? body.hashtags;
    const split = buildPasteReviewText(channelId, {
      draftTitle: body.title ?? body.draftTitle,
      draftBody: body.draftBody,
      placeTitle: body.placeTitle ?? body.title,
      placeShort: body.placeShort,
      placeDetail: body.placeDetail,
      instaCaption: body.instaCaption,
      instaTags: Array.isArray(tags) ? tags.join(" ") : tags,
    });
    const present = new Set(full.split(/\r?\n/).map((line) => line.trim()));
    const lines = split.split(/\n{2,}/).map((part) => part.trim())
      .filter((part, index, all) => part && all.indexOf(part) === index &&
        !part.split(/\r?\n/).every((line) => present.has(line.trim())));
    const text = !full ? split : channelId === "blog"
      ? [...lines, full].join("\n\n")
      : [full, ...lines].join("\n\n");

    const minChars =
      body.improve === true
        ? channelConfig.improveMinChars
        : channelConfig.auditMinChars;

    if (text.length < minChars && (body.improve === true || !auditText(text).some((issue) => issue.severity === "block"))) {
      return NextResponse.json({
        ok: false,
        userMessage: `${channelConfig.label} 글을 ${minChars}자 이상 입력해 주세요.`,
      });
    }

    const ctx = {
      brandName: body.brandName,
      region: body.region,
      mainKeyword: body.mainKeyword,
      topic: body.topic,
      excludePhrases: body.excludePhrases,
      speechStyle: body.speechStyle,
      placeTitle: body.placeTitle ?? body.title,
      placeShort: body.placeShort || (channelId === "place" && (body.placeTitle || body.title || body.placeDetail) ? body.text : undefined),
      placeDetail: body.placeDetail,
      blogLengthTier: body.blogLengthTier,
      emojiDensity: body.emojiDensity,
      instaEmojiLevel: body.instaEmojiLevel,
    };

    const auditOnly = body.improve !== true;
    if (auditOnly) {
      const audit = auditPastedDraft(text, ctx, channelId);
      return NextResponse.json({
        ok: true,
        mode: "audit",
        channel: channelId,
        audit,
        usage: await getUsageSummary(
          auth.supabase,
          auth.user.id,
          auth.user.email
        ),
      });
    }

    const entitlement = await checkContentGeneration(
      auth.supabase,
      auth.user.id,
      auth.user.email
    );
    if (!entitlement.ok) {
      return NextResponse.json(
        {
          ok: false,
          userMessage: entitlement.userMessage,
          usage: entitlement.usage,
        },
        { status: 429 }
      );
    }

    const audit = auditPastedDraft(text, ctx, channelId);
    const conflict = audit.operations.find((issue) => issue.severity === "block");
    if (conflict) {
      return NextResponse.json({
        ok: false, audit, usage: entitlement.usage,
        userMessage: `${conflict.reason} ${conflict.suggestion} 원문을 먼저 고쳐 주세요.`,
      });
    }
    const extraHints = [];
    if (Array.isArray(body.issueHints)) {
      extraHints.push(...body.issueHints.map((h) => String(h)));
    }
    if (body.feedback) {
      extraHints.push(String(body.feedback).trim());
    }

    let personalizationAddon = "";
    if (body.brandId || body.brandMemory) {
      const personalization = await loadBrandMemoryBundle(
        auth.supabase,
        auth.user.id,
        body.brandId,
        { localBrandMemory: body.brandMemory }
      );
      personalizationAddon = personalization.combinedPromptAddon || "";
    }

    let signatureBrief = "";
    const topic =
      String(body.topic || "").trim() ||
      String(body.mainKeyword || "").trim();
    if (body.brandName?.trim() && body.region?.trim() && topic) {
      const sig = await applySignatureResearchServer(
        {
          brandName: body.brandName,
          region: body.region,
          topic,
          mainKeyword: body.mainKeyword,
          industry: body.industry,
          brandDescription: body.brandDescription,
          brandMemory: body.brandMemory,
        },
        channelId === "instagram"
          ? "instagram"
          : channelId === "place"
            ? "place"
            : "blog"
      );
      if (sig.ok) {
        signatureBrief = sig.input?.v3MasterBrief || sig.input?.v2AxisBrief || "";
      }
    }

    const improved = await improvePastedDraft({
      text,
      channel: channelId,
      ...ctx,
      topic,
      personalizationAddon,
      signatureBrief,
      v3MasterBrief: signatureBrief,
      issueHints: [
        ...audit.issues.map((i) => i.message),
        ...extraHints.filter(Boolean),
      ],
    });

    if (!improved.ok) {
      return NextResponse.json({
        ok: false,
        userMessage: improved.userMessage,
        audit,
        usage: entitlement.usage,
      });
    }

    await incrementContentUsage(
      auth.supabase,
      auth.user.id,
      "draft_review_improve"
    );

    const usageAfter = await getUsageSummary(
      auth.supabase,
      auth.user.id,
      auth.user.email
    );

    return NextResponse.json({
      ok: true,
      mode: "improve",
      channel: channelId,
      audit,
      improvedText: improved.improvedText,
      auditAfter: improved.auditAfter,
      personalizationApplied: Boolean(personalizationAddon),
      usageWarning: usageAfter.usageWarning,
      usage: usageAfter,
    });
  } catch (err) {
    console.error("[api/content/review]", err);
    await logError({
      userId: auth.user.id,
      route: "/api/content/review",
      message: err.message,
      accessToken: auth.token,
    });
    return NextResponse.json(
      {
        ok: false,
        userMessage: mapServiceError("ai_generate"),
        error:
          process.env.NODE_ENV === "development" ? String(err.message) : undefined,
      },
      { status: 500 }
    );
  }
}
