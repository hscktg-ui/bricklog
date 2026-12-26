import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LINK_CHECK_PAGES, LINK_CHECK_ROUTES, LINK_CHECK_ENTRY, LINK_CHECK_SUPPORT_EMAIL } from '../lib/legal/linkCheckPublic.mjs';
const files = Object.keys(LINK_CHECK_ROUTES);
assert.equal(files.length, 4);
assert.equal(LINK_CHECK_ENTRY, '/?landing=1#quick-demo');
assert.equal(LINK_CHECK_SUPPORT_EMAIL, 'support@briclog.ai');
for (const key of files) {
  const page = LINK_CHECK_PAGES[key];
  assert(page.title.ko && page.title.en && page.sections.length>=2);
  for(const part of page.sections) for(const lang of ['ko','en']) assert(part[lang].length===2 && part[lang].every(v=>v.trim().length>0));
  const route = new URL('../app'+LINK_CHECK_ROUTES[key]+'/page.js',import.meta.url);
  const source=fs.readFileSync(route,'utf8');
  assert(source.includes(`buildLinkCheckMetadata('${key}')`) && source.includes(`pageKey="${key}"`));
  assert(fs.readFileSync(new URL('../app/sitemap.js',import.meta.url),'utf8').includes(`path: "${LINK_CHECK_ROUTES[key]}"`));
}
assert.equal(LINK_CHECK_PAGES.support.fallback.href, '/terms');
assert(LINK_CHECK_PAGES.support.fallback.ko.includes('제14조') && LINK_CHECK_PAGES.support.fallback.en.includes('Article 14'));
assert(files.filter(key=>LINK_CHECK_PAGES[key].fallback).join(',')==='support');
const privacy=JSON.stringify(LINK_CHECK_PAGES.privacy);
assert(privacy.includes('별도로 수집·저장·전송하지 않습니다') && privacy.includes('does not separately collect, store or transmit') && privacy.includes('임의 URL로 직접 네트워크 요청을 보내지 않습니다') && privacy.includes('does not make direct network requests to arbitrary URLs') && privacy.includes('ChatGPT/OpenAI') && privacy.includes('does not make assertions here about the host platform’s retention period'));
const terms=JSON.stringify(LINK_CHECK_PAGES.terms);
assert(terms.includes('free') && terms.includes('no payment feature') && terms.includes('does not access accounts') && terms.includes('after sign-up') && terms.includes('업종별 규정 및 법적 요구사항') && terms.includes('applicable industry rules and legal requirements'));
const component=fs.readFileSync(new URL('../components/legal/LinkCheckPublicPage.jsx',import.meta.url),'utf8');
for (const href of ['/help','/privacy','/terms']) assert(component.includes(`href="${href}"`));
assert(component.includes('lang="ko"') && component.includes('lang="en"') && component.includes('id="landing-main"') && component.includes('aria-current') && component.includes('href="#link-check-ko"') && component.includes('href="#link-check-en"'));
assert(component.includes('page.fallback.href') && component.includes('page.fallback[lang]'));
assert(!/use client|fetch\(|localStorage|sessionStorage|supabase|analytics|trackEvent|sendBeacon/i.test(component));
console.log('PASS: 4 bilingual public route definitions, canonical metadata wiring, sitemap, separate privacy/terms scope, free entry, accessibility links and no new tracker');
