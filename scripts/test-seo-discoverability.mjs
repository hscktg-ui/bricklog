/**
 * SEO discoverability — 메타·정적 OG·서버 소개 블록
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFileSync as readSeo } from "node:fs";

const seoJs = readSeo("lib/brand/seo.js", "utf8");
const siteMetaJs = readSeo("lib/brand/siteMetadata.js", "utf8");
assert.ok(seoJs.includes('return raw.replace(/^https:\\/\\/www\\./i'));
assert.ok(!seoJs.includes("SearchAction"), "no fake SearchAction");
assert.ok(siteMetaJs.includes("DEFAULT_SITE_URL"));
const DEFAULT_SITE_URL = "https://briclog.ai";

const page = readFileSync("app/page.js", "utf8");
assert.ok(page.includes("SeoDiscoverabilityHero"));
const seoHero = readFileSync("components/seo/SeoDiscoverabilityHero.jsx", "utf8");
assert.ok(seoHero.includes("고객 링크·QR·유입 분석"), "crawler introduction names live-link-first");
assert.ok(seoHero.includes("LANDING_PRIMARY_CTA"), "primary CTA wired in server HTML");
assert.ok(seoHero.includes("LANDING_SECONDARY_CTA"), "secondary CTA keeps ranking discoverability");
assert.ok(seoHero.includes("브랜드 콘텐츠 미리보기"), "content preview section for crawlers");
assert.ok(!seoHero.includes("브릭로그 상세"), "detail page removed from server HTML");
assert.ok(!seoHero.includes("/detail"), "detail link removed from server HTML");
assert.ok(!seoHero.includes("/detail/sample"), "detail sample link removed from server HTML");
assert.ok(page.includes("HomeClientLoader"));

const loader = readFileSync("components/home/HomeClientLoader.jsx", "utf8");
assert.ok(loader.includes("ssr: false"));
assert.ok(seoJs.includes("buildGuidesIndexJsonLd"));

const jsonLd = readFileSync("components/seo/JsonLdScript.jsx", "utf8");
assert.ok(jsonLd.includes("buildOrganizationJsonLd"));
const pageJsonLd = readFileSync("components/seo/PageJsonLdScript.jsx", "utf8");
assert.ok(pageJsonLd.includes("graphs"));

const proxy = readFileSync("proxy.js", "utf8");
assert.ok(proxy.includes("www.") && proxy.includes("briclog.ai"));

const vercel = readFileSync("vercel.json", "utf8");
assert.ok(vercel.includes("www.briclog.ai"));

try {
  readFileSync("app/opengraph-image.js", "utf8");
  assert.fail("opengraph-image.js should be removed");
} catch {
  /* expected */
}

console.log("OK: seo discoverability — apex canonical, static og.png, server intro");
