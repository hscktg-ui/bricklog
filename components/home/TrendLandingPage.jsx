"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Logo from "@/components/Logo";
import PublicBrandTestSection from "@/components/landing/public-test/PublicBrandTestSection";
import LandingFaqSection from "@/components/landing/LandingFaqSection";
import ReviewHero from "@/components/operations/ReviewHero";
import LiveLinkHero from "@/components/home/LiveLinkHero";
import { BRICLOG_CONTACT_EMAIL } from "@/lib/brand/support";
import { stashLandingCreateIntent } from "@/lib/landing/landingCreateIntent";
import { LIVE_TREND_REFRESH_MS } from "@/lib/trends/liveConfig";
import { formatWeeklyDate, formatWeeklyPeriod, getWeeklyTrendSummary } from "@/lib/trends/weeklyRanking";
import { TREND_CATEGORY_LABELS, TREND_CATEGORY_ORDER } from "@/lib/trends/seedCatalog";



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
function WeeklyRow({ item, weekly }) {
  const { rankLabel, observationLabel } = getWeeklyTrendSummary(weekly, item.slug);
  return (
    <li className="border-b border-[#DCEBE1] last:border-b-0">
      <Link href={"/trend/" + item.slug} className="grid min-h-[56px] grid-cols-[3.4rem_minmax(0,1fr)_auto] items-center gap-2 px-4 py-3 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#087B42] sm:gap-4 sm:px-6">
        <span className="text-center text-[13px] font-semibold tabular-nums text-[#0F6B3A]"><span className="sr-only">순위 </span>{rankLabel}</span>
        <span className="min-w-0">
          <span className="block break-words text-[15px] font-semibold text-[#111111]">{item.name}</span>
          <span className="block truncate text-[12px] text-[#4F5A56]">{item.categoryLabel} · {item.description}</span>
        </span>
        <span className="shrink-0 text-[12px] font-semibold text-[#0F6B3A]">{observationLabel} <span aria-hidden="true">↗</span></span>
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
  const [entryLocale, setEntryLocale] = useState("ko");
  useEffect(() => {
    try {
      const saved = localStorage.getItem("briclog-entry-locale");
      if (saved === "ko" || saved === "en") setEntryLocale(saved);
    } catch { /* preference is optional */ }
  }, []);
  function selectEntryLocale(next) {
    setEntryLocale(next);
    try { localStorage.setItem("briclog-entry-locale", next); } catch { /* preference is optional */ }
  }
  useEffect(() => {
    const navigateHash = () => {
      const target = window.location.hash.slice(1);
      if (["trend-list", "trend-search"].includes(target)) {
        const directory = document.getElementById("ai-tool-directory");
        if (directory) directory.open = true;
      }
      if (["public-brand-test", "landing-faq", "ops-test", "landing-pricing", "quick-demo", "live-example", "live-workflow", "trend-list", "trend-search", "ai-tool-directory"].includes(target)) {
        requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ block: "start" }));
      }
    };
    navigateHash();
    window.addEventListener("hashchange", navigateHash);
    return () => window.removeEventListener("hashchange", navigateHash);
  }, []);
  const [query, setQuery] = useState(initialQuery);
  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const [catalogState, setCatalogState] = useState(trendCatalog);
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
  const weeklyPeriod = formatWeeklyPeriod(weekly);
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
    if (["trend-list", "trend-search"].includes(id)) {
      const directory = document.getElementById("ai-tool-directory");
      if (directory) directory.open = true;
    }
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

  const openSignup = (source) => {
    if (query.trim()) {
      stashLandingCreateIntent({ create: "blog", topic: query.trim() });
    }
    onStart?.(source);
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
      <header className="sticky top-0 z-30 bg-[#fcfcfa]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-3 md:px-8">
          <Logo showIcon wordmark="BRICLOG" iconSize={24} className="items-center" onClick={() => { window.location.hash = "quick-demo"; scrollTo("quick-demo"); }} />
          <div className="flex items-center gap-2 sm:gap-5">
            <div role="group" aria-label="Experience language / 체험 화면 언어" title="Entry experience language / 체험 화면 언어" className="flex text-[12px] font-semibold text-[#53635b]">
              <button type="button" aria-label="English experience" aria-pressed={entryLocale==="en"} lang="en" onClick={() => selectEntryLocale("en")} className="min-h-[44px] min-w-[36px] rounded-sm aria-pressed:text-[#155a42] aria-pressed:underline underline-offset-4 focus-visible:outline-2">EN</button>
              <button type="button" aria-label="한국어 체험" aria-pressed={entryLocale==="ko"} lang="ko" onClick={() => selectEntryLocale("ko")} className="min-h-[44px] min-w-[36px] rounded-sm aria-pressed:text-[#155a42] aria-pressed:underline underline-offset-4 focus-visible:outline-2">KR</button>
            </div>
            <button type="button" onClick={openLogin} lang={entryLocale} className="inline-flex min-h-[44px] items-center rounded-full px-2 text-[13px] font-medium text-[#53635b] hover:text-[#111111]">{entryLocale==="en" ? "Log in" : "로그인"}</button>
          </div>
        </div>

      </header>

      <main id="landing-main">
        <LiveLinkHero onStart={() => openSignup("live_link")} locale={entryLocale} />
        <ReviewHero onStart={() => openSignup("review_hero")} />
        <PublicBrandTestSection onSignup={(mode) => onAuthOpen?.(mode || "signup", "public_test")} />

        <div id="landing-pricing" className="text-center py-7 text-sm">베타 기간에는 작업실을 무료로 이용할 수 있습니다.</div>
        <LandingFaqSection />

        <details id="ai-tool-directory" className="mx-auto my-8 max-w-6xl scroll-mt-24 px-4">
          <summary className="flex min-h-[52px] cursor-pointer items-center justify-between rounded-xl border border-[#E7ECE8] bg-white px-5 text-[14px] font-semibold text-[#4F5A56]">
            AI 도구 디렉터리 보기
            <span aria-hidden="true">＋</span>
          </summary>
          <div className="pt-4">
          <section id="trend-list" aria-labelledby="weekly-ranking-heading" className="scroll-mt-32 lg:scroll-mt-20 border-t border-[#E7ECE8] px-4 py-9 md:px-6 md:py-12">
            <div className="mx-auto max-w-6xl">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[12px] font-semibold text-[#0F6B3A]">AI 도구 · 모델</p>
                  <h2 id="weekly-ranking-heading" className="mt-2 text-[clamp(1.55rem,3.5vw,2.4rem)] font-semibold tracking-[-0.045em]">주간 AI 랭킹</h2>
                </div>
                <div className="text-[13px] leading-relaxed text-[#4F5A56]">
                  <p>{weeklyPeriod} · 한국시간</p>
                  <p>{weeklyReady ? "마지막 관측: " + formatWeeklyDate(weekly.lastObservedAt, true) : "마지막 관측: 확인되지 않음"}</p>
                  {weeklyReady && weekly.computedAt ? <p>집계 확인: {formatWeeklyDate(weekly.computedAt, true)}</p> : null}
                </div>
              </div>
              {weeklyReady ? (
                <ol className="mt-5 overflow-hidden rounded-[24px] border border-[#E7ECE8] bg-white">{weekly.entries.map((item) => <WeeklyRow key={item.slug} item={item} weekly={weekly} />)}</ol>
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
                글쓰기, 이미지 제작 등 필요한 작업에 맞춰 도구를 찾아보세요.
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
  
          </div>
        </details>


        <section className="border-t border-[#E7ECE8] px-4 py-12 md:px-6 md:py-16">
          <div className="mx-auto grid max-w-6xl gap-9 md:grid-cols-[minmax(0,1fr)_320px] md:items-start md:gap-14">
            <div>
              <p className="text-[12px] font-medium text-[#5F6B66]">철학</p>
              <p className="mt-3 break-keep text-[clamp(1.5rem,3vw,2.1rem)] leading-[1.35] text-[#111111]">
                <span className="font-semibold">한 번 만든 링크,</span>{" "}
                <span className="font-normal text-[#155A42]">계속 쌓이는 결과.</span>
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
                    <span className="break-keep text-[15px] font-medium text-[#111111]">고객 링크·점검 도움말</span>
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
