"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import {
  PUBLIC_TEST_HERO,
  PUBLIC_TEST_SIGNUP_UNLOCKS,
} from "@/lib/brand/copy";
import {
  PUBLIC_TEST_QUOTA_EXCEEDED,
  PUBLIC_TEST_QUOTA_SIGNUP_HEADLINE,
  PUBLIC_TEST_SAMPLE_BADGE,
  PUBLIC_TEST_CHANNEL_HEADLINE,
} from "@/lib/publicTest/publicTestConfig";
import {
  getNextPublicTestSampleIndex,
} from "@/lib/publicTest/pickPublicTestSample";
import { getPublicTestSampleByIndex, PUBLIC_TEST_SAMPLES } from "@/lib/publicTest/publicTestSamples";
import {
  resolvePublicTestFormPrefill,
} from "@/lib/publicTest/resolvePublicTestFormPrefill";
import { clearPublicTestFormCache, savePublicTestFormCache } from "@/lib/publicTest/publicTestFormCache";
import {
  bumpLocalPublicTestQuota,
  getLocalPublicTestQuota,
  getPublicTestSessionId,
  stashPublicTestDraftForSignup,
} from "@/lib/publicTest/publicTestQuotaClient";
import {
  VISION_CTA_ACCENT,
  VISION_EYEBROW,
  VISION_INPUT,
  VISION_PANEL,
  VISION_SECTION,
  VISION_STATUS_NEUTRAL,
} from "@/lib/landing/vision2030Styles";
import PublicTestContextScore from "@/components/landing/public-test/PublicTestContextScore";
import PublicTestReflectionChips from "@/components/landing/public-test/PublicTestReflectionChips";
import PublicTestLoadingProgress from "@/components/landing/public-test/PublicTestLoadingProgress";
import {
  SampleInstaPreview,
  SamplePlacePreview,
} from "@/components/landing/SamplePreviewBlocks";
import PublicTestSignupStickyBar from "@/components/landing/public-test/PublicTestSignupStickyBar";
import { recordSignupIntent } from "@/lib/analytics/signupIntent";

function QuotaSignupPanel({ onSignup }) {
  return (
    <div className={`${VISION_STATUS_NEUTRAL} mt-5 space-y-3 px-4 py-4`}>
      <p className="text-[14px] font-semibold text-[var(--vision-ink)]">
        {PUBLIC_TEST_QUOTA_SIGNUP_HEADLINE}
      </p>
      <p className="text-[12px] leading-relaxed text-[var(--vision-muted)]">
        가상 예시는 계속 볼 수 있습니다. 가입하면 작업실에서 안내글을 검수하거나 새 초안을 만들 수 있습니다.
      </p>
      <ul className="space-y-1.5 text-[12px] text-[var(--vision-muted)]">
        {PUBLIC_TEST_SIGNUP_UNLOCKS.slice(0, 3).map((item) => (
          <li key={item} className="flex gap-2">
            <span className="text-[var(--vision-accent)]" aria-hidden>
              ✓
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onSignup}
        className={`${VISION_CTA_ACCENT} w-full min-h-[48px]`}
      >
        <span>무료로 작업실 시작하기</span>
      </button>
    </div>
  );
}

export default function PublicBrandTestSection({ onSignup, onPreviewActiveChange }) {
  const [brandName, setBrandName] = useState("");
  const [region, setRegion] = useState("");
  const [topic, setTopic] = useState("");
  const [loading, setLoading] = useState(false);
  const [stepLabel, setStepLabel] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [quota, setQuota] = useState({ remaining: 3, used: 0 });
  const [sampleIdx, setSampleIdx] = useState(0);
  const [sampleReady, setSampleReady] = useState(false);
  const [prefillSource, setPrefillSource] = useState("rotation");
  const [channelTab, setChannelTab] = useState("blog");
  const activeSample = getPublicTestSampleByIndex(sampleIdx);
  const isExample = PUBLIC_TEST_SAMPLES.some((s) =>
    s.brandName === brandName.trim() && s.region === region.trim() && s.topic === topic.trim()
  );
  const bannerValues = { brandName, region, topic };
  const loadingMessage = isExample ? "가상 브랜드 예시를 불러옵니다." : "입력하신 조건에 맞춰 초안을 작성하고 있습니다.";
  const changeField = (setter) => (event) => {
    setResult(null);
    setError(null);
    setPrefillSource("manual");
    setter(event.target.value);
  };

  const applySampleToForm = useCallback((sample) => {
    if (!sample?.brandName) return;
    setBrandName(sample.brandName);
    setRegion(sample.region);
    setTopic(sample.topic);
  }, []);

  useLayoutEffect(() => {
    const prefill = resolvePublicTestFormPrefill();
    setSampleIdx(prefill.index ?? 0);
    setBrandName(prefill.brandName);
    setRegion(prefill.region);
    setTopic(prefill.topic);
    setPrefillSource(prefill.source);
    setSampleReady(true);
  }, []);

  useEffect(() => {
    if (result?.preview) setChannelTab("blog");
  }, [result]);

  useEffect(() => {
    onPreviewActiveChange?.(Boolean(result?.preview));
  }, [result?.preview, onPreviewActiveChange]);

  useEffect(() => {
    if (!sampleReady) return;
    const timer = window.setTimeout(() => {
      savePublicTestFormCache({
        brandName,
        region,
        topic,
        sampleId: activeSample?.id,
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [brandName, region, topic, sampleReady, activeSample?.id]);

  const clearInputs = () => {
    if (loading) return;
    clearPublicTestFormCache({ includeSignup: true });
    setBrandName("");
    setRegion("");
    setTopic("");
    setPrefillSource("cleared");
    setResult(null);
    setError(null);
    setChannelTab("blog");
  };

  const cycleSample = () => {
    setSampleIdx((idx) => {
      const next = getNextPublicTestSampleIndex(idx);
      const sample = getPublicTestSampleByIndex(next);
      applySampleToForm(sample);
      savePublicTestFormCache({
        brandName: sample.brandName,
        region: sample.region,
        topic: sample.topic,
        sampleId: sample.id,
      });
      setPrefillSource("rotation");
      return next;
    });
    setError(null);
    setResult(null);
  };

  const refreshQuota = useCallback(async () => {
    const local = getLocalPublicTestQuota();
    setQuota((q) => ({ ...q, ...local }));
    try {
      const sessionId = getPublicTestSessionId();
      const res = await fetch(
        `/api/public/brand-test?sessionId=${encodeURIComponent(sessionId)}`
      );
      const data = await res.json();
      if (data?.remaining != null) {
        setQuota({
          remaining: data.remaining,
          used: data.used ?? 0,
        });
      }
    } catch {
      /* local only */
    }
  }, []);

  useEffect(() => {
    refreshQuota();
  }, [refreshQuota]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setStepLabel(loadingMessage);

    try {
      const sessionId = getPublicTestSessionId();
      const res = await fetch("/api/public/brand-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandName: brandName.trim(),
          region: region.trim(),
          topic: topic.trim(),
          sampleId: activeSample?.id,
          sessionId,
        }),
      });
      const data = await res.json();

      if (data.quota) {
        setQuota({
          remaining: data.quota.remaining ?? 0,
          used: data.quota.used ?? 0,
        });
      }

      if (!data.ok) {
        if (data.quotaExceeded) {
          setError(PUBLIC_TEST_QUOTA_EXCEEDED);
        } else {
          setError(data.userMessage || "다시 시도해 주세요.");
        }
        return;
      }

      if (data.llmGenerated === true) {
        bumpLocalPublicTestQuota();
        stashPublicTestDraftForSignup({ brandName, region, topic });
      }
      savePublicTestFormCache({
        brandName,
        region,
        topic,
        sampleId: activeSample?.id,
      });
      setResult(data);
    } catch {
      setError("잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
      setStepLabel("");
    }
  };

  const signup = (source = "public_test") => {
    if (!isExample && brandName.trim() && region.trim() && topic.trim()) {
      stashPublicTestDraftForSignup({ brandName, region, topic });
    }
    recordSignupIntent(source);
    onSignup?.("signup");
  };

  const quotaExhausted = !isExample && (quota.remaining <= 0 || error === PUBLIC_TEST_QUOTA_EXCEEDED);

  const previewChannelReady = result?.preview
    ? {
        blog: true,
        place: Boolean(result.preview.place),
        insta: Boolean(result.preview.insta),
      }
    : {};

  const channelTabs = result?.preview
    ? [
        { id: "blog", label: "이야기", ready: true },
        {
          id: "place",
          label: "플레이스",
          ready: Boolean(result.preview.place),
        },
        {
          id: "insta",
          label: "인스타",
          ready: Boolean(result.preview.insta),
        },
      ]
    : [];

  return (
    <>
    <section
      id="public-brand-test"
      className={`${VISION_SECTION} scroll-mt-24 px-5 py-16 md:px-8 md:py-24 ${
        result?.preview ? "pb-32 sm:pb-36" : ""
      }`}
    >
      <div
        id="landing-sample-panel"
        className="mx-auto mb-8 max-w-6xl scroll-mt-24"
        data-briclog-anchor="sample"
      >
        <p className="text-[12px] font-medium tracking-[-0.01em] text-[#5F6B66]">
          샘플
        </p>
        <p className="mt-2 text-[15px] text-[#5F6B66]">
          직접 입력한 조건으로 AI 초안을 만들거나 가상 브랜드의 완성 예시를 살펴보세요.
        </p>
      </div>
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-2 lg:items-start lg:gap-16">
        <div className="max-w-lg">
          <p className={VISION_EYEBROW}>샘플 체험</p>
          <h2 className="mt-4 text-[clamp(1.75rem,4vw,2.25rem)] font-semibold leading-[1.12] tracking-tight text-[var(--vision-ink)]">
            {PUBLIC_TEST_HERO.headline}
            <span className="block text-[var(--vision-muted)]">
              AI 초안 미리보기
            </span>
          </h2>
          <p className="mt-5 text-[17px] leading-relaxed text-[var(--vision-muted)]">
            블로그 글과 플레이스 공지, 인스타 캡션에 쓸 문장을 미리 살펴보세요.
          </p>
          <p className="mt-6 hidden text-[14px] leading-relaxed text-[var(--vision-muted)]/80 md:block">
            가입 후에는 작업실에서 새 초안을 만들고 기존 공지와 운영 기준을 대조할 수 있습니다.
          </p>
          {quota.remaining > 0 ? (
            <p className="mt-4 text-[13px] text-[var(--vision-muted)]">
              오늘 남은 맞춤 생성 {quota.remaining}회 · 가상 예시는 횟수 차감 없음
            </p>
          ) : null}
        </div>

        <div className="w-full max-w-xl justify-self-center lg:justify-self-end">
          {sampleReady && (brandName || region || topic) ? (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <p className="flex-1 rounded-xl border border-[var(--vision-line)] bg-[var(--vision-panel-bg)] px-3 py-2.5 text-[13px] text-[var(--vision-muted)]">
                <span className="font-semibold text-[var(--vision-ink)]">
                  {bannerValues.brandName}
                </span>
                <span className="text-[var(--vision-muted)]"> · </span>
                {bannerValues.region}
                <span className="text-[var(--vision-muted)]"> · </span>
                {bannerValues.topic}
              </p>
              <span className="shrink-0 rounded-full border border-[var(--vision-accent-ring,rgba(3,199,90,0.25))] bg-[var(--vision-accent-soft,rgba(3,199,90,0.12))] px-3 py-1.5 text-[11px] font-bold text-[var(--vision-accent)]">
                {isExample ? PUBLIC_TEST_SAMPLE_BADGE : prefillSource === "query" ? "트렌드에서 가져옴" : "맞춤 생성"}
              </span>
            </div>
          ) : null}
          {sampleReady ? (
            <div className="mb-3 flex items-center justify-end gap-2">
              <p className="hidden flex-1 text-[11px] text-[var(--vision-muted)] sm:block">
                {prefillSource === "query"
                  ? "트렌드 화면에서 고른 주제를 폼에 먼저 넣어 두었어요"
                  : prefillSource === "cache"
                  ? "현재 탭에 임시 보관한 입력을 불러왔어요"
                  : isExample ? "아래 입력을 바꾸면 내 매장의 초안을 만들 수 있어요." : "가격이나 결제 방식 등 확정된 조건을 주제에 넣어 주세요."}
              </p>
              <button
                type="button"
                onClick={clearInputs}
                disabled={loading || !(brandName || region || topic)}
                className="min-h-[44px] shrink-0 px-1 text-[12px] font-semibold text-[var(--vision-muted)] hover:underline disabled:opacity-50"
              >
                현재 탭 입력 지우기
              </button>
              <button
                type="button"
                onClick={cycleSample}
                disabled={loading}
                className="shrink-0 text-[12px] font-semibold text-[var(--vision-accent)] hover:underline disabled:opacity-50"
              >
                다른 예시 보기
              </button>
            </div>
          ) : null}
          <form
            onSubmit={handleSubmit}
            data-briclog-public-test-form-ready={sampleReady ? "1" : undefined}
            className={`${VISION_PANEL} p-6 md:p-7`}
          >
            <label className="block">
              <span className="text-[12px] font-medium tracking-[-0.01em] text-[var(--vision-muted)]">
                브랜드명
              </span>
              <input
                required
                value={brandName}
                disabled={loading}
                onChange={changeField(setBrandName)}
                placeholder={activeSample.brandName}
                className={VISION_INPUT}
              />
            </label>
            <label className="mt-5 block">
              <span className="text-[12px] font-medium tracking-[-0.01em] text-[var(--vision-muted)]">
                지역
              </span>
              <input
                required
                value={region}
                disabled={loading}
                onChange={changeField(setRegion)}
                placeholder={activeSample.region}
                className={VISION_INPUT}
              />
            </label>
            <label className="mt-5 block">
              <span className="text-[12px] font-medium tracking-[-0.01em] text-[var(--vision-muted)]">
                오늘의 주제
              </span>
              <input
                required
                value={topic}
                disabled={loading}
                onChange={changeField(setTopic)}
                placeholder={activeSample.topic}
                className={VISION_INPUT}
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--vision-muted)]">
                확정한 가격이나 예약 조건을 함께 적으면 더 구체적인 초안을 만들 수 있습니다.
              </p>
            </label>

            <p className="mt-4 text-[12px] leading-relaxed text-[var(--vision-muted)]">
              입력은 현재 탭에 임시 보관됩니다. 맞춤 생성 시 입력을 AI에 보내며, 생성에 성공하면 브랜드명·지역·주제와 접속 정보가 서버에 기록됩니다.
              개인정보나 비밀정보는 입력하지 마세요.{" "}
              <a className="underline" href="/privacy" target="_blank" rel="noopener noreferrer">개인정보처리방침</a>
            </p>
            {prefillSource === "cleared" && (
              <p role="status" className="mt-2 text-[12px] text-[var(--vision-muted)]">
                현재 탭의 입력을 지웠습니다. 서버 기록과 무료 횟수는 그대로입니다.
              </p>
            )}

            {error && error !== PUBLIC_TEST_QUOTA_EXCEEDED ? (
              <div role="alert" className={`${VISION_STATUS_NEUTRAL} mt-4 space-y-3 px-4 py-3`}>
                <div className="space-y-1.5 text-[13px] font-medium text-[var(--vision-muted)]">
                  {error.split("\n").map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
                <p className="text-[12px] leading-relaxed text-[var(--vision-muted)]">
                  입력 내용은 그대로 남아 있습니다. 조건을 수정하거나 다시 시도해 주세요.
                </p>
              </div>
            ) : null}

            {error === PUBLIC_TEST_QUOTA_EXCEEDED ? (
              <p className="mt-4 text-[13px] leading-relaxed text-[var(--vision-muted)]">
                {PUBLIC_TEST_QUOTA_EXCEEDED}
              </p>
            ) : null}

            {loading ? (
              <PublicTestLoadingProgress
                active={loading}
                message={stepLabel || loadingMessage}
              />
            ) : (
              <p className="mt-4 text-[12px] text-[var(--vision-muted)]">{isExample ? "미리 준비한 가상 매장 예시입니다. 맞춤 생성 횟수는 그대로 유지됩니다." : "맞춤 초안이 완성되면 오늘의 무료 횟수에서 1회가 차감됩니다."}</p>
            )}

            {quotaExhausted ? (
              <QuotaSignupPanel onSignup={() => signup("public_test_quota")} />
            ) : (
              <button
                type="submit"
                data-briclog-public-test-submit="1"
                disabled={loading}
                className={`${VISION_CTA_ACCENT} mt-6 w-full min-h-[52px] disabled:opacity-50`}
              >
                <span>{error ? "다시 시도하기" : isExample ? "가상 브랜드 예시 보기" : "내 브랜드 AI 초안 만들기"}</span>
              </button>
            )}
          </form>

          {result?.preview ? (
            <div className={`${VISION_PANEL} mt-6`}>
              <div className="border-b border-[var(--vision-line)] px-5 py-4">
                <p
                  className="text-[11px] font-semibold text-[var(--vision-accent)]"
                  data-briclog-public-test-preview="1"
                >
                  {result.instant ? "가상 브랜드 예시 · 미리 작성한 글" : "입력하신 조건으로 생성한 AI 초안"}
                </p>
                <p className="mt-1 text-[12px] text-[var(--vision-muted)]">
                  {PUBLIC_TEST_CHANNEL_HEADLINE}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {channelTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      disabled={!tab.ready}
                      onClick={() => tab.ready && setChannelTab(tab.id)}
                      className={`min-h-[44px] rounded-full px-3 py-2 text-[12px] font-semibold transition ${
                        !tab.ready
                          ? "cursor-not-allowed border border-dashed border-[var(--vision-line)] bg-transparent text-[var(--vision-muted)]/50"
                          : channelTab === tab.id
                            ? "bg-[var(--vision-accent)] text-white"
                            : "bg-[var(--vision-surface)] text-[var(--vision-muted)]"
                      }`}
                    >
                      {tab.label}
                      {tab.ready ? "" : " · 가입 후"}
                    </button>
                  ))}
                </div>
                <h3 className="mt-3 text-[17px] font-bold text-[var(--vision-ink)]">
                  {channelTab === "place"
                    ? result.preview.place?.title || "플레이스 공지"
                    : channelTab === "insta"
                      ? "인스타 캡션"
                      : result.preview.title}
                </h3>
              </div>

              <div className="max-h-[min(72vh,640px)] overflow-y-auto overscroll-y-contain">
              <PublicTestReflectionChips chips={result.metrics?.reflectionChips} />
              <div className="space-y-4 px-5 py-4 text-[14px] leading-relaxed text-[var(--vision-ink)]">
                {channelTab === "place" && result.preview.place ? (
                  <SamplePlacePreview
                    place={{
                      title: result.preview.place.title,
                      short: result.preview.place.short,
                      detail: result.preview.place.detail,
                    }}
                  />
                ) : null}
                {channelTab === "insta" && result.preview.insta ? (
                  <SampleInstaPreview body={result.preview.insta.body} />
                ) : null}
                {channelTab === "blog" ? (
                  <>
                    <p>{result.preview.intro}</p>
                    {result.preview.sections?.map((s) => (
                      <div key={s.heading}>
                        <p className="font-semibold">{s.heading}</p>
                        <p className="mt-1 text-[var(--vision-muted)]">{s.body}</p>
                      </div>
                    ))}
                    <p className="text-[var(--vision-muted)]">{result.preview.conclusion}</p>
                    {result.preview.hashtags?.length ? (
                      <p className="text-[12px] text-[var(--vision-muted)]">
                        {result.preview.hashtags.join(" ")}
                      </p>
                    ) : null}
                  </>
                ) : null}
                {channelTab === "place" && !result.preview.place ? (
                  <p className="text-[13px] text-[var(--vision-muted)]">
                    플레이스 공지는 가입 후 같은 주제로 이어 만들 수 있습니다.
                  </p>
                ) : null}
                {channelTab === "insta" && !result.preview.insta ? (
                  <p className="text-[13px] text-[var(--vision-muted)]">
                    인스타 캡션은 가입 후 같은 주제로 이어 만들 수 있습니다.
                  </p>
                ) : null}
              </div>

              {result.metrics?.contextScore ? (
                <PublicTestContextScore
                  contextScore={result.metrics.contextScore}
                  channelReady={previewChannelReady}
                />
              ) : null}
              </div>

              <div className="relative border-t border-[var(--vision-line)] px-5 py-8">
                <p className="text-center text-[13px] font-semibold text-[var(--vision-ink)]">
                  {result.instant ? "가상 매장 예시입니다. 실제 상호와 조건을 입력하면 맞춤 초안을 만들 수 있습니다." : "미리보기에는 글의 일부만 표시됩니다. 발행 전에 가격과 운영 조건을 확인해 주세요."}
                </p>
                <p className="mt-2 text-center text-[12px] font-medium text-[var(--vision-accent)]">
                  가입 후 작업실에서 할 수 있는 일
                </p>
                <ul className="mx-auto mt-4 max-w-sm space-y-2 text-[13px] text-[var(--vision-muted)]">
                  {PUBLIC_TEST_SIGNUP_UNLOCKS.map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="text-[var(--vision-accent)]" aria-hidden>
                        ✓
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-[var(--vision-line)] px-5 py-4">
                <button
                  type="button"
                  onClick={() => signup("public_test_result")}
                  className={`${VISION_CTA_ACCENT} min-h-[48px] w-full`}
                >
                  <span>무료로 작업실 시작하기</span>
                </button>
                <p className="mt-3 text-center text-[12px] text-[var(--vision-muted)]">
                  {result.instant ? "가상 브랜드 예시는 작업실에 저장되지 않습니다." : "가입 시 같은 탭에서 브랜드명·지역·주제를 다시 사용할 수 있습니다. 초안은 작업실에서 새로 만드세요."}
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
    {result?.preview && !result.instant ? (
      <PublicTestSignupStickyBar
        brandName={brandName}
        tone="result"
        onSignup={() => signup("public_test_sticky")}
      />
    ) : quotaExhausted ? (
      <PublicTestSignupStickyBar
        brandName={brandName}
        tone="quota"
        onSignup={() => signup("public_test_sticky")}
      />
    ) : null}
    </>
  );
}
