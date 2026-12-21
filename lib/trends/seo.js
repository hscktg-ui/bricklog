import { BRAND_META_TITLE } from "@/lib/brand/copy";
import { resolveOgImageUrl, resolveTwitterImageUrl } from "@/lib/brand/seo";

export function buildTrendPageMetadata(item, siteUrl) {
  const title = `${item.name} · AI 주간 관측 랭킹과 사용 가이드 | 브릭로그`;
  const description = `${item.name}의 브릭로그 주간 공개 관측과 최근 수집 지표를 별도로 알아보세요. 브랜드 콘텐츠에서 활용하는 방법도 확인할 수 있습니다.`;
  const url = `${siteUrl}/trend/${item.slug}`;
  const ogImage = resolveOgImageUrl(siteUrl);
  const twitterImage = resolveTwitterImageUrl(siteUrl);
  const keywords = [
    item.name,
    `${item.name} 순위`,
    `${item.name} 랭킹`,
    `${item.name} AI`,
    "AI 순위",
    "AI 랭킹",
    "AI 트렌드",
    "AI 트렌드 보기",
    "AI 도구 순위",
    "AI 모델 순위",
    "AI 검색",
    "네이버 AI 검색",
    "구글 SEO",
    "네이버 SEO",
    "브랜드 콘텐츠",
    "블로그",
    "스마트플레이스",
    "인스타그램",
  ];

  return {
    title: { absolute: title },
    description,
    keywords,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      locale: "ko_KR",
      alternateLocale: ["en_US"],
      url,
      title,
      description,
      siteName: BRAND_META_TITLE,
      images: [{ url: ogImage, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [twitterImage],
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export function buildTrendJsonLd(item, siteUrl) {
  const url = `${siteUrl}/trend/${item.slug}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#page`,
        url,
        name: `${item.name} AI 순위·랭킹 트렌드`,
        description: item.description,
        inLanguage: "ko-KR",
      },
      {
        "@type": "DefinedTerm",
        "@id": `${url}#term`,
        name: item.name,
        description: item.description,
        inDefinedTermSet: `${siteUrl}/#ai-trends`,
        sameAs: item.officialUrl || undefined,
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "BRICLOG",
            item: siteUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "AI 순위·랭킹",
            item: `${siteUrl}/#trend-list`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: item.name,
            item: url,
          },
        ],
      },
    ],
  };
}
