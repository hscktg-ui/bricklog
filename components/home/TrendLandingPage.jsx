"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Logo from "@/components/Logo";
import PublicBrandTestSection from "@/components/landing/public-test/PublicBrandTestSection";
import LandingFaqSection from "@/components/landing/LandingFaqSection";
import {
  LANDING_PRIMARY_CTA,
} from "@/lib/brand/copy";
import { BRICLOG_CONTACT_EMAIL } from "@/lib/brand/support";
import { stashLandingCreateIntent } from "@/lib/landing/landingCreateIntent";
import { LIVE_TREND_REFRESH_MS } from "@/lib/trends/liveConfig";
import { TREND_CATEGORY_LABELS, TREND_CATEGORY_ORDER } from "@/lib/trends/seedCatalog";

const READY_SAMPLES = [
  { channel: "네이버 블로그", body: "이번 주말, 딸기 케이크 한 조각\n\n딸기를 얹고 크림은 가볍게 올렸습니다. 천천히 쉬고 싶은 오후라면 따뜻한 커피와 함께 드셔 보세요. 주말에 여유롭게 들르실 분께 추천합니다." },
  { channel: "플레이스", body: "이번 주말 딸기 케이크를 준비합니다. 방문 전에는 매장에 남은 수량을 확인해 주세요." },
  { channel: "인스타", body: "이번 주말엔 딸기 한 조각. 가벼운 크림에 딸기를 올렸어요. 따뜻한 커피와 함께 쉬어 가세요." },
];

function matchesTrend(item, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    item.name,
    item.description,
    item.category,
    ...(item.aliases || []),
    ...(item.keywords || []),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

const WEEKLY_SOURCE_LABELS = {
  huggingface: "Hugging Face", official: "공식 채널", news: "뉴스 RSS",
  github: "GitHub", youtube: "YouTube", reddit: "Reddit", producthunt: "Product Hunt",
};
function formatWeeklyDate(value, includeTime = false) {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}),
  }).format(date);
}
function WeeklyRow({ item }) {
  return (
    <li className="border-b border-[#DCEBE1] last:border-b-0">
      <Link href={"/trend/" + item.slug} className="grid min-h-[56px] grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 px-4 py-3 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#087B42] sm:gap-4 sm:px-6">
        <span className="text-center text-[17px] font-semibold tabular-nums text-[#0F6B3A]"><span className="sr-only">순위 </span>{item.rank}</span>
        <span className="min-w-0">
          <span className="block break-words text-[15px] font-semibold text-[#111111]">{item.name}</span>
          <span className="block truncate text-[12px] text-[#4F5A56]">{item.categoryLabel} · {item.description}</span>
        </span>
        <span className="shrink-0 text-[12px] font-semibold text-[#0F6B3A]">{item.observationDays}회 <span aria-hidden="true">↗</span></span>
      </Link>
    </li>
  );
}

function resolveFreshnessBadge(catalogState) {
  if (catalogState?.mode === "sample" || catalogState?.live?.freshnessState === "sample") {
    return {
      tone: "sample",
      strong: "SAMPLE",
      detail: catalogState?.note || "예시 데이터 · 실시간 변동 아님",
    };
  }
  if (catalogState?.live?.freshnessState === "missing" || !catalogState?.items?.length) {
    return {
      tone: "fail",
      strong: "수집 실패·대기",
      detail:
        catalogState?.note ||
        catalogState?.live?.freshnessLabel ||
        "검증된 수집 데이터가 없어 순위를 확정하지 않습니다",
    };
  }
  if (catalogState?.live?.isLive) {
    return {
      tone: "ok",
      strong: "수집 성공",
      detail: [
        catalogState?.live?.updatedLabel,
        catalogState?.live?.freshnessLabel,
        catalogState?.note,
      ]
        .filter(Boolean)
        .join(" · "),
    };
  }
  return {
    tone: "warn",
    strong: catalogState?.live?.liveLabel || "수집 지연",
    detail: [
      catalogState?.live?.updatedLabel,
      catalogState?.live?.freshnessLabel,
      catalogState?.note,
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

export default function TrendLandingPage({
  trendCatalog,
  initialQuery = "",
  initialCategory = "all",
  onAuthOpen,
  onStart,
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const [catalogState, setCatalogState] = useState(trendCatalog);
  const [sampleIndex, setSampleIndex] = useState(0);
  const [copyStatus, setCopyStatus] = useState(null);
  const visibleCopyStatus = copyStatus?.index === sampleIndex
    ? copyStatus.message
    : "";

  async function copyReadySample() {
    // A prewritten example is not an activated customer's first generated copy.
    // It deliberately does not touch account, trial quota, analytics, or app state.
    const index = sampleIndex;
    try {
      await navigator.clipboard.writeText(READY_SAMPLES[index].body);
      setCopyStatus({ index, message: "예시 문장을 복사했습니다." });
    } catch {
      setCopyStatus({ index, message: "자동 복사가 되지 않았습니다. 예시 문장을 선택해 복사해 주세요." });
    }
  }

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch("/api/trends/catalog", { cache: "no-store" });
        const data = await res.json();
        if (!cancelled && data?.catalog?.updatedAt) {
          setCatalogState(data.catalog);
        }
      } catch {
        /* ignore */
      }
    };
    const id = window.setInterval(refresh, LIVE_TREND_REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  const items = useMemo(() => catalogState?.items || [], [catalogState]);
  const weekly = catalogState?.weekly;
  const weeklyReady = weekly?.status === "ready" && weekly.entries.length > 0;
  const weeklyPeriod = weekly?.start && weekly?.end
    ? formatWeeklyDate(weekly.start) + " ~ " + formatWeeklyDate(new Date(Date.parse(weekly.end) - 1).toISOString())
    : "직전 완료 주";
  const freshnessBadge = resolveFreshnessBadge(catalogState);

  const browseItems = useMemo(() => items
    .filter((item) => activeCategory === "all" || item.category === activeCategory)
    .sort((a, b) => a.name.localeCompare(b.name)), [items, activeCategory]);
  const suggestions = useMemo(
    () => query.trim() ? browseItems.filter((item) => matchesTrend(item, query)).slice(0, 5) : [],
    [browseItems, query],
  );

  const exactMatch = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return (
      browseItems.find((item) => item.slug === q) ||
      browseItems.find((item) => item.name.toLowerCase() === q) ||
      browseItems.find((item) => (item.aliases || []).some((alias) => alias.toLowerCase() === q)) ||
      null
    );
  }, [browseItems, query]);

  const scrollTo = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    const target = exactMatch || suggestions[0];
    if (target) {
      router.push(`/trend/${target.slug}`);
      return;
    }
    const params = new URLSearchParams();
    params.set("q", trimmed);
    if (activeCategory !== "all") params.set("category", activeCategory);
    router.push(`/?${params.toString()}#trend-search`);
  };

  const openSignup = () => {
    if (query.trim()) {
      stashLandingCreateIntent({ create: "blog", topic: query.trim() });
    }
    onStart?.();
  };
  const openLogin = () => {
    if (query.trim()) {
      stashLandingCreateIntent({ create: "blog", topic: query.trim() });
    }
    onAuthOpen?.("login", "trend_home");
  };
  const trendRequestHref = `mailto:${BRICLOG_CONTACT_EMAIL}?subject=${encodeURIComponent(
    "BRICLOG Trend 등록 요청"
  )}&body=${encodeURIComponent(query.trim())}`;
  const createFromQueryHref = query.trim()
    ? `/?${new URLSearchParams({
        create: "blog",
        topic: query.trim(),
        trendContext: query.trim(),
      }).toString()}#public-brand-test`
    : "/#public-brand-test";

  return (
    <div className="briclog-vision-page min-h-screen bg-[var(--vision-paper,#FCFCFA)] text-[var(--vision-ink,#111111)]">
      <header className="sticky top-0 z-30 border-b border-[var(--vision-line,#E7ECE8)]/80 bg-[var(--vision-paper,#FCFCFA)]/94 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-6">
          <Logo showIcon wordmark="BRICLOG" iconSize={28} className="items-center" onClick={() => scrollTo("landing-hero")} />
          <nav className="hidden items-center gap-5 text-[13px] font-medium text-[#5F6B66] md:flex">
            <button type="button" onClick={() => scrollTo("public-brand-test")} className="hover:text-[#111111]">
              샘플
            </button>
            <button type="button" onClick={() => scrollTo("create-with-briclog")} className="hover:text-[#111111]">
              기능
            </button>
            <button type="button" onClick={() => scrollTo("trend-list")} className="hover:text-[#111111]">
              AI 트렌드
            </button>
            <button type="button" onClick={() => scrollTo("landing-faq")} className="hover:text-[#111111]">
              FAQ
            </button>
            <Link href="/guides" className="hover:text-[#111111]">
              가이드
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openLogin}
              className="inline-flex min-h-[40px] items-center rounded-full px-3 text-[13px] font-semibold text-[#4F5A56] hover:text-[#111111]"
            >
              로그인
            </button>
            <button
              type="button"
              onClick={() => scrollTo("public-brand-test")}
              data-briclog-cta="start"
              className="inline-flex min-h-[42px] items-center rounded-full bg-[#111111] px-4 text-[13px] font-semibold text-white hover:opacity-92"
            >
              {LANDING_PRIMARY_CTA}
            </button>
          </div>
        </div>
      </header>

      <main id="landing-main">
        <section id="landing-hero" className="px-4 pb-8 pt-8 md:px-6 md:pb-12 md:pt-12">
          <div className="mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-center lg:gap-12">
            <div>
              <p className="text-[12px] font-semibold tracking-[0.14em] text-[#087B42]">BRICLOG WEEKLY</p>
              <h1 className="mt-3 break-keep text-[clamp(2.2rem,6vw,4.35rem)] font-semibold leading-[1.04] tracking-[-0.065em] text-[#111111]">주간 AI 랭킹</h1>
              <p className="mt-4 max-w-sm break-keep text-[15px] leading-[1.65] text-[#4F5A56]">어떤 AI가 자주 관측됐을까요? 순위에서 쓰임새와 브릭로그의 관점을 읽어 보세요.</p>
              <div className="mt-5 flex flex-wrap gap-2">
                <a href="#trend-list" className="inline-flex min-h-[44px] items-center rounded-full bg-[#111111] px-4 text-[13px] font-semibold text-white">{weeklyReady ? "전체 순위 보기" : "집계 기준 보기"}</a>
                <a href="#public-brand-test" data-briclog-cta="start" className="inline-flex min-h-[44px] items-center rounded-full border border-[#DCE3DF] bg-white px-4 text-[13px] font-semibold text-[#111111] hover:border-[#111111]">내 브랜드 글 만들기</a>
              </div>
            </div>
            <article aria-label="지난주 AI 랭킹 요약" className="min-w-0 overflow-hidden rounded-[28px] border border-[#CDEDD9] bg-[#F3FBF6]">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#CDEDD9] px-4 py-3 sm:px-6">
                <h2 className="text-[13px] font-semibold text-[#0F6B3A]">{weeklyReady ? "지난주 상위 도구" : "지난주 집계 상태"}</h2>
                <p className="text-[12px] font-medium text-[#4F5A56]">{weeklyPeriod}</p>
              </div>
              {weeklyReady ? (
                <ol>{weekly.entries.slice(0, 3).map((item) => <WeeklyRow key={item.slug} item={item} />)}</ol>
              ) : (
                <div className="px-4 py-5 sm:px-6">
                  <p className="font-semibold text-[#111111]">{weekly?.status === "empty" ? "표시할 관측이 없습니다" : "지난주 순위를 아직 확인하지 못했습니다"}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-[#4F5A56]">예시 점수나 이전 순위로 대신 표시하지 않습니다.</p>
                  <a href="#trend-search" className="mt-2 inline-flex min-h-[44px] items-center text-[13px] font-semibold text-[#0F6B3A] underline underline-offset-4">AI 도구 찾아보기</a>
                </div>
              )}
            </article>
          </div>
        </section>

        <section id="landing-quick-sample" aria-label="브랜드 콘텐츠 체험" className="scroll-mt-20 border-t border-[#E7ECE8] px-4 py-9 md:px-6 md:py-12">
          <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-2 lg:items-center lg:gap-12">
            <div>
              <p className="text-[12px] font-medium tracking-[0.08em] text-[#5F6B66]">BRICLOG · 브랜드 콘텐츠 AI</p>
              <h1 className="mt-4 break-keep text-[clamp(2.05rem,5vw,3.5rem)] leading-[1.14] text-[#111111]">
                <span className="block font-semibold">한 가지 매장 소식,</span>
                <span className="block font-normal text-[#2C3531]">세 채널의 글로.</span>
              </h1>
              <p className="mt-5 max-w-xl break-keep text-[16px] leading-[1.75] text-[#5F6B66] md:text-[18px]">
                브랜드명·지역·주제를 넣어 네이버 블로그, 스마트플레이스, 인스타그램 초안을 미리 보세요.
                내 브랜드의 전체 초안은 가입 후 작업실에서 확인하고 복사할 수 있습니다.
              </p>
              <a
                href="#public-brand-test"
                onClick={(event) => {
                  event.preventDefault();
                  scrollTo("public-brand-test");
                }}
                data-briclog-cta="start"
                className="mt-6 inline-flex min-h-[48px] items-center rounded-full bg-[#03C75A] px-5 text-[14px] font-semibold text-[#111111] hover:brightness-105"
              >
                내 브랜드로 초안 미리보기
              </a>
            </div>
            <article aria-labelledby="briclog-ready-sample-title" className="min-w-0 rounded-[24px] border border-[#E7ECE8] bg-white p-5 shadow-[0_12px_40px_rgba(17,17,17,0.05)] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] font-semibold text-[#0F6B3A]">가입 없이 체험</p>
                <p className="text-[12px] text-[#5F6B66]">미리 작성한 예시 · 실제 매장 정보 아님</p>
              </div>
              <h2 id="briclog-ready-sample-title" className="mt-3 text-[17px] font-semibold text-[#111111]">예시 주제: 이번 주말 딸기 케이크</h2>
              <div role="group" aria-label="샘플 채널" className="mt-4 flex flex-wrap gap-2">
                {READY_SAMPLES.map((item, index) => (
                  <button key={item.channel} type="button" aria-pressed={sampleIndex === index} onClick={() => setSampleIndex(index)}
                    className={sampleIndex === index
                      ? "min-h-[44px] rounded-full border border-[#111111] bg-[#111111] px-3.5 text-[13px] font-semibold text-white"
                      : "min-h-[44px] rounded-full border border-[#DCE3DF] bg-white px-3.5 text-[13px] font-semibold text-[#4F5A56] hover:border-[#111111]"}>
                    {item.channel}
                  </button>
                ))}
              </div>
              <label className="sr-only" htmlFor="briclog-ready-sample">선택한 채널의 복사할 예시 문장</label>
              <textarea id="briclog-ready-sample" readOnly value={READY_SAMPLES[sampleIndex].body} rows={5}
                className="mt-3 block w-full resize-y rounded-[16px] border border-[#E7ECE8] bg-[#FAFCFB] p-3.5 text-[15px] leading-[1.65] text-[#2C3531] focus:outline-2 focus:outline-offset-2 focus:outline-[#087B42]" />
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <button type="button" onClick={() => void copyReadySample()} className="min-h-[44px] rounded-full border border-[#DCE3DF] bg-white px-4 text-[13px] font-semibold text-[#111111] hover:border-[#111111]">
                  예시 문장 복사
                </button>
                <p role="status" className="text-[13px] text-[#4F5A56]">{visibleCopyStatus}</p>
              </div>
            </article>
          </div>
        </section>

        <PublicBrandTestSection onSignup={(mode) => onAuthOpen?.(mode || "signup")} />

        <section id="create-with-briclog" className="border-t border-[#E7ECE8] px-4 py-12 md:px-6 md:py-16">
          <div className="mx-auto max-w-6xl">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_360px] lg:items-start">
              <div>
                <p className="text-[12px] font-medium text-[#5F6B66]">사용 방법</p>
                <h2 className="mt-3 break-keep text-[clamp(1.8rem,3.6vw,2.6rem)] leading-[1.2] text-[#111111]">
                  <span className="block font-semibold">입력하면 초안,</span>
                  <span className="block font-normal text-[#2C3531]">확인 후 복사합니다.</span>
                </h2>
                <ol className="mt-6 space-y-3 text-[15px] leading-[1.7] text-[#5F6B66]">
                  <li>1. 브랜드명·지역·주제를 입력합니다.</li>
                  <li>2. 블로그·플레이스·인스타 미리보기를 확인합니다.</li>
                  <li>3. 가입 후 작업실에서 전체 초안과 기록을 이어갑니다.</li>
                  <li>4. 각 채널 앱에 직접 복사해 게시합니다. 자동 업로드는 하지 않습니다.</li>
                </ol>
              </div>

              <div
                id="landing-pricing"
                data-briclog-anchor="pricing"
                className="scroll-mt-24 rounded-[22px] border border-[#E7ECE8] bg-white p-6"
              >
                <p className="text-[12px] font-medium text-[#03A94D]">지금 무료</p>
                <p className="mt-3 break-keep text-[15px] leading-[1.7] text-[#5F6B66]">
                  스튜디오급 기능을 결제 없이 이용할 수 있습니다. 약관의 유료 금액은 향후 결제
                  연동 시 적용 예정이며, 현재는 청구되지 않습니다.
                </p>
                <ul className="mt-4 space-y-3 text-[15px] text-[#111111]">
                  <li className="flex items-center justify-between border-b border-[#EEF2EF] pb-3">
                    <span className="font-semibold">이야기</span>
                    <span className="text-[13px] text-[#5F6B66]">블로그 초안</span>
                  </li>
                  <li className="flex items-center justify-between border-b border-[#EEF2EF] pb-3">
                    <span className="font-semibold">플레이스</span>
                    <span className="text-[13px] text-[#5F6B66]">공지 톤 분리</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span className="font-semibold">인스타</span>
                    <span className="text-[13px] text-[#5F6B66]">캡션 연결</span>
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={openSignup}
                  data-briclog-cta="start"
                  className="mt-6 inline-flex min-h-[48px] items-center rounded-full bg-[#111111] px-5 text-[14px] font-semibold text-white hover:opacity-92"
                >
                  가입 후 작업실에서 계속하기
                </button>
              </div>
            </div>
          </div>
        </section>

        <LandingFaqSection />

        <section id="trend-list" aria-labelledby="weekly-ranking-heading" className="scroll-mt-20 border-t border-[#E7ECE8] px-4 py-9 md:px-6 md:py-12">
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[12px] font-semibold text-[#0F6B3A]">AI 도구 · 모델</p>
                <h2 id="weekly-ranking-heading" className="mt-2 text-[clamp(1.55rem,3.5vw,2.4rem)] font-semibold tracking-[-0.045em]">지난주 전체 순위</h2>
              </div>
              <div className="text-[13px] leading-relaxed text-[#4F5A56]">
                <p>{weeklyPeriod} · 한국시간</p>
                <p>{weeklyReady ? "마지막 관측: " + formatWeeklyDate(weekly.lastObservedAt, true) : "마지막 관측: 확인되지 않음"}</p>
                {weeklyReady && weekly.computedAt ? <p>집계 확인: {formatWeeklyDate(weekly.computedAt, true)}</p> : null}
              </div>
            </div>
            {weeklyReady ? (
              <ol className="mt-5 overflow-hidden rounded-[24px] border border-[#E7ECE8] bg-white">{weekly.entries.map((item) => <WeeklyRow key={item.slug} item={item} />)}</ol>
            ) : <p className="mt-4 text-[14px] text-[#4F5A56]">해당 주에 검증된 공개 순위가 없습니다. 아래에서 등록된 도구 자체는 찾아볼 수 있습니다.</p>}
            <details className="mt-4 rounded-xl border border-[#E7ECE8] bg-white px-4 text-[13px] text-[#4F5A56]">
              <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold text-[#0F6B3A]">순위는 어떻게 집계하나요?</summary>
              <div className="space-y-2 pb-4 leading-relaxed">
                <p>직전 월요일부터 일요일까지 한국시간 기준으로 집계합니다. 한 도구가 같은 출처에서 하루 여러 번 관측돼도 1회만 세며, 출처×날짜 관측 수가 같으면 공동 순위로 표시합니다.</p>
                <p>매주 월요일에 집계 대상 기간이 바뀝니다. 수집이 늦게 들어온 신호는 이후 집계에 반영될 수 있습니다. 브릭로그가 추적하는 공개 신호 기준이며 사용자 수, 성능, 시장 점유율 순위는 아닙니다.</p>
                {weeklyReady ? <p>이번 집계에 반영된 출처: {weekly.sources.map((id) => WEEKLY_SOURCE_LABELS[id] || id).join(", ")}</p> : null}
              </div>
            </details>
          </div>
        </section>

        <section id="trend-search" className="border-t border-[#E7ECE8] px-4 py-12 md:px-6 md:py-16">
          <div className="mx-auto max-w-5xl">
            <p className="text-[12px] font-medium tracking-[0.08em] text-[#5F6B66]">AI 트렌드</p>
            <h2 className="mt-3 break-keep text-[clamp(1.7rem,3.8vw,2.5rem)] leading-[1.2] text-[#111111]">
              <span className="block font-semibold">이름으로 AI 도구 찾기</span>
              <span className="block font-normal text-[#2C3531]">필요할 때 살펴보세요.</span>
            </h2>
            <p className="mt-4 max-w-2xl break-keep text-[15px] leading-[1.75] text-[#5F6B66]">
              콘텐츠 제작이 본 서비스입니다. 아래 순위는 운영자가 참고할 수 있는 보조 탐색
              영역이며, 수집 상태와 출처를 함께 표시합니다.
            </p>

            <form onSubmit={handleSearchSubmit} className="mt-8">
              <div role="group" aria-label="도구 카테고리" className="mb-3 flex flex-wrap gap-2">
                {TREND_CATEGORY_ORDER.filter((id) => id === "all" || items.some((item) => item.category === id)).map((id) => (
                  <button type="button" key={id} aria-pressed={id === activeCategory} onClick={() => setActiveCategory(id)}
                    className={id === activeCategory ? "min-h-[44px] rounded-full bg-[#111111] px-3 text-[13px] font-semibold text-white" : "min-h-[44px] rounded-full border border-[#DCE3DF] bg-white px-3 text-[13px] font-semibold text-[#4F5A56] hover:border-[#111111]"}>
                    {TREND_CATEGORY_LABELS[id]}
                  </button>
                ))}
              </div>
              <label className="sr-only" htmlFor="trend-search-input">
                AI 도구·모델 검색
              </label>
              <div className="overflow-hidden rounded-[22px] border border-[#E7ECE8] bg-white shadow-[0_12px_40px_rgba(17,17,17,0.05)]">
                <div className="flex items-center gap-3 px-4 py-3.5 sm:px-5 sm:py-4">
                  <input
                    id="trend-search-input"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="도구·모델 이름을 검색하세요"
                    className="h-12 min-w-0 flex-1 border-0 bg-transparent px-1 text-[17px] text-[#111111] outline-none placeholder:text-[#8A948F] md:text-[19px]"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-[48px] min-w-[48px] items-center justify-center rounded-full bg-[#03C75A] text-white hover:brightness-105"
                    aria-label="검색"
                  >
                    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <circle cx="8.6" cy="8.6" r="5.4" stroke="currentColor" strokeWidth="1.9" />
                      <path d="M12.7 12.7 17 17" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
                {query.trim() ? (
                  <div className="border-t border-[#EEF2EF] px-4 py-3 text-left sm:px-6">
                    {suggestions.length ? (
                      <ul className="space-y-1.5">
                        {suggestions.map((item) => (
                          <li key={item.slug}>
                            <button
                              type="button"
                              onClick={() => router.push(`/trend/${item.slug}`)}
                              className="flex w-full items-center justify-between rounded-2xl px-3 py-3 text-left hover:bg-[#F6F9F7]"
                            >
                              <span>
                                <span className="block text-[15px] font-semibold text-[#111111]">{item.name}</span>
                                <span className="mt-1 block text-[12px] text-[#5F6B66]">
                                  {item.categoryLabel} · {item.description}
                                </span>
                              </span>
                              <span className="text-[12px] font-medium text-[#03A94D]">보기</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="rounded-[24px] border border-dashed border-[#DCE3DF] bg-[#FAFCFB] px-4 py-4">
                        <p className="text-[15px] font-semibold text-[#111111]">
                          현재 조건에서 일치하는 도구가 없습니다.
                        </p><Link href={createFromQueryHref} onClick={() => stashLandingCreateIntent({ create: "blog", topic: query.trim() })} className="mr-2 mt-3 inline-flex min-h-[44px] items-center rounded-full bg-[#111111] px-4 text-[13px] font-semibold text-white">이 주제로 글 만들기</Link>
                        <a
                          href={trendRequestHref}
                          className="mt-3 inline-flex min-h-[40px] items-center rounded-full border border-[#DCE3DF] bg-white px-4 text-[13px] font-semibold text-[#111111]"
                        >
                          트렌드 등록 요청
                        </a>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2 border-t border-[#EEF2EF] px-4 py-3 sm:px-6" aria-label="등록 도구 바로가기">
                    {browseItems.slice(0, 8).map((item) => (
                      <Link key={item.slug} href={"/trend/" + item.slug} className="inline-flex min-h-[44px] items-center rounded-full border border-[#E7ECE8] px-3 text-[13px] font-semibold hover:border-[#087B42]">{item.name}</Link>
                    ))}
                  </div>
                )}
              </div>
              <p className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[13px] leading-[1.7] text-[#5F6B66]">
                <span>
                  <span className="text-[15px] font-semibold tabular-nums text-[#111111]">{items.length}</span>개 도구·모델을 추적합니다
                </span>
                <span className="text-[#C6CFCA]">·</span>
                <span>{freshnessBadge.strong}</span>
              </p>
            </form>
          </div>
        </section>



        <section className="border-t border-[#E7ECE8] px-4 py-12 md:px-6 md:py-16">
          <div className="mx-auto grid max-w-6xl gap-9 md:grid-cols-[minmax(0,1fr)_320px] md:items-start md:gap-14">
            <div>
              <p className="text-[12px] font-medium text-[#5F6B66]">철학</p>
              <p className="mt-3 break-keep text-[clamp(1.5rem,3vw,2.1rem)] leading-[1.35] text-[#111111]">
                <span className="font-semibold">브랜드의 생각을,</span>{" "}
                <span className="font-normal text-[#2C3531]">콘텐츠로.</span>
              </p>
            </div>

            <div>
              <ul className="border-t border-[#EEF2EF]">
                <li className="border-b border-[#EEF2EF]">
                  <Link
                    href="/guides"
                    className="flex items-baseline justify-between gap-4 py-3.5 transition hover:text-[#03A94D]"
                  >
                    <span className="break-keep text-[15px] font-medium text-[#111111]">검색·운영용 작성 가이드</span>
                    <span className="shrink-0 text-[12px] text-[#8A948F]">가이드</span>
                  </Link>
                </li>
                <li className="border-b border-[#EEF2EF]">
                  <Link
                    href="/help"
                    className="flex items-baseline justify-between gap-4 py-3.5 transition hover:text-[#03A94D]"
                  >
                    <span className="break-keep text-[15px] font-medium text-[#111111]">초안 생성 후 복사·게시</span>
                    <span className="shrink-0 text-[12px] text-[#8A948F]">도움말</span>
                  </Link>
                </li>
              </ul>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[12px] text-[#5F6B66]">
                <Link href="/terms" className="hover:text-[#111111] hover:underline">
                  이용약관
                </Link>
                <Link href="/privacy" className="hover:text-[#111111] hover:underline">
                  개인정보처리방침
                </Link>
                <Link href="/refund" className="hover:text-[#111111] hover:underline">
                  환불정책
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
