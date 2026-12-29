"use client";

import { useEffect, useRef, useState } from "react";
import { inspectPublicLink } from "@/lib/landing/publicLinkCheck.mjs";
import styles from "./LiveLinkHero.module.css";

const examples = [
  {
    label: "꽃집", name: "오늘의 꽃", slug: "flowers", topic: "가격",
    notices: [["졸업식 꽃다발", "한 다발에 2만 원이에요. 저녁 7시까지 열어요."],
      ["오늘 꽃다발은 모두 팔렸어요", "내일 오전 10시에 새 꽃다발을 만나요."]],
    destination: "정문을 지나 왼쪽 첫 번째 꽃집이에요.",
  },
  {
    label: "카페", name: "오후 커피", slug: "coffee", topic: "메뉴",
    notices: [["딸기 라떼가 나왔어요", "생딸기를 넣은 겨울 한정 메뉴예요. 한 잔에 6천 원입니다."],
      ["딸기 라떼는 오늘 품절이에요", "따뜻한 유자차는 저녁 8시까지 주문할 수 있어요."]],
    destination: "공원 입구 맞은편의 초록색 문을 찾으세요.",
  },
  {
    label: "강사", name: "소담 공방", slug: "class", topic: "일정",
    notices: [["토요일 수채화 수업", "오후 2시에 시작해요. 그림 도구는 공방에서 준비해요."],
      ["토요일 수업 시간을 변경했어요", "한 시간 늦춰 오후 3시에 시작해요. 장소는 같아요."]],
    destination: "건물 2층, 계단 오른편의 공방이에요.",
  },
  {
    label: "브랜드", name: "하루 문구", slug: "shop", topic: "배송", website: true,
    notices: [["새해 다이어리 예약", "금요일까지 주문하면 다음 주 월요일에 발송해요."],
      ["다이어리 발송을 시작했어요", "주문 내역에서 배송 상태를 확인해 주세요."]],
    destination: "브랜드 홈페이지의 주문 내역으로 연결되는 예시예요.",
  },
];

const initialVisit = { views: 1, clicks: 0, inquiries: 0, clicked: false, asked: false, message: "" };

// Illustrative browser-only criteria. Real recommendations use owned links and verified weekly activity.
function exampleAction(visit, action) {
  if (visit.inquiries) return {
    evidence: "가상 미답변 " + visit.inquiries + "건",
    headline: "먼저 들어온 문의부터 답변하기",
    review: "답변 후 남은 문의 수 다시 확인",
  };
  if (visit.clicks) return {
    evidence: "가상 " + action + " 클릭 " + visit.clicks + "회",
    headline: action === "지도" ? "고객이 찾아오는 길 점검하기" : "홈페이지에서 다음 단계 확인하기",
    review: "7일 뒤 같은 경로의 클릭과 문의 비교",
  };
  return {
    evidence: "가상 조회 " + visit.views + "회 · 문의 없음",
    headline: "고객이 링크를 만나는 장소 정하기",
    review: "7일 뒤 조회와 문의 접수 비교",
  };
}

function LinkDemo({ sample }) {
  const [changed, setChanged] = useState(false);
  const [visit, setVisit] = useState(initialVisit);
  const [title, detail] = sample.notices[changed ? 1 : 0];
  const action = sample.website ? "홈페이지" : "지도";
  const suggestion = exampleAction(visit, action);
  function changeNotice() {
    setChanged(!changed);
    setVisit(v => ({ ...v, message: "주소는 그대로예요. 안내 내용만 바뀌었어요." }));
  }
  function clickDestination() {
    setVisit(v => ({ ...v, clicks: v.clicks + (v.clicked ? 0 : 1), clicked: true,
      message: v.clicked ? "이 체험에서는 같은 고객의 반복 클릭을 한 번만 세요." : sample.destination }));
  }
  function ask() {
    setVisit(v => ({ ...v, inquiries: v.inquiries + (v.asked ? 0 : 1), asked: true,
      message: v.asked ? "다음 고객으로 바꾸면 다시 체험할 수 있어요." : sample.topic + " 문의를 체험했어요. 실제 전송은 없어요." }));
  }
  function nextVisitor() {
    setVisit(v => ({ ...v, views: v.views + 1, clicked: false, asked: false,
      message: "새 가상 고객이 같은 주소에서 최신 안내를 봤어요." }));
  }
  function reset() {
    setChanged(false);
    setVisit(initialVisit);
  }
  return (
    <>
      <div className={styles.preview}>
        <div className={styles.previewTop}>
          <span className={styles.mark} aria-hidden="true">↗</span>
          <div><strong>{sample.name}</strong><small>예시 주소 · /live/{sample.slug}</small></div>
          <button type="button" className={styles.change} onClick={changeNotice}>{changed ? "이전 공지 보기" : "공지 바꿔보기"}</button>
        </div>
        <div className={styles.notice} aria-live="polite" aria-atomic="true"><strong>{title}</strong><p>{detail}</p></div>
        <div className={styles.previewActions} role="group" aria-label="가상 고객으로 체험">
          <button type="button" onClick={clickDestination}>{action} 보기</button>
          <button type="button" onClick={ask}>{sample.topic} 문의</button>
        </div>
        <p className={styles.feedback} role="status">{visit.message || "첫 가상 고객이 링크를 열었어요. 버튼을 눌러 보세요."}</p>
      </div>
      <div className={styles.insights} aria-live="polite" aria-atomic="true">
        <div><small>조회</small><strong>{visit.views}회</strong></div>
        <div><small>{action} 클릭</small><strong>{visit.clicks}회</strong></div>
        <div><small>문의 접수</small><strong>{visit.inquiries}건</strong></div>
      </div>
      <div className={styles.controls}>
        <button type="button" onClick={reset}>처음부터</button>
        <button type="button" className={styles.next} onClick={nextVisitor}>다음 고객으로 보기 <span aria-hidden="true">→</span></button>
      </div>
      <div className={styles.nextAction} aria-live="polite" aria-atomic="true">
        <div className={styles.nextActionMeta}><span>다음 행동 미리보기</span><small>가상 기본 제안</small></div>
        <p>{suggestion.evidence}</p>
        <strong>{suggestion.headline}</strong>
        <small className={styles.nextReview}>다시 확인 · {suggestion.review}</small>
      </div>
      <p className={styles.demoNote}>예시 화면은 실제 고객 통계가 아니며 AI를 호출하지 않습니다. 조회·클릭은 방문 또는 구매 건수가 아닙니다.</p>
    </>
  );
}

const entryCopy = {
  en: {
    heading: <>Beyond <em>the link.</em></>, description: "Share updates with one reusable link and QR. Track views and inquiries.",
    label: "Your public website address", placeholder: "Website address",
    submit: "Check this link", submitVisible: "Check this link", note: "Address-format check only. No website data is read.",
    error: "Enter a public website address, for example shop.example.com or https://shop.example.com. Remove credentials and internal addresses.",
    back: "Another link", result: "LINK CHECK · Address format", observed: "What we can verify from your input",
    extra: "Query or fragment included", noExtra: "No query or fragment in the input",
    scheme: { http: "HTTP specified", https: "HTTPS specified", unspecified: "Protocol not specified (HTTPS assumed for format check)" },
    recommendation: "One next step",
    actions: {
      "check-https": ["Check whether your link supports HTTPS before sharing.", "The address uses HTTP. If the site supports HTTPS, confirm that version opens before sharing it with customers."],
      "check-parameters": ["Check which link details are necessary before sharing.", "The address contains extra parameters or a fragment. Keep details that are required to reach the right page; remove unnecessary or private information only after verifying the link still works."],
      "check-destination": ["Format checked. Create your link.", "Public address format, no extra parameters. We did not check whether the page opens. Sign up free to share one BRICLOG link and QR."],
    },
    disclaimer: "Only the address format was checked. The website, its availability and customer activity were not inspected. Query strings and fragments are not retained in the entry. No AI call or inquiry was sent.",
    startWithoutLink: "Create my customer link · Free", startWithoutLinkNote: "Sign-up and workspace are in Korean.",
    create: "Sign up free · Create my link", accountNote: "Create a customer link and QR after sign-up. Sign-up and workspace are currently in Korean.",
  },
  ko: {
    heading: <>Beyond <em>the link.</em></>, description: "하나의 링크와 QR로 안내하고, 조회·문의를 확인하세요.",
    label: "공개 웹사이트 주소", placeholder: "플레이스·홈페이지 주소",
    submit: "링크 점검하기", submitVisible: "링크 점검", note: "주소 형식만 확인합니다. 실제 사이트 데이터는 읽지 않아요.",
    error: "공개 웹사이트 주소를 입력해 주세요. 예: shop.example.com 또는 https://shop.example.com. 로그인 정보와 내부 주소는 사용할 수 없습니다.",
    back: "다른 링크", result: "LINK CHECK · 주소 형식 점검", observed: "입력 주소에서 확인한 사실",
    extra: "쿼리 또는 화면 위치 정보 포함", noExtra: "쿼리·화면 위치 정보 없음",
    scheme: { http: "HTTP 주소 형식", https: "HTTPS 주소 형식", unspecified: "프로토콜 미입력 (형식 점검은 HTTPS 기준)" },
    recommendation: "지금 할 일 하나",
    actions: {
      "check-https": ["공유하기 전에 HTTPS 주소를 확인하세요.", "HTTP로 입력한 주소입니다. 사이트가 HTTPS를 지원한다면, 그 주소가 실제로 열리는지 확인한 뒤 고객에게 공유하세요."],
      "check-parameters": ["공유에 필요한 주소 정보만 확인하세요.", "추가 정보가 포함되어 있습니다. 페이지 이동에 꼭 필요한 정보는 유지하고, 불필요하거나 비공개 정보는 제거해도 페이지가 열리는지 먼저 확인하세요."],
      "check-destination": ["주소 형식을 확인했어요. 이제 내 링크를 만드세요.", "추가 정보 없는 공개 주소 형식입니다. 실제 페이지가 열리는지는 확인하지 않았어요. 무료 가입 후 고객 안내를 하나의 브릭로그 링크와 QR로 공유할 수 있어요."],
    },
    disclaimer: "주소 형식만 확인했습니다. 사이트 열림·본문·고객 반응은 확인하지 않았으며, 입력에 포함된 쿼리와 해시는 보관하지 않습니다. 실제 문의 전송·AI 호출 없음.",
    startWithoutLink: "내 고객 링크 무료로 만들기", startWithoutLinkNote: null,
    create: "무료 가입 후 내 링크 만들기", accountNote: "가입 후 고객 안내 링크와 QR을 만들 수 있어요.",
  },
};

function QuickExperience({ onStart, locale }) {
  const t = entryCopy[locale] || entryCopy.en;
  const [url, setUrl] = useState("");
  const [check, setCheck] = useState(null);
  const [showResult, setShowResult] = useState(false);
  const [error, setError] = useState(false);
  const inputRef = useRef(null);
  const resultRef = useRef(null);
  const moved = useRef(false);
  useEffect(() => {
    function syncHash() {
      const next = window.location.hash === "#quick-result" && !!check;
      setShowResult(next);
      if (moved.current) requestAnimationFrame(() => {
        const target = next ? resultRef.current : inputRef.current;
        if (next || !window.location.hash || window.location.hash === "#quick-demo") {
          target?.focus({ preventScroll: true });
          document.querySelector("#quick-demo")?.scrollIntoView({ block: "start" });
        }
      });
    }
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [check]);
  function submit(event) {
    event.preventDefault();
    const parsed = inspectPublicLink(url);
    if (!parsed) {
      setError(true);
      inputRef.current?.focus();
      return;
    }
    setUrl(parsed.safeUrl);
    setCheck({ host: parsed.host, scheme: parsed.scheme, hasExtra: parsed.hasExtra, action: parsed.action });
    setError(false);
    moved.current = true;
    window.location.hash = "quick-result";
    setShowResult(true);
  }
  function returnToEntry() {
    window.location.hash = "quick-demo";
  }
  return (
    <section className={styles.quietScreen} id="quick-demo" lang={locale} aria-label={t.submit}>
      {showResult && check ? (
        <div className={styles.quietResult} id="quick-result">
          <button type="button" className={styles.quietBack} onClick={returnToEntry}>← {t.back}</button>
          <p className={styles.quietKicker}>{t.result}</p>
          <p className={styles.quietSignalLabel}>{t.recommendation}</p>
          <h1 id="live-hero-title" ref={resultRef} tabIndex={-1}>{t.actions[check.action][0]}</h1>
          <p className={styles.quietHost}>{check.host}</p>
          <div className={styles.checkEvidence} aria-label={t.observed}>
            <small>{t.observed}</small>
            <p>{t.scheme[check.scheme]} · {check.hasExtra ? t.extra : t.noExtra}</p>
            <p>{t.actions[check.action][1]}</p>
          </div>
          <p className={styles.quietDisclaimer}>{t.disclaimer}</p>
          <button type="button" onClick={onStart} className={styles.quietNext} data-briclog-cta="start">{t.create} <span aria-hidden="true">→</span></button>
          <small className={styles.quietAccountNote}>{t.accountNote}</small>
        </div>
      ) : (
        <div className={styles.quietCenter}>
          <h1 id="live-hero-title" lang="en">{t.heading}</h1>
          <p className={styles.quietDescription}>{t.description}</p>
          <form className={styles.quietForm} onSubmit={submit} noValidate>
            <label className={styles.quietVisuallyHidden} htmlFor="briclog-own-link">{t.label}</label>
            <div className={styles.quietInput}>
              <input ref={inputRef} id="briclog-own-link" type="url" inputMode="url" autoComplete="url" spellCheck={false}
                placeholder={t.placeholder} maxLength={2048} value={url}
                onChange={(event) => { setUrl(event.target.value); setError(false); }}
                aria-invalid={!!error} aria-describedby={error ? "briclog-link-note briclog-link-error" : "briclog-link-note"} required />
              <button type="submit" aria-label={t.submit} title={t.submit} data-briclog-cta="experience"><span aria-hidden="true">{t.submitVisible}</span><span aria-hidden="true">→</span></button>
            </div>
            {error && <p className={styles.linkError} id="briclog-link-error" role="alert">{t.error}</p>}
            <p className={styles.quietNote} id="briclog-link-note">{t.note}</p>
          </form>
          <div className={styles.quietStartWithoutLink}>
            <button type="button" onClick={onStart} data-briclog-cta="start">{t.startWithoutLink} <span aria-hidden="true">→</span></button>
            {t.startWithoutLinkNote && <small>{t.startWithoutLinkNote}</small>}
          </div>
        </div>
      )}
    </section>
  );
}

export default function LiveLinkHero({ onStart, locale = "ko" }) {
  const [selected, setSelected] = useState(0);
  const sample = examples[selected];
  return (
    <section id="landing-hero" className={styles.hero + " " + styles.quietHero} aria-label="브릭로그 고객 링크">
      <QuickExperience onStart={onStart} locale={locale} />
      <div className={styles.quietSupport} lang="ko">
        {locale === "en" && <p lang="en">More tools and guides (Korean)</p>}
        <p>매장 하나부터 여러 지점까지, 고객 반응을 보고 오늘 할 행동 하나를 정하세요.</p>
        <div>
          <a href="/live/grabgo?qa=1" target="_blank" rel="noopener noreferrer">실제 운영 사례 ↗</a>
          <a href="#live-example">전체 기능 체험 ↓</a>
          <a href="#landing-faq">FAQ</a>
          <a href="#ai-tool-directory">AI 도구 디렉터리</a>
          <a href="/guides">가이드</a>
        </div>
        <small>베타 기간 무료 · 사례의 조회·클릭·문의는 실제 고객 통계와 분리된 테스트 통계로만 집계됩니다.</small>
      </div>
      <div className={styles.flowHeading} id="live-workflow"><p className={styles.micro}>하나의 링크, 세 가지 변화</p><h2>공유가 끝이 아니라 시작.</h2></div><div className={styles.flow}>
        {[
          ["01","공유","같은 주소와 QR로 고객에게 최신 안내를 전달하세요."],
          ["02","확인","조회·지도 클릭·문의 접수를 지점과 경로별로 구분해 확인하세요."],
          ["03","개선","지점별 AI 추천에서 할 일 하나를 확인하고, 같은 지표로 결과를 비교하세요."],
        ].map(([num, title, detail]) => <article key={num}><span>{num}</span><h3>{title}</h3><p>{detail}</p></article>)}
      </div>
      <section className={styles.fullExperience} id="live-example" aria-label="전체 기능 체험">
        <div className={styles.fullIntro}><p className={styles.micro}>더 깊이 체험하기</p><h2>고객의 반응을 직접 확인하세요.</h2><p>업종을 바꾸고 공지를 수정하거나, 지도부터 문의까지 눌러 보세요. 모든 예시는 이 브라우저에서만 작동합니다.</p></div>
        <div className={styles.demo}>
          <div className={styles.demoTop}>
            <div><p className={styles.micro}>살아있는 링크 체험</p><h2>한 주소, 언제나 최신 안내</h2></div>
            <span className={styles.badge}><span aria-hidden="true" /> 가상 예시</span>
          </div>
          <div className={styles.choices} role="group" aria-label="업종별 링크 예시">
            {examples.map((example, idx) => <button key={example.label} type="button" aria-pressed={selected === idx} onClick={() => setSelected(idx)}>{example.label}</button>)}
          </div>
          <LinkDemo key={sample.slug} sample={sample} />
          <button type="button" onClick={onStart} className={styles.fullStart} data-briclog-cta="start">내 링크 만들기 <span aria-hidden="true">→</span></button>
        </div>
      </section>
    </section>
  );
}
