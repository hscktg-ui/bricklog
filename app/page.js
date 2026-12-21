import SeoDiscoverabilityHero from "@/components/seo/SeoDiscoverabilityHero";
import PageJsonLdScript from "@/components/seo/PageJsonLdScript";
import HomeClientLoader from "@/components/home/HomeClientLoader";
import { getTrendCatalog } from "@/lib/trends/catalog";

/** 트렌드 카탈로그 시간 갱신에 맞춰 홈 HTML을 짧게 캐시 */
export const revalidate = 300;

export default async function HomePage({ searchParams }) {
  const trendCatalog = await getTrendCatalog();
  const params = await searchParams;
  const initialQuery = typeof params?.q === "string" ? params.q : "";
  const initialCategory = typeof params?.category === "string" ? params.category : "all";

  const weekly = trendCatalog?.weekly;
  const weeklyJsonLd = weekly?.status === "ready" ? {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "브릭로그 주간 AI 랭킹",
    description: "직전 완료 주간에 공개 출처에서 관측된 AI 도구·모델 순위 (한국시간).",
    numberOfItems: weekly.entries.length,
    itemListElement: weekly.entries.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: "https://briclog.ai/trend/" + item.slug,
      name: item.rank + "위 " + item.name,
    })),
  } : null;

  return (
    <>
      <SeoDiscoverabilityHero
        trendCatalog={trendCatalog}
        initialQuery={initialQuery}
        initialCategory={initialCategory}
      />
      {weeklyJsonLd ? <PageJsonLdScript graphs={[weeklyJsonLd]} /> : null}
      <HomeClientLoader
        trendCatalog={trendCatalog}
        initialQuery={initialQuery}
        initialCategory={initialCategory}
      />
    </>
  );
}
