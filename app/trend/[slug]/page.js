import Link from "next/link";
import { notFound } from "next/navigation";
import PageJsonLdScript from "@/components/seo/PageJsonLdScript";
import { resolvePublicSiteUrl } from "@/lib/brand/seo";
import {
  buildTrendCreateHref,
  getTrendBySlug,
  getTrendCatalog,
  getTrendRelatedItems,
} from "@/lib/trends/catalog";
import { buildTrendJsonLd, buildTrendPageMetadata } from "@/lib/trends/seo";
import { getWeeklyTrendSummary } from "@/lib/trends/weeklyRanking";
// Do not prerender or persist a sample catalogue at deployment build time.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const item = await getTrendBySlug(slug);
  if (!item) return {};
  return buildTrendPageMetadata(item, resolvePublicSiteUrl());
}

function formatScoreDelta(change) {
  const sign = change > 0 ? "+" : "";
  return `${sign}${change}`;
}

function resolveOfficialHost(url) {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export default async function TrendDetailPage({ params }) {
  const { slug } = await params;
  const catalog = await getTrendCatalog();
  const trend = catalog.items.find((item) => item.slug === slug);
  const weekly = getWeeklyTrendSummary(catalog.weekly, slug);
  const browsing = weekly.entry ? catalog.weekly.entries : [...catalog.items].sort((a, b) => a.slug.localeCompare(b.slug));
  const position = browsing.findIndex((item) => item.slug === slug);
  const prevTool = position > 0 ? browsing[position - 1] : null;
  const nextTool = position >= 0 ? browsing[position + 1] : null;
  if (!trend) notFound();

  const related = await getTrendRelatedItems(slug, 3);
  const siteUrl = resolvePublicSiteUrl();
  const createHref = buildTrendCreateHref(trend.name);
  const officialHost = resolveOfficialHost(trend.officialUrl);

  return (
    <>
      <PageJsonLdScript graphs={[buildTrendJsonLd(trend, siteUrl)]} />
      <main className="min-h-screen bg-[#FCFCFA] px-4 py-10 text-[#111111] md:px-6 md:py-14">
        <article className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center gap-3 text-[12px] font-medium text-[#5F6B66]">
            <Link href="/" className="text-[#03A94D] hover:underline">
              BRICLOG
            </Link>
            <span aria-hidden>·</span>
            <Link href="/#trend-list" className="hover:underline">
              주간 AI 랭킹
            </Link>
            {trend.isSample ? (
              <>
                <span aria-hidden>·</span>
                <span className="rounded-full border border-[#DDE3DF] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#111111]">
                  샘플 데이터
                </span>
              </>
            ) : null}
          </div>

          <section className="mt-7 border-b border-[#E7ECE8] pb-8">
            <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-[12px] font-medium text-[#5F6B66]">
                  {trend.categoryLabel}
                </p>
                <h1 className="mt-3 text-[clamp(2.1rem,7vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-[#111111]">
                  {trend.name}
                </h1>
                <p className="mt-4 max-w-2xl break-keep text-[17px] leading-[1.75] text-[#4F5A56]">
                  {trend.description}
                </p>
              </div>

              <div className="min-w-[220px] rounded-[28px] border border-[#E7ECE8] bg-white p-5 md:p-6">
                <p className="text-[11px] font-medium text-[#5F6B66]">
                  {trend.isSample ? "예시 점수 · 최근 수집 아님" : "트렌드 점수 · 최근 수집 기준"}
                </p>
                <p className="mt-2 text-[44px] font-semibold leading-none tracking-[-0.05em] text-[#111111]">
                  {trend.trendScore}
                </p>
                {trend.isLive && !trend.isSample && trend.hourlyChange ? (
                  <p
                    className={`mt-3 text-[14px] font-semibold ${
                      trend.hourlyChange > 0 ? "text-[#03A94D]" : "text-[#C2410C]"
                    }`}
                  >
                    최근 수집 대비 {formatScoreDelta(trend.hourlyChange)}
                  </p>
                ) : null}
                <dl className="mt-4 space-y-2 text-[13px] text-[#4F5A56]">
                  <div className="flex items-center justify-between gap-4">
                    <dt>최근 수집 순위</dt>
                    <dd className="font-semibold text-[#111111]">{!trend.isSample && trend.currentRank != null ? `${trend.currentRank}위` : "미확인"}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt>상태</dt>
                    <dd className="font-semibold text-[#111111]">{trend.statusLabel}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt>수집 상태</dt>
                    <dd className="font-semibold text-[#111111]">
                      {trend.isSample
                        ? "SAMPLE"
                        : trend.liveLabel || trend.freshnessLabel || "수집 기록"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt>최근 수집 순위 변동</dt>
                    <dd className="font-semibold text-[#111111]">
                      {trend.isSample || !trend.isLive
                        ? "—"
                        : trend.status === "new" && !trend.previousRank
                          ? "신규"
                          : trend.rankMovement > 0
                            ? `↑${trend.rankMovement}`
                            : trend.rankMovement < 0
                              ? `↓${Math.abs(trend.rankMovement)}`
                              : "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt>수집 시각</dt>
                    <dd className="font-semibold text-[#111111]">{trend.updatedLabel || "—"}</dd>
                  </div>
                </dl>
                {trend.freshnessLabel ? (
                  <p className="mt-3 text-[12px] text-[#7B8680]">{trend.freshnessLabel}</p>
                ) : null}
              </div>
            </div>
          </section>

          <section aria-labelledby="tool-weekly-heading" className="mt-6 rounded-[24px] border border-[#CDEDD9] bg-[#F3FBF6] px-5 py-5 sm:px-6">
            <h2 id="tool-weekly-heading" className="text-[16px] font-semibold text-[#0F6B3A]">브릭로그 주간 AI 랭킹</h2>
            <p className="mt-1 text-[13px] text-[#4F5A56]">{weekly.period} · 한국시간</p>
            {weekly.entry ? (
              <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[#111111]">
                <strong className="text-[24px] font-semibold">{weekly.rankLabel}</strong>
                <span className="text-[14px] font-semibold text-[#0F6B3A]">{weekly.observationLabel}</span>
              </p>
            ) : <p className="mt-3 text-[14px] text-[#4F5A56]">{weekly.unavailableLabel}</p>}
            <p className="mt-2 text-[13px] leading-relaxed text-[#4F5A56]">도구가 같은 출처에서 하루 여러 번 관측돼도 1회만 셉니다. 최근 수집 순위와는 집계 기준이 다릅니다.</p>
            <Link href="/#trend-list" className="mt-1 inline-flex min-h-[44px] items-center text-[13px] font-semibold text-[#0F6B3A] underline underline-offset-4">주간 전체 순위 보기</Link>
          </section>

          <nav aria-label="다른 AI 도구 보기" className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
            {prevTool ? <Link href={"/trend/" + prevTool.slug} rel="prev" className="inline-flex min-h-[44px] min-w-0 items-center rounded-full border border-[#DCE3DF] bg-white px-3 font-semibold text-[#0F6B3A] hover:border-[#087B42]"><span className="truncate">← {prevTool.name}</span></Link> : <span />}
            {nextTool ? <Link href={"/trend/" + nextTool.slug} rel="next" className="inline-flex min-h-[44px] min-w-0 items-center justify-end rounded-full border border-[#DCE3DF] bg-white px-3 font-semibold text-[#0F6B3A] hover:border-[#087B42]"><span className="truncate">{nextTool.name} →</span></Link> : <span />}
          </nav>

          <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="space-y-8">
              <section>
                <p className="text-[12px] font-medium text-[#5F6B66]">
                  지금 왜 오르나
                </p>
                <ul className="mt-4 border-t border-[#EEF2EF]">
                  {trend.whyTrending.map((line) => (
                    <li
                      key={line}
                      className="border-b border-[#EEF2EF] py-3.5 text-[16px] leading-[1.75] text-[#1E2623]"
                    >
                      {line}
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <p className="text-[12px] font-medium text-[#5F6B66]">
                  왜 중요한가
                </p>
                <p className="mt-3 text-[17px] leading-[1.85] text-[#1E2623]">{trend.whyItMatters}</p>
              </section>

              {trend.briclogView ? (
                <section>
                  <p className="text-[12px] font-medium text-[#5F6B66]">
                    브릭로그의 관점
                  </p>
                  <div className="mt-4 rounded-[26px] border border-[#03C75A]/20 bg-[#F6FBF7] px-5 py-5">
                    <p className="text-[16px] leading-[1.85] text-[#1E2623]">{trend.briclogView}</p>
                  </div>
                </section>
              ) : null}

              <section>
                <p className="text-[12px] font-medium text-[#5F6B66]">
                  만들기
                </p>
                <div className="mt-4 rounded-[26px] border border-[#111111] bg-[#111111] px-6 py-6 text-white">
                  <p className="break-keep text-[22px] font-semibold leading-[1.3]">
                    이 흐름으로 브랜드 글을 씁니다
                  </p>
                  <p className="mt-3 max-w-2xl text-[14px] leading-[1.75] text-white/70">
                    로그인 상태라면 작업실의 이야기 입력칸에 주제가 채워지고, 비로그인 상태라면
                    샘플 체험 폼으로 연결됩니다. 브릭로그는 자동발행이 아니라 초안을 만들고 복사해
                    게시하는 방식입니다.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-[12px] font-medium text-white/60">
                    <span>순위</span>
                    <span>→</span>
                    <span>적용</span>
                    <span>→</span>
                    <span>초안</span>
                  </div>
                  <Link
                    href={createHref}
                    className="mt-5 inline-flex min-h-[50px] items-center rounded-full bg-[#03C75A] px-6 text-[15px] font-semibold text-white hover:brightness-105"
                  >
                    초안 만들기 →
                  </Link>
                </div>
              </section>
            </div>

            <aside className="space-y-5">
              <section className="rounded-[24px] border border-[#E7ECE8] bg-white p-5">
                <p className="text-[12px] font-medium text-[#5F6B66]">
                  공식 사이트
                </p>
                <a
                  href={trend.officialUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-baseline gap-1 text-[15px] font-semibold text-[#03A94D] hover:underline"
                >
                  {officialHost || "바로가기"}
                  <span aria-hidden>↗</span>
                </a>
              </section>

              {trend.sourceSignals?.length ? (
              <section className="rounded-[24px] border border-[#E7ECE8] bg-white p-5">
                <p className="text-[12px] font-medium text-[#5F6B66]">
                  수집 신호
                </p>
                <ul className="mt-4 space-y-3">
                  {trend.sourceSignals.map((signal) => (
                    <li key={`${signal.source}-${signal.metric}`} className="border-b border-[#EEF2EF] pb-3 last:border-b-0 last:pb-0">
                      <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#111111]">
                        {signal.source}
                      </p>
                      <p className="mt-1 text-[13px] text-[#4F5A56]">
                        {signal.metric} {signal.value}
                        {typeof signal.change === "number" ? ` · ${signal.change > 0 ? "+" : ""}${signal.change}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
              ) : null}

              <section className="rounded-[24px] border border-[#E7ECE8] bg-white p-5">
                <p className="text-[12px] font-medium text-[#5F6B66]">
                  함께 보는 트렌드
                </p>
                <ul className="mt-4 space-y-3">
                  {related.map((item) => (
                    <li key={item.slug}>
                      <Link href={`/trend/${item.slug}`} className="group block">
                        <p className="text-[14px] font-semibold text-[#111111] group-hover:text-[#03A94D]">
                          {item.name}
                        </p>
                        <p className="mt-1 text-[12px] text-[#4F5A56]">
                          {item.categoryLabel} · {item.isSample ? "예시 점수" : "최근 수집 점수"} {item.trendScore}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </aside>
          </div>

          <nav className="mt-12 flex flex-wrap gap-4 text-[13px]">
            <Link href="/" className="text-[#03A94D] hover:underline">
              ← 홈으로
            </Link>
            <Link href="/guides" className="text-[#4F5A56] hover:underline">
              가이드 보기
            </Link>
            <Link href="/help" className="text-[#4F5A56] hover:underline">
              자주 묻는 질문
            </Link>
          </nav>
        </article>
      </main>
    </>
  );
}
