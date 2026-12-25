import assert from "node:assert/strict";
import {
  GUIDE_PAGES,
  getGuidePage,
  getGuideSitemapPaths,
} from "../lib/seo/guidePages.js";
import { UTM_CAMPAIGN_PRESETS } from "../lib/seo/utmCampaignLinks.js";

assert.ok(GUIDE_PAGES.length >= 6, "at least 6 guide pages");
assert.ok(getGuidePage("cafe-brunch-blog"), "cafe guide");
assert.ok(getGuidePage("beauty-salon-sns"), "beauty guide");
assert.ok(getGuidePage("local-clinic-notice"), "clinic guide");

const paths = getGuideSitemapPaths();
assert.equal(paths.length, GUIDE_PAGES.length + 1);
assert.ok(paths.includes("/guides/cafe-brunch-blog"));

for (const page of GUIDE_PAGES) {
  assert.ok(page.slug && page.title && page.description, page.slug);
  assert.ok(page.sections?.length >= 3, `${page.slug} sections`);
}

const placeGuide = getGuidePage("smart-place-notice");
assert.equal(placeGuide.cta, "플레이스 공지 샘플 보기", "original content CTA retained");
assert.equal(placeGuide.linkCheckBridge.href, "/?landing=1#quick-demo");
assert.match(placeGuide.linkCheckBridge.body, /주소의 형식을 가입 없이 무료로 점검/);
assert.match(placeGuide.linkCheckBridge.note, /가입 후/);
assert.match(placeGuide.linkCheckBridge.note, /네이버 공지를 자동으로 수정하지 않습니다/);
assert.deepEqual(GUIDE_PAGES.filter((page) => page.linkCheckBridge).map((page) => page.slug), ["smart-place-notice"]);

assert.ok(UTM_CAMPAIGN_PRESETS.length >= 4);
assert.ok(UTM_CAMPAIGN_PRESETS[0].url.includes("utm_source"));

console.log(`test-guide-pages: ok (${GUIDE_PAGES.length} pages)`);
