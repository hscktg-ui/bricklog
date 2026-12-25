import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND_META_TITLE } from "@/lib/brand/copy";
import { buildGuideArticleJsonLd, buildGuideBreadcrumbJsonLd, buildLegalPageMetadata, resolvePublicSiteUrl } from "@/lib/brand/seo";
import PageJsonLdScript from "@/components/seo/PageJsonLdScript";
import { GUIDE_PAGES, getGuidePage } from "@/lib/seo/guidePages";

export function generateStaticParams() {
  return GUIDE_PAGES.map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const page = getGuidePage(slug);
  if (!page) return {};
  return buildLegalPageMetadata({
    title: `${page.title} · ${BRAND_META_TITLE}`,
    description: page.description,
    path: `/guides/${page.slug}`,
  });
}

export default async function GuidePage({ params }) {
  const { slug } = await params;
  const page = getGuidePage(slug);
  if (!page) notFound();

  const siteUrl = resolvePublicSiteUrl();

  return (
    <>
      <PageJsonLdScript
        graphs={[
          buildGuideArticleJsonLd(page, siteUrl),
          buildGuideBreadcrumbJsonLd(page, siteUrl),
        ]}
      />
      <main className="min-h-screen bg-[#F7F8FA] px-4 py-12 text-[#191F28]">
        <article className="mx-auto max-w-3xl">
          <p className="text-[12px] font-semibold text-[#03A94D]">
            <Link href="/guides" className="hover:underline">
              가이드
            </Link>
          </p>
          <h1 className="mt-2 text-[26px] font-bold tracking-tight">{page.title}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#4E5968]">{page.description}</p>

          <div className="mt-10 space-y-8">
            {page.sections.map((section) => (
              <section key={section.heading}>
                <h2 className="text-[18px] font-bold text-[#191F28]">{section.heading}</h2>
                <p className="mt-3 text-[15px] leading-relaxed text-[#4E5968]">{section.body}</p>
              </section>
            ))}
          </div>

          <div className="mt-12 rounded-2xl border border-[#03A94D]/30 bg-white p-6 shadow-sm">
            <p className="text-[14px] font-bold text-[#191F28]">{page.cta}</p>
            <p className="mt-2 text-[13px] text-[#4E5968]">
              브랜드·지역·주제를 넣고 이야기·플레이스·인스타 미리보기를 무료로 확인하세요.
              세 채널이 같은 맥락으로 이어지는지 바로 볼 수 있습니다.
            </p>
            <Link
              href={page.ctaHref || "/#public-brand-test"}
              className="mt-4 inline-flex rounded-xl bg-[#03C75A] px-5 py-3 text-[14px] font-bold text-white"
            >
              {page.cta}
            </Link>
          </div>

          {page.linkCheckBridge && (
            <section aria-labelledby="guide-link-check" className="mt-8 rounded-2xl border border-[#D8E5DD] bg-white p-6">
              <h2 id="guide-link-check" className="text-[18px] font-bold text-[#191F28]">
                {page.linkCheckBridge.heading}
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[#4E5968]">{page.linkCheckBridge.body}</p>
              <Link
                href={page.linkCheckBridge.href}
                className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-[#106B38] px-5 py-3 text-[14px] font-bold text-[#106B38] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#106B38]"
              >
                {page.linkCheckBridge.cta}
                <span aria-hidden="true" className="ml-2">→</span>
              </Link>
              <p className="mt-3 text-[13px] leading-relaxed text-[#4E5968]">{page.linkCheckBridge.note}</p>
            </section>
          )}

          <nav className="mt-10 flex flex-wrap gap-3 text-[12px]">
            <Link href="/guides" className="text-[#03A94D] hover:underline">
              ← 가이드 목록
            </Link>
            <Link href="/help" className="text-[#4E5968] hover:underline">
              FAQ
            </Link>
          </nav>
        </article>
      </main>
    </>
  );
}
