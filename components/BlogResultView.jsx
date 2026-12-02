"use client";

import { useEffect, useMemo, useState } from "react";
import { isLaunchPublishFirstMode } from "@/lib/config/launchPublishFlags";
import { trackContentEvent } from "@/lib/feedback/trackEvent";
import { RESULT_VIEW, RETRY } from "@/lib/product/craft";
import { resolveBlogLengthTier } from "@/lib/constants";
import EditableField from "./EditableField";
import FullCopyButton from "./FullCopyButton";
import HumanEditBar from "./HumanEditBar";
import VerificationStatus from "./VerificationStatus";
import ContentFeedbackPanel from "@/components/feedback/ContentFeedbackPanel";
import PerformanceInputPanel from "@/components/feedback/PerformanceInputPanel";
import RewriteFeedbackPanel from "./RewriteFeedbackPanel";
import { buildRewriteFromFeedback } from "@/lib/feedback/buildRewriteFromFeedback";
import {
  pushRewriteVersion,
  seedInitialVersion,
} from "@/lib/rewrite/rewriteVersions";
import EditorAIReport from "./EditorAIReport";
import CoreQualityMetaPanel from "./CoreQualityMetaPanel";
import ContentOperatingPlanPanel from "./ContentOperatingPlanPanel";
import ContentQualityReviewPanel from "@/components/quality/ContentQualityReviewPanel";
import StudioAdvancedAuditNote from "@/components/billing/StudioAdvancedAuditNote";
import MobileSecondaryAccordion from "./MobileSecondaryAccordion";
import {
  CUSTOMER_DRAFT_READY,
  CUSTOMER_DRAFT_REVIEW,
} from "@/lib/copy/customerFacing";
import { USER_QUALITY_GOAL } from "@/lib/quality/qualityTargets";
import { isPaidPlan } from "@/lib/billing/plans";
import BriclogStrengthChips from "@/components/BriclogStrengthChips";
import BrandHabitStrip from "@/components/BrandHabitStrip";
import RegenTonePanel from "@/components/generation/RegenTonePanel";
import { formatBrandHabitsBrief } from "@/lib/brands/brandHabits";
import { formatBlogFullCopy } from "@/utils/copyFormatter";
import { useSimpleWorkspaceMode } from "@/hooks/useSimpleWorkspaceMode";
import { resolvePublishReadiness } from "@/lib/product/publishUiDisplay";
import {
  VISION_EYEBROW,
  VISION_GHOST_BTN,
  VISION_STATUS_OK,
  VISION_STATUS_WARN,
  VISION_WORKSPACE_PANEL,
} from "@/lib/landing/vision2030Styles";
import ResultCopyHero, {
  ResultCopyGhostButton,
} from "@/components/workspace/ResultCopyHero";
import DeliveryTrustBadge from "@/components/workspace/DeliveryTrustBadge";
import DeliveryValueBlocks from "@/components/product/DeliveryValueBlocks";

export default function BlogResultView({
  blog,
  billingPlanId = "free",
  onCopy,
  onChange,
  onSave,
  similarity,
  userId,
  brandId,
  contentItemId = null,
  onRewrite,
  onRegenerate,
  regenerateBusy = false,
  onToneRequestChange,
  onEditorImprove,
  editorImproving = false,
  blogInput = null,
  onFeedbackReflected,
  onResultDisplayed,
  onToast,
  onNavigate,
  conciseView = false,
  mobileView = false,
  hasPlace = false,
  hasInsta = false,
}) {
  const [draft, setDraft] = useState(blog);
  const [savedFlash, setSavedFlash] = useState(false);
  const [sectionsOpen, setSectionsOpen] = useState(true);
  const [expertOpen, setExpertOpen] = useState(false);
  const isStudio = billingPlanId === "studio";
  const isPaid = isPaidPlan(billingPlanId);
  const showQualityBadge = isPaid || isStudio;
  const { simpleMode } = useSimpleWorkspaceMode(userId);
  const mobileSimple = mobileView || conciseView;
  const [showSubheadings, setShowSubheadings] = useState(
    blog?._meta?.includeSubheadings !== false
  );
  const [toneRequestDraft, setToneRequestDraft] = useState(
    blogInput?.toneRequest || ""
  );
  const blogRevealKey =
    blog?.id ||
    blog?._meta?.generatedAt ||
    blog?._meta?.savedAt ||
    blog?.representativeTitle;
  const contentRevealed = Boolean(blog);
  const [publishedMarked, setPublishedMarked] = useState(false);
  const tone = blogInput?.toneRequest || "";
  const [source, setSource] = useState({
    blog, blogRevealKey, simpleMode, tone, userId, brandId, contentItemId,
  });
  const ownerChanged = source.userId !== userId || source.brandId !== brandId;
  const change = source.blog !== blog || source.blogRevealKey !== blogRevealKey;
  const resetDraft = change || ownerChanged || source.simpleMode !== simpleMode;
  const resetTone = ownerChanged || source.tone !== tone || source.blogRevealKey !== blogRevealKey;
  if (resetDraft || resetTone || source.contentItemId !== contentItemId) {
    setSource({blog, blogRevealKey, simpleMode, tone, userId, brandId, contentItemId});
    if (resetDraft) {
      setDraft(blog);
      setSavedFlash(false);
      setExpertOpen(false);
      setShowSubheadings(blog?._meta?.includeSubheadings !== false);
      if (change) setSectionsOpen(true);
    }
    if (resetTone) setToneRequestDraft(tone);
    if (ownerChanged || source.contentItemId !== contentItemId) setPublishedMarked(false);
  }
  useEffect(() => {
    if (blog) onResultDisplayed?.();
  }, [blogRevealKey, blog, onResultDisplayed]);

  const showExpertPanels = isStudio && expertOpen;

  const brandHabitsLine = useMemo(() => {
    if (blogInput?.brandHabitsBrief) {
      return String(blogInput.brandHabitsBrief).slice(0, 96);
    }
    return formatBrandHabitsBrief(blogInput?.brandMemory);
  }, [blogInput?.brandHabitsBrief, blogInput?.brandMemory]);

  const handleToneDraftChange = (value) => {
    setToneRequestDraft(value);
    onToneRequestChange?.(value);
  };

  const localPreview = Boolean(draft?.localGuidePreview || draft?._meta?.localGuidePreview);
  useEffect(() => {
    if (!contentRevealed || localPreview || !userId || !contentItemId) return undefined;
    const dwell = { started: Date.now(), sent: 0 };

    const tick = () => {
      const elapsed = Math.floor((Date.now() - dwell.started) / 1000);
      if (elapsed - dwell.sent < 30) return;
      dwell.sent = elapsed;
      void trackContentEvent({
        eventType: "dwell",
        brandId,
        contentItemId,
        channel: "blog",
        meta: { dwell_seconds: elapsed },
      });
    };

    const id = setInterval(tick, 15_000);
    return () => {
      clearInterval(id);
      const elapsed = Math.floor((Date.now() - dwell.started) / 1000);
      if (elapsed > dwell.sent + 5) {
        void trackContentEvent({
          eventType: "dwell",
          brandId,
          contentItemId,
          channel: "blog",
          meta: { dwell_seconds: elapsed, final: true },
        });
      }
    };
  }, [contentRevealed, localPreview, blogRevealKey, userId, contentItemId, brandId]);

  if (!draft) return null;

  const copyText =
    String(draft.fullCopyText || "").trim() ||
    formatBlogFullCopy(draft, {
      includeSubheadings: draft._meta?.includeSubheadings !== false,
    });

  const hasDisplayableCopy =
    Boolean(copyText) ||
    (draft.sections || []).some((s) => String(s.body || "").trim().length > 0);

  if (draft._meta?.outputWithheld && !hasDisplayableCopy) return null;

  const simWarn = similarity?.warning || draft._meta?.similarity?.warning;

  const isBriefOnly = draft._meta?.isBriefOnly || draft.mode === "brief_only";

  const charCount = draft._meta?.charCount ?? 0;
  const lengthTier = resolveBlogLengthTier(
    draft._meta?.blogLengthTier || "medium"
  );
  const meetsMin =
    charCount >= lengthTier.min && charCount <= lengthTier.max + 200;
  const qualityScore = draft._meta?.qualityScore?.total;
  const humanWritingReady = draft._meta?.humanWritingDelivery?.humanReady;
  const completionReady =
    draft._meta?.humanWritingDelivery?.displayReady ??
    draft._meta?.completionReadiness?.displayReady ??
    draft._meta?.displayReady;
  const draftQualityReady =
    typeof qualityScore === "number" &&
    qualityScore >= USER_QUALITY_GOAL &&
    humanWritingReady !== false &&
    completionReady !== false &&
    !draft._meta?.outputWithheld;
  const titleOptions = (draft.titles || []).filter(
    (t) => t && t !== draft.representativeTitle
  );

  const patch = (partial) => {
    const next = { ...draft, ...partial };
    setDraft(next);
    onChange?.(next);
  };

  const updateSection = (idx, field, val) => {
    const sections = [...(draft.sections || [])];
    sections[idx] = { ...sections[idx], [field]: val };
    patch({ sections });
  };

  const removeSection = (idx) => {
    const sections = (draft.sections || []).filter((_, i) => i !== idx);
    patch({ sections });
  };

  const editorReport = draft.editorAI || draft._meta?.editorAI;
  const editorCompare = draft._meta?.editorCompare;
  const v4Suggestions = draft._meta?.v4Background?.suggestions || [];
  const qualityHint = draft._meta?.qualityHint;
  const feedbackSuggestionHints = [
    ...(draft._meta?.improvementSuggestions || []),
    ...v4Suggestions,
    qualityHint,
  ].filter(Boolean);
  const launchPublish = isLaunchPublishFirstMode();
  const showV4Hint =
    !launchPublish &&
    (draft._meta?.softPass ||
    draft._meta?.deliveryPreview ||
    draft._meta?.deliveryRescue ||
    qualityHint ||
    (v4Suggestions.length > 0 && !draft._meta?.passOutput));
  const complianceBanner =
    draft._meta?.complianceUserBanner ||
    (draft._meta?.sensitiveIndustry && "법·의료 정보는 반드시 전문가 확인");
  const complianceWarnings = draft._meta?.complianceWarnings || [];
  const showCompliance =
    !isBriefOnly &&
    (draft._meta?.sensitiveIndustry || complianceWarnings.length > 0);

  const versionContentId = `blog-${brandId || "x"}-${draft.representativeTitle || "draft"}`;
  const feedbackRound = draft._meta?.rewriteCount || 0;
  const publishReadiness = localPreview
    ? {status:"draft",label:"예시 초안",hint:"매장 정보 확인 필요"}
    : resolvePublishReadiness(draft);
  const blogTitle = String(
    draft.representativeTitle || draft.title || ""
  ).trim();
  const copyMetaParts = [];
  if (!isBriefOnly && blogTitle) {
    copyMetaParts.push(`제목: ${blogTitle}`);
  }
  if (!isBriefOnly && draft._meta?.blogCharCount) {
    copyMetaParts.push(
      `${draft._meta.blogCharCount.toLocaleString("ko-KR")}자${
        !draft._meta?.lengthTierMet && draft._meta?.lengthTierMin
          ? ` · 목표 ${draft._meta.lengthTierMin.toLocaleString("ko-KR")}자`
          : ""
      }`
    );
  }
  const copyMetaLine = copyMetaParts.length ? copyMetaParts.join(" · ") : null;
  const copyHintLine = isBriefOnly
    ? null
    : mobileSimple
      ? RESULT_VIEW.copyHintMobile
      : RESULT_VIEW.copyHint;
  const copyButtonLabel =
    !isBriefOnly && publishReadiness.status === "ready"
      ? "네이버에 붙여넣기"
      : "전체 복사하기";
  const goPlan =
    typeof onNavigate === "function" ? () => onNavigate("plan") : null;
  const markPublished = () => {
    if (!userId || !contentItemId || publishedMarked) return;
    setPublishedMarked(true);
    void trackContentEvent({
      eventType: "save",
      brandId,
      contentItemId,
      channel: "blog",
      meta: { published_marked: true },
    });
  };

  const handleFeedbackReflect = async ({
    reaction,
    tags,
    memo,
    feedbackText,
    scope,
    inputPatch,
  }) => {
    if (!onRewrite) return;
    const built =
      feedbackText != null
        ? { feedbackText, scope: scope || "all", inputPatch: inputPatch || {} }
        : buildRewriteFromFeedback({
            reaction,
            tags,
            memo,
            blogInput: blogInput || {},
          });
    const result = await onRewrite(built.feedbackText, built.scope || "all", {
      source: "feedback",
      tagIds: tags,
      inputPatch: built.inputPatch,
    });
    if (!result?.pack) {
      return { ok: false };
    }
    seedInitialVersion(versionContentId, draft);
    pushRewriteVersion(versionContentId, {
      label: `피드백 ${tags?.[0] || reaction}`,
      content: result.pack,
      feedbackText: built.feedbackText,
      feedbackCategory: result.intent?.categories,
    });
    setDraft(result.pack);
    onChange?.(result.pack);
    onFeedbackReflected?.();
    return { ok: true, pack: result.pack };
  };

  return (
    <div
      className={`space-y-3 transition-opacity duration-200 ease-out ${
        contentRevealed ? "opacity-100" : "opacity-0"
      }`}
    >
      {localPreview && (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-950">
          매장 정보를 검증한 AI 원고를 받지 못해 업종별 예시 초안을 보여드립니다.
          실제 판매·예약 조건을 확인하고 다시 생성해 주세요. 이 예시는 매장 글 복사 실적에서 제외됩니다.
        </p>
      )}
      {showCompliance && (
        <div className="rounded-xl border border-[#FFE0B2] bg-[#FFF8E6] px-4 py-3 text-[12px] leading-relaxed text-[#4E5968]">
          <p className="font-semibold text-[#191F28]">⚖️ {complianceBanner}</p>
          {complianceWarnings.length > 0 && (
            <ul className="mt-2 list-inside list-disc space-y-0.5 text-[#8B95A1]">
              {complianceWarnings.slice(0, 4).map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          {draft._meta?.sensitiveCompliance?.disclaimer && (
            <p className="mt-2 text-[11px] text-[#8B95A1]">
              {draft._meta.sensitiveCompliance.disclaimer}
            </p>
          )}
        </div>
      )}
      {showExpertPanels && showV4Hint && !isBriefOnly && (
        <details className="rounded-xl border border-[#D4E8FF] bg-[#F0F7FF] text-[12px] leading-relaxed text-[#4E5968]">
          <summary className="cursor-pointer px-4 py-3 font-semibold text-[#191F28]">
            초안 안내 (선택)
          </summary>
          <div className="border-t border-[#D4E8FF]/60 px-4 pb-3 pt-2">
            {qualityHint && <p>{qualityHint}</p>}
            {v4Suggestions.length > 0 && (
              <p className={qualityHint ? "mt-1 text-[#8B95A1]" : ""}>
                다듬으면 좋을 부분: {v4Suggestions.slice(0, 2).join(", ")}
                {v4Suggestions.length > 2 ? " 등" : ""} — 마음에 들지 않으면
                「{RETRY.cta}」 또는 직접 수정해 주세요.
              </p>
            )}
            {!qualityHint && v4Suggestions.length === 0 && (
              <p>
                아래 편집본을 확인한 뒤, 필요하면 「{RETRY.cta}」를 누르거나 직접 고쳐 주세요.
              </p>
            )}
          </div>
        </details>
      )}
      {showExpertPanels && isBriefOnly && (
        <details className="rounded-xl border border-[#FFE0B2] bg-[#FFF8E6] text-[12px] leading-relaxed text-[#4E5968]">
          <summary className="cursor-pointer px-4 py-3 font-semibold text-[#191F28]">
            구성안 모드 안내
          </summary>
          <p className="border-t border-[#FFE0B2]/60 px-4 pb-3 pt-2">
            아래는 브랜드 정리·추천 제목·글 뼈대(구성안)입니다. 완성 이야기는 AI
            연결 후 「조사 후 글 받기」로 이어갑니다. 플레이스·인스타는 해당 메뉴의
            「바로 만들기」로 먼저 쓸 수 있습니다.
          </p>
        </details>
      )}

      {showExpertPanels ? (
        <>
          <StudioAdvancedAuditNote planId={billingPlanId} />
          {draft._meta?.contentQualityReview ? (
            <ContentQualityReviewPanel
              review={draft._meta.contentQualityReview}
            />
          ) : null}
        </>
      ) : (
        !isBriefOnly &&
        (draft._meta?.improvementSuggestions?.[0] ||
          draft._meta?.qualityHint) && (
          <p className="rounded-xl border border-[#E8EBED] bg-white px-4 py-3 text-[12px] leading-relaxed text-[#4E5968]">
            {RESULT_VIEW.readBeforePublish}{" "}
            {draft._meta?.improvementSuggestions?.[0] ||
              draft._meta?.qualityHint}
          </p>
        )
      )}

      {simWarn && (simpleMode || !showExpertPanels) ? (
        <div
          className="rounded-xl border border-[#FFE0B2] bg-[#FFF8E6] px-4 py-3 text-[12px] font-medium leading-relaxed text-[#E67700]"
          role="status"
        >
          {simWarn}
        </div>
      ) : null}

      {!mobileSimple ? (
        <p className={VISION_EYEBROW}>{RESULT_VIEW.sectionLabel}</p>
      ) : null}
      {!isBriefOnly && !localPreview ? (
        <DeliveryTrustBadge pack={draft} channel="blog" className="mb-3" compact={mobileSimple} />
      ) : null}
      {!isBriefOnly && draft._meta?.deliveryValueExposure ? (
        <DeliveryValueBlocks
          exposure={draft._meta.deliveryValueExposure}
          compact={mobileSimple}
        />
      ) : null}
      {onRegenerate && !isBriefOnly ? (
        <RegenTonePanel
          variant="blog"
          className="mb-3 md:mb-4"
          toneRequest={toneRequestDraft}
          onToneRequestChange={handleToneDraftChange}
          onRegenerate={onRegenerate}
          busy={regenerateBusy}
          brandHabitsLine={brandHabitsLine}
          rewriteCount={draft._meta?.rewriteCount || 0}
          mobile={mobileSimple}
          compact={mobileSimple}
          showBrandHabits={mobileSimple}
        />
      ) : null}
      <ResultCopyHero
        title={
          mobileSimple
            ? RESULT_VIEW.copyBlockTitleMobile
            : RESULT_VIEW.copyBlockTitle
        }
        statusLabel={!isBriefOnly ? publishReadiness.label : null}
        statusTone={
          !isBriefOnly
            ? publishReadiness.status === "ready"
              ? "ready"
              : publishReadiness.status === "polishing"
                ? "polishing"
                : "neutral"
            : "neutral"
        }
        metaLine={copyMetaLine}
        hint={localPreview ? "게시 전에 매장 정보와 조건을 확인하세요." : copyHintLine}
        actions={
          <>
            <FullCopyButton
              text={copyText}
              label={localPreview ? "예시 초안 복사" : copyButtonLabel}
              onCopy={() => onCopy?.(copyText)}
            />
            {!isBriefOnly && goPlan ? (
              <ResultCopyGhostButton onClick={goPlan}>
                운영 계획 보기
              </ResultCopyGhostButton>
            ) : null}
            {!isBriefOnly && !localPreview && userId && contentItemId ? (
              <ResultCopyGhostButton
                onClick={markPublished}
                disabled={publishedMarked}
              >
                {publishedMarked ? "발행 완료 기록됨" : "네이버에 올렸어요"}
              </ResultCopyGhostButton>
            ) : null}
          </>
        }
        footer={
          <label className="mt-3 flex items-center gap-2 text-[12px] text-[var(--vision-muted)]">
            <input
              type="checkbox"
              checked={showSubheadings}
              onChange={(e) => {
                const on = e.target.checked;
                setShowSubheadings(on);
                const nextMeta = {
                  ...draft._meta,
                  includeSubheadings: on,
                };
                patch({
                  _meta: nextMeta,
                  fullCopyText: formatBlogFullCopy(
                    { ...draft, _meta: nextMeta },
                    { includeSubheadings: on }
                  ),
                });
              }}
            />
            소제목·문단 구분 포함 (권장)
          </label>
        }
      >
        <pre
          className={`mt-3 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--vision-line)] bg-[var(--vision-paper)] px-3 py-3 font-sans text-[14px] leading-relaxed text-[var(--vision-ink)] ${
            mobileSimple
              ? "max-h-[min(58dvh,520px)] text-[14px] leading-[1.65]"
              : conciseView
                ? "max-h-[min(60vh,480px)]"
                : "max-h-[280px]"
          }`}
        >
          {copyText}
        </pre>
      </ResultCopyHero>

      {!isBriefOnly ? (
        <div className="mt-3 space-y-2 md:mt-4">
          <BriclogStrengthChips
            draft={draft}
            blogInput={blogInput}
            hasPlace={hasPlace}
            hasInsta={hasInsta}
          />
          {draft._meta?.researchFactUtilization?.total > 0 ? (
            <p className="text-[11px] leading-relaxed text-[#8B95A1]">
              조사 {draft._meta.researchFactUtilization.total}건 중{" "}
              {draft._meta.researchFactUtilization.anchored}건이 본문에 녹았어요.
              {!draft._meta.researchFactUtilization.ok
                ? " 위 「다시 받기」나 아래 피드백으로 보강할 수 있어요."
                : null}
            </p>
          ) : null}
          {!mobileSimple ? (
            <BrandHabitStrip
              className="mt-1"
              dnaLabels={draft._meta?.deliveryValueExposure?.dna || null}
            />
          ) : null}
        </div>
      ) : null}

      {!isBriefOnly ? (
        <ContentOperatingPlanPanel
          blogInput={blogInput}
          meta={draft._meta}
          phase="after"
          hasPlace={hasPlace}
          hasInsta={hasInsta}
          blogTopic={blogTitle}
          onChannelAction={
            typeof onNavigate === "function"
              ? (channel) => {
                  if (channel === "place") onNavigate("place");
                  else if (channel === "instagram" || channel === "insta")
                    onNavigate("insta");
                }
              : undefined
          }
        />
      ) : null}

      {!isBriefOnly ? (
        <MobileSecondaryAccordion
          title="섹션별 보기 · 수정"
          collapsed={!sectionsOpen}
          className="rounded-xl border border-[#E8EBED] bg-white"
        >
          <div className="space-y-3 border-t border-[#E8EBED] px-4 pb-4 pt-3">
            {(draft.sections || []).map((section, idx) => (
              <div key={idx} className="space-y-2">
                <EditableField
                  label={`소제목 ${idx + 1}`}
                  value={section.heading}
                  rows={1}
                  onChange={(v) => updateSection(idx, "heading", v)}
                  onDelete={
                    (draft.sections?.length || 0) > 3
                      ? () => removeSection(idx)
                      : undefined
                  }
                />
                <EditableField
                  label="본문"
                  value={section.body}
                  rows={6}
                  hint="문단·줄바꿈 유지"
                  onChange={(v) => updateSection(idx, "body", v)}
                />
              </div>
            ))}

            <EditableField
              label="마무리"
              value={draft.conclusion}
              rows={4}
              onChange={(v) => patch({ conclusion: v })}
            />
          </div>
        </MobileSecondaryAccordion>
      ) : null}

      {userId || onRewrite ? (
        <ContentFeedbackPanel
          key={`fb-${blogRevealKey}-${feedbackRound}`}
          contentItemId={contentItemId}
          brandId={brandId}
          channel="blog"
          blogInput={blogInput}
          feedbackRound={feedbackRound}
          suggestionHints={feedbackSuggestionHints}
          compact={mobileSimple}
          onReflect={onRewrite ? handleFeedbackReflect : undefined}
          onToast={onToast}
        />
      ) : null}

      {(simpleMode || mobileView) && (
        <button
          type="button"
          onClick={() => setExpertOpen((o) => !o)}
          className={`${VISION_GHOST_BTN} flex min-h-[44px] w-full !text-[13px]`}
        >
          {expertOpen
            ? "간단히 보기"
            : mobileView
              ? "제목·수정"
              : "더 보기 — 제목·수정"}
        </button>
      )}

      {showExpertPanels && (
      <MobileSecondaryAccordion
        title="제목 · 수정 · 피드백"
        collapsed={conciseView}
      >
        <HumanEditBar
          onSave={() => {
            onSave?.(draft);
            setSavedFlash(true);
          }}
          saved={savedFlash || draft._edited}
          similarity={similarity || draft._meta?.similarity}
        />

        {titleOptions.length > 0 && (
          <div className="rounded-xl border border-[#E8EBED] bg-[#F9FAFB] p-4">
            <p className="text-[12px] font-bold text-[#4E5968]">추천 제목</p>
            <ul className="mt-2 space-y-1.5">
              {titleOptions.slice(0, 4).map((t) => (
                <li key={t}>
                  <button
                    type="button"
                    className="w-full rounded-lg px-2 py-1.5 text-left text-[13px] text-[#191F28] hover:bg-white"
                    onClick={() =>
                      patch({
                        representativeTitle: t,
                        title: t,
                      })
                    }
                  >
                    {t}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <EditableField
          label="대표 제목"
          value={draft.representativeTitle || draft.title}
          rows={2}
          onChange={(v) => patch({ representativeTitle: v, title: v })}
        />

        <p className="text-[12px] text-[#8B95A1]">네이버 블로그 · 읽고 고치기</p>

        <VerificationStatus
          verification={draft.qualityReport?.verification}
          factCheck={draft.qualityReport?.factCheck}
        />

        {mobileSimple ? (
          <p className="text-[11px] leading-relaxed text-[var(--vision-muted)]">
            브릭로그는 「왜」부터 풀어 쓰고, 피드백·브랜드 습관이 다음 글에 이어집니다.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <div
            className={`rounded-xl px-3 py-2 text-[11px] font-semibold ${
              meetsMin
                ? `${VISION_STATUS_OK} text-[var(--vision-accent)]`
                : `${VISION_STATUS_WARN} text-[#E67700]`
            }`}
          >
            본문 {charCount.toLocaleString()}자
            {!meetsMin &&
              ` · 권장 ${lengthTier.target.toLocaleString()}자 (${lengthTier.min.toLocaleString()}자+)`}
          </div>
          {!localPreview && showQualityBadge && typeof qualityScore === "number" && (
            <div
              className={`rounded-xl px-3 py-2 text-[11px] font-semibold ${
                draftQualityReady
                  ? `${VISION_STATUS_OK} text-[var(--vision-accent)]`
                  : `${VISION_STATUS_WARN} text-[#E67700]`
              }`}
              title={publishReadiness.hint}
            >
              {draft._meta?.outputWithheld
                ? CUSTOMER_DRAFT_REVIEW
                : draftQualityReady
                  ? CUSTOMER_DRAFT_READY
                  : CUSTOMER_DRAFT_REVIEW}
            </div>
          )}
          {draft._meta?.contentPersonaLabel && (
            <div className={`${VISION_WORKSPACE_PANEL} px-3 py-2 text-[11px] text-[var(--vision-muted)]`}>
              관점 · {draft._meta.contentPersonaLabel}
              {draft._meta.contentPersonaSource === "auto" && (
                <span className="text-[var(--vision-accent)]"> (자동)</span>
              )}
            </div>
          )}
        </div>

        {isStudio && expertOpen ? (
          <CoreQualityMetaPanel meta={draft._meta} />
        ) : null}

        {editorReport && (
          <EditorAIReport
            report={editorReport}
            channel="blog"
            compare={editorCompare}
            onImprove={onEditorImprove}
            improving={editorImproving}
          />
        )}

        {contentItemId && isPaid && (
          <PerformanceInputPanel contentItemId={contentItemId} />
        )}

        {onRewrite && (
          <RewriteFeedbackPanel
            channel="blog"
            content={draft}
            contentId={`blog-${brandId || "x"}-${draft.representativeTitle || "draft"}`}
            userId={userId}
            brandId={brandId}
            onRewrite={(text, scope) =>
              onRewrite(text, scope, { source: "feedback" })
            }
            onApplyVersion={(pack) => {
              setDraft(pack);
              onChange?.(pack);
            }}
          />
        )}
      </MobileSecondaryAccordion>
      )}
    </div>
  );
}
