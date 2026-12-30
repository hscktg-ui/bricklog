import assert from "node:assert/strict";
import { readFileSync as read } from "node:fs";
import { BRAND_META_TITLE, BRAND_META_DESCRIPTION, BRAND_LATEST_UPDATE } from "../lib/brand/copy.js";
import { LANDING_FAQ_ITEMS } from "../lib/landing/landingFaq.js";
import { parseDemoLink, makeLinkScenario } from "../lib/landing/linkScenario.mjs";
import { inspectPublicLink } from "../lib/landing/publicLinkCheck.mjs";

const hero = read("components/home/LiveLinkHero.jsx", "utf8");
const page = read("components/home/TrendLandingPage.jsx", "utf8");
const review = read("components/operations/ReviewHero.jsx", "utf8");
const seo = read("components/seo/SeoDiscoverabilityHero.jsx", "utf8");
const css = read("components/home/LiveLinkHero.module.css", "utf8");
const loader = read("components/home/HomeClientLoader.jsx", "utf8");
const appPage = read("app/page.js", "utf8");
assert.ok(loader.includes("loading: InitialLanding") && !loader.includes("loading: () => null"));
assert.ok(loader.includes("브릭로그를 여는 중…") && loader.includes('role="status"'));
assert.ok(loader.includes("Beyond") && !loader.includes("data-briclog-cta"));
assert.ok(appPage.includes("#briclog-initial-loading{display:none!important}"));
assert.ok(page.indexOf("<LiveLinkHero") < page.indexOf("<ReviewHero"));
assert.equal((hero.match(/<h1\b/g) ?? []).length, 2);
assert.ok(!review.includes("<h1>"));
assert.ok(hero.includes("가상 예시") && hero.includes("실제 고객 통계가 아니며 AI를 호출하지 않습니다"));
assert.ok(hero.includes("다음 행동 미리보기") && hero.includes("가상 기본 제안") && hero.includes("suggestion.review"));
assert.ok(hero.includes("가상 미답변") && hero.includes("7일 뒤 같은 경로의 클릭과 문의 비교"));
assert.ok(hero.includes('href="/live/grabgo?qa=1"') && hero.includes("onClick={onStart}"));
assert.ok(hero.includes("사례의 조회·클릭·문의는 실제 고객 통계와 분리된 테스트 통계로만 집계됩니다."), "QA case collection is disclosed truthfully");
assert.ok(!hero.includes("통계 수집 없이"), "QA case collects test-only events");
assert.ok(!hero.includes("fetch(") && !hero.includes("/api/live"));
assert.ok(hero.includes('id="quick-demo"') && hero.includes('id="briclog-own-link"'));
assert.ok(hero.includes('aria-label={t.submit}') && hero.includes('data-briclog-cta="start"'));
assert.ok(hero.includes("inspectPublicLink(url)") && !hero.includes("makeLinkScenario") && !hero.includes("scenario.targetViews") && !hero.includes("scenario.targetClicks"));
assert.ok(hero.includes("주소 형식만 확인했습니다") && hero.includes("매장 하나부터 여러 지점까지"));
assert.ok(hero.includes("inspectPublicLink(url)") && hero.includes("실제 사이트 데이터는 읽지 않아요.") && hero.includes("No website data is read."));
assert.ok(page.includes("briclog-entry-locale") && page.includes("Experience language") && hero.includes("lang={locale}"));
assert.ok(hero.includes("aria-invalid={!!error}") && hero.includes("실제 문의 전송·AI 호출 없음"));
assert.equal(parseDemoLink("https://example.com/store?token=demo-private#section").safeUrl, "https://example.com/store");
assert.deepEqual(makeLinkScenario("https://example.com/store?a=one#x"), makeLinkScenario("https://example.com/store?a=two#y"));
assert.notDeepEqual(makeLinkScenario("https://example.com/store"), makeLinkScenario("https://example.org/branch"));
for (const invalid of ["javascript:alert(1)", "https://user:pass@example.com", "https://127.0.0.1", "http://2130706433", "https://[::1]", "https://localhost", "https://shop.internal", "https://example.com:444", "https://exa\nmple.com", "https:example.com"]) assert.equal(parseDemoLink(invalid), null, invalid);
assert.equal(inspectPublicLink("https://example.com/shop").action, "check-destination");
assert.equal(inspectPublicLink("http://example.com/shop").action, "check-https");
assert.equal(inspectPublicLink("example.com/shop").scheme, "unspecified");
const safeCheck = inspectPublicLink("https://example.com/store?token=demo-private#section");
assert.equal(safeCheck.safeUrl, "https://example.com/store");
assert.equal(safeCheck.action, "check-parameters");
assert.ok(!JSON.stringify(safeCheck).includes("demo-private") && !JSON.stringify(safeCheck).includes("#section"));
assert.deepEqual(safeCheck, inspectPublicLink("https://example.com/store?required=foo#other"));
assert.equal(inspectPublicLink("https://example.com/?").hasExtra, true);
assert.deepEqual(Object.keys(safeCheck).sort(), ["action","hasExtra","host","safeUrl","scheme"]);
for(const invalid of ["javascript:alert(1)","https://user:pass@example.com","https://127.0.0.1","http://2130706433","https://[::1]","https://localhost","https://shop.internal","https://example.com:444","https://exa\nmple.com","https:example.com","file:///tmp/test", "example.com@localhost", "https://example.com\\@evil.test", "example", "https://" + "a".repeat(2049)]) assert.equal(inspectPublicLink(invalid),null,invalid);
assert.ok(hero.includes("무료 가입 후 내 링크 만들기") && hero.includes("가입 후 고객 안내 링크와 QR을 만들 수 있어요."));
assert.ok(hero.includes("Sign up free · Create my link"));
assert.ok(hero.includes("주소 형식을 확인했어요. 이제 내 링크를 만드세요.") && hero.includes("실제 페이지가 열리는지는 확인하지 않았어요."));
assert.ok(hero.includes("Format checked. Create your link.") && hero.includes("We did not check whether the page opens."));
assert.ok(!hero.includes("Confirm the address opens, then use one reusable customer link.") && !hero.includes("주소가 열리는지 확인하고 링크 하나로 안내하세요."));
assert.ok(hero.includes('className={styles.quietNext} data-briclog-cta="start"') && hero.includes('onClick={onStart} className={styles.quietNext}'));
// Users with no prior website can start using the existing owner path immediately,
// without inventing a URL, running a provider check or submitting the URL form.
assert.ok(hero.includes('하나의 링크와 QR로 안내하고, 조회·문의를 확인하세요.'));
assert.ok(hero.includes('Share updates with one reusable link and QR. Track views and inquiries.'));
assert.ok(loader.includes('하나의 링크와 QR로 안내하고, 조회·문의를 확인하세요.'));
const direct = hero.slice(hero.indexOf('<div className={styles.quietStartWithoutLink}>'),hero.indexOf('      )}\n    </section>'));
assert.ok(direct.includes('type="button" onClick={onStart} data-briclog-cta="start"'));
assert.ok(direct.includes('t.startWithoutLinkNote') && hero.includes('Sign-up and workspace are in Korean.'));
assert.ok(hero.indexOf('</form>') < hero.indexOf('<div className={styles.quietStartWithoutLink}>'));
assert.ok(page.includes('<LiveLinkHero onStart={() => openSignup("live_link")}'));
assert.ok(hero.includes('submitVisible: "링크 점검"') && hero.includes('submitVisible: "Check this link"'));
assert.ok(hero.includes('aria-hidden="true">{t.submitVisible}</span>'));
assert.ok(hero.includes('내 고객 링크 무료로 만들기') && hero.includes('Create my customer link · Free'));
assert.ok(css.includes('.quietStartWithoutLink button{display:flex;gap:8px;min-height:50px') && css.includes('width:100%;color:#fff;background:#155a42'));
assert.ok(css.includes('.quietInput input{width:0;min-width:0;flex:1') && css.includes('quietInput button:focus-visible'));

assert.ok(page.includes('useState("ko")') && hero.includes("실제 문의 전송·AI 호출 없음"));
assert.ok(!read("lib/landing/publicLinkCheck.mjs","utf8").includes("fetch("));
assert.ok(!hero.includes("고객으로 가격 문의하기"));
assert.ok(hero.includes('id="live-example"') && hero.includes("실제 문의 전송·AI 호출 없음"));
assert.ok(hero.includes("실제 매장 방문이나 구매") || hero.includes("방문 또는 구매 건수가 아닙니다"));
assert.ok(BRAND_META_TITLE.includes("고객 링크"));
assert.ok(BRAND_META_DESCRIPTION.includes("문의 접수"));
assert.ok(BRAND_LATEST_UPDATE.headline.includes("주간 분석"));
assert.ok(seo.includes("실제 매장 방문이나 구매와 구분"));
assert.ok(seo.includes("한 번 만든 링크, 계속 쌓이는 결과."));
// The duplicated, visually hidden SEO block must not trap keyboard focus.
assert.match(seo, /<section\b[^>]*id="briclog-seo-intro"[^>]*\binert\b/);
assert.ok(hero.includes("quietScreen") && hero.includes('window.location.hash = "quick-result"'));
const header = page.slice(page.indexOf("<header"), page.indexOf("</header>"));
assert.ok(!header.includes(">AI 트렌드<") && page.includes("AI 도구 디렉터리 보기"));
assert.ok(hero.includes("내 링크 만들기"));
assert.ok(page.includes('id="ai-tool-directory"') && page.includes('window.addEventListener("hashchange", navigateHash)'));
assert.ok(css.includes("@media(max-width:760px)") && css.includes("focus-visible"));
assert.ok(review.includes("작업실에서 이어가기"));
const publicTest = read("components/landing/public-test/PublicBrandTestSection.jsx", "utf8");
const sticky = read("components/landing/public-test/PublicTestSignupStickyBar.jsx", "utf8");
assert.ok(publicTest.includes("작업실에서 이어가기"));
assert.ok(sticky.includes('const cta = "작업실에서 이어가기"'));
const sales = LANDING_FAQ_ITEMS.find(x=>x.id==="live_sales").a;
assert.ok(sales.includes("브라우저에서만") && sales.includes("실시간 POS 연동") && sales.includes("아닙니다"));
assert.ok(LANDING_FAQ_ITEMS.find(x=>x.id==="live_metrics").a.includes("실제 매장 방문이나 구매를 뜻하지 않습니다"));
console.log("PASS · landing positioning, guest/owner paths, example isolation, SEO/FAQ metric boundaries and mobile rules");

const homeClient = read("components/home/HomeClient.jsx", "utf8");
// Exercise the actual guest callback bodies with synthetic React state. This
// tests the source transition, not a live Supabase sign-in or rendered browser.
function guestAuthState({ forceLanding = true, studio = false } = {}) {
  const state = { user: null, forceLanding, studio, authMode: null, loginSource: "auth_modal" };
  function getCallback(name) {
    const start = homeClient.indexOf("const " + name + " = useCallback(");
    const end = homeClient.indexOf(", []);", start);
    assert.ok(start >= 0 && end > start, name);
    const callback = homeClient.slice(start + ("const " + name + " = useCallback(").length, end);
    return new Function("setStudio", "setAuthMode", "setForceLanding", "setLoginSource",
      "recordSignupIntent", "recordLoginIntent", "return (" + callback + ");")(
      v => { state.studio=v; }, v => { state.authMode=v; }, v => { state.forceLanding=v; },
      v => { state.loginSource=v; }, () => {}, () => {});
  }
  return { state, openStart: getCallback("openStart"), openAuth: getCallback("openAuth"),
    render: () => !state.user || state.forceLanding ? "landing" : state.studio ? "studio" : "operations",
    authenticate: () => { state.user={ id:"synthetic" }; state.authMode=null; },
    cancel: () => { state.authMode=null; } };
}
assert.ok(homeClient.includes("if (!user || forceLanding)"), "real render branch inspected");
assert.ok(homeClient.includes('params.get("landing") === "1"') && homeClient.includes("setForceLanding(true)"), "explicit preview retained");
const liveGuest = guestAuthState();
liveGuest.openStart("live_link");
assert.equal(liveGuest.state.authMode, "signup");
assert.equal(liveGuest.render(), "landing", "guest sees signup until authenticated");
liveGuest.authenticate();
assert.equal(liveGuest.render(), "operations", "guest link signup from forced landing reaches operations after authentication");

const loginGuest = guestAuthState();
loginGuest.openAuth("login", "trend_home");
assert.equal(loginGuest.state.loginSource, "trend_home");
assert.equal(loginGuest.state.authMode, "login");
loginGuest.authenticate();
assert.equal(loginGuest.render(), "operations", "explicit guest login exits landing");

const sampleGuest = guestAuthState();
sampleGuest.openAuth("signup", "public_test");
assert.equal(sampleGuest.state.authMode, "signup");
sampleGuest.authenticate();
assert.equal(sampleGuest.render(), "studio", "public sample signup preserves studio destination");

const cancelled = guestAuthState();
cancelled.openStart("live_link");
cancelled.cancel();
assert.equal(cancelled.render(), "landing", "cancel or failed guest authentication remains landing, not operations");
const alreadyOrdinary = guestAuthState({forceLanding:false});
alreadyOrdinary.openStart("live_link");
alreadyOrdinary.authenticate();
assert.equal(alreadyOrdinary.render(), "operations", "ordinary landing remains unchanged");

// The deliberate preview callbacks and the direct auth query parsing retain
// their existing behavior; they do not use the guest callbacks.
assert.ok(homeClient.includes('onAuthOpen={user && forceLanding ? (_, source) => { setStudio(source === "public_test"); setForceLanding(false); } : openAuth}'));
assert.ok(homeClient.includes("onStart={user && forceLanding ? () => { setStudio(false); setForceLanding(false); } : openStart}"));
assert.ok(homeClient.includes('if (authParam === "login" || authParam === "signup")'));
assert.ok(homeClient.includes('setAuthMode(authParam === "signup" ? "signup" : "login")'));
console.log("PASS · guest auth source transitions, preview callbacks and explicit auth query preserved (synthetic)");
