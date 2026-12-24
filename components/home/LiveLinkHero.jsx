"use client";

import { useState } from "react";
import { parseDemoLink, makeLinkScenario } from "@/lib/landing/linkScenario.mjs";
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

function QuickExperience({ onStart }) {
  const [url, setUrl] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const scenario = submitted ? makeLinkScenario(url) : null;
  function submit(event) {
    event.preventDefault();
    if (submitted) { onStart(); return; }
    const parsed = parseDemoLink(url);
    if (!parsed) {
      setError("https:// 또는 http://로 시작하는 공개 웹사이트 주소를 입력해 주세요. 로그인 정보나 내부 주소는 사용할 수 없습니다.");
      return;
    }
    setUrl(parsed.safeUrl);
    setError("");
    setSubmitted(true);
  }
  return (
    <section className={styles.quickCard} id="quick-demo" aria-label="내 링크로 체험하기">
      <div className={styles.quickTop}>
        <p className={styles.micro}>BRICLOG LINK CHECK</p>
        <span className={styles.badge}><span aria-hidden="true" /> {submitted ? "가상 체험 결과" : "무료 가상 체험"}</span>
      </div>
      <form className={styles.linkForm} onSubmit={submit} noValidate>
        <label className={styles.linkLabel} htmlFor="briclog-own-link">내 매장의 공개 링크</label>
        <p className={styles.linkInputNote} id="briclog-link-note">주소 문자열만 쓰는 가상 체험입니다. 실제 사이트·고객 데이터를 읽지 않으며 쿼리와 해시를 제외해요.</p>
        <div className={styles.linkInputWrap}>
          <input id="briclog-own-link" type="url" inputMode="url" autoComplete="url" spellCheck={false}
            placeholder="https://example.com/store" maxLength={2048} value={url}
            onChange={(event) => { setUrl(event.target.value); setSubmitted(false); setError(""); }}
            aria-invalid={!!error} aria-describedby={error ? "briclog-link-note briclog-link-error" : "briclog-link-note"} required />
        </div>
        {error && <p className={styles.linkError} id="briclog-link-error" role="alert">{error}</p>}
        {submitted && (
        <div className={styles.linkResult} id="briclog-link-result" role="status" aria-live="polite" aria-atomic="true">
          <div className={styles.linkHost}><span>입력한 주소</span><strong>{scenario.host}</strong></div>
          <div className={styles.linkResultGrid}>
            <section><small>가상 기준값 · 최근 7일 예시</small><strong>조회 {scenario.views}회 · 문의 버튼 클릭 {scenario.clicks}회</strong></section>
            <section><small>가상 제안 · 오늘 할 행동</small><strong>{scenario.action}</strong></section>
            <section><small>7일 뒤 목표 예시</small><strong>조회 {scenario.views} → {scenario.targetViews}회 · 문의 버튼 클릭 {scenario.clicks} → {scenario.targetClicks}회</strong></section>
          </div>
          <p className={styles.linkDisclaimer}>주소 문자열을 바탕으로 만든 가상 예시입니다. 실제 문의 전송·AI 호출 없음. 조회와 클릭은 문의 접수·방문·구매가 아니며 기준값과 목표치는 예측이나 보장이 아닙니다.</p>
        </div>
        )}
          <button type="submit" className={styles.quickPrimary} data-briclog-cta={submitted ? "start" : "experience"} aria-describedby={submitted ? "briclog-link-result" : "briclog-link-note"}>
            <span>{submitted ? "내 링크 만들기" : "가상 체험하기"}</span><span aria-hidden="true">→</span>
          </button>
      </form>
      <p className={styles.quickNote}>매장 하나부터 여러 지점까지, 링크별 고객 반응을 보고 오늘 할 일 하나를 정하세요.</p>
    </section>
  );
}
export default function LiveLinkHero({ onStart }) {
  const [selected, setSelected] = useState(0);
  const sample = examples[selected];
  return (
    <section id="landing-hero" className={styles.hero} aria-labelledby="live-hero-title">
      <div className={styles.wrap}>
        <div className={styles.copy}>
          <p className={styles.eyebrow}><span aria-hidden="true" className={styles.brick} /> BRICLOG <span className={styles.divider} aria-hidden="true" /> LIVE LINK</p>
          <h1 id="live-hero-title">한 번 만든 링크,<br /><em>계속 쌓이는 결과.</em></h1>
          <p className={styles.summary}>매장 하나부터 여러 지점까지, 고객 반응을 보고 오늘 할 행동 하나를 정하세요.</p>
          <div className={styles.quickLinks}>
            <a className={styles.quickTextLink} href="/live/grabgo?qa=1" target="_blank" rel="noopener noreferrer">실제 운영 사례 <span aria-hidden="true">↗</span></a>
            <a className={styles.quickTextLink} href="#live-example">전체 기능 체험 <span aria-hidden="true">↓</span></a>
          </div>
          <p className={styles.foot}>베타 기간 무료 · 실제 사례는 통계 수집 없이 열립니다.</p>
        </div>
        <QuickExperience onStart={onStart} />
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
