import Logo from '@/components/Logo';
import { buildLegalPageMetadata } from '@/lib/brand/seo';
import { LINK_CHECK_PAGES, LINK_CHECK_ROUTES, LINK_CHECK_ENTRY, LINK_CHECK_SUPPORT_EMAIL } from '@/lib/legal/linkCheckPublic.mjs';

export function buildLinkCheckMetadata(key) {
  const page = LINK_CHECK_PAGES[key];
  return buildLegalPageMetadata({ title: `${page.title.en} | ${page.title.ko}`, description: page.description, path: LINK_CHECK_ROUTES[key] });
}

export default function LinkCheckPublicPage({ pageKey }) {
  const page = LINK_CHECK_PAGES[pageKey];
  return (
    <main id="landing-main" className="flex-1 bg-[#fcfcfa] text-[#171d19]">
      <header className="border-b border-[#dde4dc]">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <a href="/" aria-label="BRICLOG 홈 / Home"><Logo showIcon iconSize={24} wordmark="BRICLOG" /></a>
          <a href={LINK_CHECK_ENTRY} className="inline-flex min-h-11 items-center text-sm font-semibold text-[#155a42] underline underline-offset-4">무료 점검 / Free check →</a>
        </div>
      </header>
      <div className="mx-auto max-w-4xl px-5 py-12 sm:px-8 sm:py-16">
        <p className="text-sm font-semibold text-[#155a42]">Beyond the link.</p>
        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-5xl"><span lang="en">{page.title.en}</span></h1>
        <p lang="ko" className="mt-3 text-xl font-medium text-[#53635b]">{page.title.ko}</p>
        <nav aria-label="Link Check documentation / 링크 체크 안내" className="mt-8 flex flex-wrap gap-x-5 gap-y-2 border-y border-[#dde4dc] py-3 text-sm">
          {Object.entries(LINK_CHECK_ROUTES).map(([key, href]) => <a key={key} href={href} aria-current={pageKey === key ? 'page' : undefined} className="inline-flex min-h-11 items-center font-semibold text-[#155a42] underline-offset-4 hover:underline aria-[current=page]:underline">{LINK_CHECK_PAGES[key].title.ko} / {key === 'overview' ? 'Overview' : key[0].toUpperCase()+key.slice(1)}</a>)}
        </nav>
        <nav aria-label="Document language / 문서 언어" className="mt-5 flex gap-5 text-sm font-semibold text-[#155a42]">
          <a href="#link-check-ko" lang="ko" className="inline-flex min-h-11 items-center underline underline-offset-4">한국어</a>
          <a href="#link-check-en" lang="en" className="inline-flex min-h-11 items-center underline underline-offset-4">English</a>
        </nav>
        {['ko', 'en'].map((lang) => <section key={lang} lang={lang} id={`link-check-${lang}`} aria-labelledby={`link-check-${lang}-heading`} className="mt-10 scroll-mt-4 space-y-8 border-b border-[#dde4dc] pb-10">
          <h2 id={`link-check-${lang}-heading`} className="text-2xl font-bold">{lang === 'ko' ? page.title.ko : page.title.en}</h2>
          {page.sections.map((part, i) => <section key={i} aria-labelledby={`link-check-${lang}-section-${i}`} className="space-y-3">
            <h3 id={`link-check-${lang}-section-${i}`} className="text-lg font-semibold">{part[lang][0]}</h3>
            <p className="break-words text-base leading-relaxed text-[#53635b]">{part[lang][1]}</p>
          </section>)}
          {page.fallback && <p className="text-sm leading-relaxed"><a href={page.fallback.href} className="font-semibold text-[#155a42] underline underline-offset-4">{page.fallback[lang]}</a></p>}
        </section>)}
        <div className="mt-7 flex flex-col items-start gap-4 text-sm text-[#155a42]">
          <a className="inline-flex min-h-11 items-center rounded-lg bg-[#155a42] px-4 py-2 font-semibold text-white" href={LINK_CHECK_ENTRY}>무료 링크 점검 / Free Link Check →</a>
          <a className="underline underline-offset-4" href="/help">BRICLOG 웹 도움말 / Website help</a>
          <a className="underline underline-offset-4" href="/privacy">기존 웹 개인정보처리방침 / Website privacy policy</a>
          <a className="underline underline-offset-4" href="/terms">기존 웹 이용약관 / Website terms</a>
          <a className="underline underline-offset-4" href={`mailto:${LINK_CHECK_SUPPORT_EMAIL}`}>{LINK_CHECK_SUPPORT_EMAIL}</a>
        </div>
        <p className="mt-10 text-sm text-[#53635b]">© BRICLOG · 해신 / Haeshin</p>
      </div>
    </main>
  );
}
