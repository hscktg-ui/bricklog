import Link from "next/link";
import {
  BRAND_META_DESCRIPTION,
  BRAND_META_DESCRIPTION_EN,
  BRAND_META_TITLE_KO,
  LANDING_PRIMARY_CTA,
  LANDING_SECONDARY_CTA,
} from "@/lib/brand/copy";
import { GUIDE_PAGES } from "@/lib/seo/guidePages";

/**
 * 서버 HTML에 항상 포함 — 네이버·구글 크롤러용 (JS 없이 브랜드·서비스 설명)
 * 첫 화면은 클라이언트 홈이 담당하고, 여기는 검색엔진용 설명 블록을 유지한다.
 */
export default function SeoDiscoverabilityHero({
  trendCatalog,
  initialQuery = "",
  initialCategory = "all",
}) {
  const featuredGuides = GUIDE_PAGES.slice(0, 4);
  const query = String(initialQuery || "").trim().toLowerCase();
  const activeCategory = String(initialCategory || "all").trim().toLowerCase();
  const allTrends = trendCatalog?.items || [];
  const featuredTrends = trendCatalog?.weekly?.entries || [];
  const filteredTrends = allTrends
    .filter((item) => {
      if (activeCategory !== "all" && item.category !== activeCategory) return false;
      if (!query) return true;
      const haystack = [
        item.name,
        item.description,
        item.category,
        ...(item.aliases || []),
        ...(item.keywords || []),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    })
    .slice(0, 10);
  return (
    <section id="briclog-seo-intro" className="sr-only" inert aria-label="브릭로그 서비스 소개">
      <h2>{BRAND_META_TITLE_KO} — 고객 링크·QR·유입 분석</h2>
      <p>{BRAND_META_DESCRIPTION}</p>
      <p>한 번 만든 링크, 계속 쌓이는 결과. 주소와 QR은 그대로, 고객 안내만 새롭게.</p>
      <p>
        꽃집 입고 안내, 카페 메뉴, 수업 일정, 브랜드 소식을 하나의 링크로 공유하고 정보를 갱신하세요. 조회·지도 클릭·문의는 실제 매장 방문이나 구매와 구분합니다.
      </p>
      <p lang="en">{BRAND_META_DESCRIPTION_EN}</p>
      <h2>안내글 점검과 브랜드 콘텐츠 미리보기</h2>
      <p>
        브랜드명·지역·주제를 입력하면 블로그·스마트플레이스·인스타 미리보기를 받을 수 있습니다.
        가입 후 작업실에서 새 초안을 만들고 글을 검토할 수 있습니다.
      </p>
      <h2>주간 AI 랭킹</h2>
      <p>한국시간 직전 월요일부터 일요일까지의 공개 관측을 바탕으로 집계합니다. 사용자 수·시장 점유율 순위는 아닙니다.</p>
      {!featuredTrends.length ? <p>검증된 주간 순위를 아직 표시할 수 없습니다.</p> : null}
      {query ? (
        <>
          <h2>Search Results</h2>
          <p>
            Search results for {query} {activeCategory !== "all" ? `in ${activeCategory}` : ""}.
          </p>
          <ul>
            {filteredTrends.map((item, index) => (
              <li key={`query-${item.slug}`}>
                <Link href={`/trend/${item.slug}`}>
                  {index + 1}. {item.name} - {item.description}
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <ol>
        {featuredTrends.map((item) => (
          <li key={item.slug}>
            <Link href={`/trend/${item.slug}`}>
              {item.rank}위 {item.name} — {item.description}
               · 관측 {item.observationDays}회
            </Link>
          </li>
        ))}
      </ol>
      <h2>구글·네이버 SEO와 AI 검색</h2>
      <p>
        주제 권위, 경험·관찰, 브랜드·지역 엔티티를 넣어 구글 검색·네이버 검색에 읽히기 쉬운
        설명형 초안 구조로 이어갑니다. 검색 상위 노출을 보장하지는 않습니다.
      </p>
      <nav aria-label="검색용 가이드 링크">
        <Link href="/?landing=1#live-example">고객 링크 사용 예시</Link>
        <Link href="/?landing=1#public-brand-test" data-briclog-cta="start">
          {LANDING_PRIMARY_CTA}
        </Link>
        <Link href="/#trend-list">{LANDING_SECONDARY_CTA}</Link>
        <Link href="/guides/ai-trend-ranking">AI 도구 순위·랭킹 보는 법</Link>
        <Link href="/guides/naver-google-ai-seo">네이버·구글 AI 검색 SEO 가이드</Link>
        <Link href="/#public-brand-test" id="landing-sample">
          샘플 체험
        </Link>
        <Link href="/#landing-pricing" id="landing-pricing-seo">
          무료 시작 및 채널 안내
        </Link>
        <span id="pricing" hidden>
          요금 · 플랜
        </span>
        {featuredGuides.map((page) => (
          <Link key={page.slug} href={`/guides/${page.slug}`}>
            {page.title}
          </Link>
        ))}
      </nav>
    </section>
  );
}
