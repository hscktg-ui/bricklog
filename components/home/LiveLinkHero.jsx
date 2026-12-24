"use client";

import { useState } from "react";
import styles from "./LiveLinkHero.module.css";

const examples = [
  { label: "꽃집", name: "오늘의 꽃", notice: "졸업식 꽃다발 안내", detail: "새 소식과 가격을 같은 주소에서 수정합니다.", action: "매장 위치" },
  { label: "카페", name: "오늘의 메뉴", notice: "시즌 음료 안내", detail: "메뉴 변경이나 품절 안내를 갱신합니다.", action: "매장 위치" },
  { label: "강사", name: "이번 주 수업", notice: "수업 및 일정 안내", detail: "신청할 수 있는 일정과 안내를 관리합니다.", action: "수업 문의" },
  { label: "브랜드", name: "브랜드 소식", notice: "새 소식과 상품 안내", detail: "채널마다 같은 최신 안내를 공유합니다.", action: "홈페이지" },
];

export default function LiveLinkHero({ onStart }) {
  const [selected, setSelected] = useState(0);
  const sample = examples[selected];
  return (
    <section id="landing-hero" className={styles.hero} aria-labelledby="live-hero-title">
      <div className={styles.wrap}>
        <div className={styles.copy}>
          <p className={styles.eyebrow}>BRICLOG <span /> 살아있는 링크</p>
          <h1 id="live-hero-title">한 번 만든 링크,<br /><em>계속 쌓이는 결과.</em></h1>
          <p className={styles.summary}>주소와 QR은 그대로, 고객 안내만 새롭게. 조회·지도 클릭·문의 접수를 지점과 경로별로 확인하고 주간 분석으로 다음 행동을 정하세요.</p>
          <div className={styles.actions}>
            <button type="button" onClick={onStart} className={styles.primary} data-briclog-cta="start">무료 작업실 시작 <span aria-hidden="true">→</span></button>
            <a href="#live-example" className={styles.secondary}>가입 없이 예시 보기 <span aria-hidden="true">↓</span></a>
          </div>
          <p className={styles.foot}>베타 기간 무료 · 로그인 후 작업실의 고객 링크 메뉴에서 시작</p>
          <a className={styles.caseLink} href="/live/grabgo?qa=1" target="_blank" rel="noopener noreferrer">실제 운영 사례 · 그랩앤고플라워 (통계 제외) ↗</a>
        </div>
        <div id="live-example" className={styles.demo}>
          <div className={styles.demoTop}>
            <div><p className={styles.micro}>살아있는 링크 체험</p><h2>한 주소, 언제나 최신 안내</h2></div>
            <span className={styles.badge}>가상 예시</span>
          </div>
          <div className={styles.choices} role="group" aria-label="업종별 링크 예시">
            {examples.map((example, idx) => <button key={example.label} type="button" aria-pressed={selected === idx} onClick={() => setSelected(idx)}>{example.label}</button>)}
          </div>
          <div className={styles.preview} aria-live="polite">
            <div className={styles.previewTop}><span className={styles.mark} aria-hidden="true">↗</span><div><strong>{sample.name}</strong><small>공유하는 고객 화면 예시</small></div><span className={styles.active}>공개 안내</span></div>
            <div className={styles.notice}><strong>{sample.notice}</strong><p>{sample.detail}</p></div>
            <div className={styles.previewActions}><span>{sample.action}</span><span>문의 안내</span></div>
          </div>
          <div className={styles.insights}>
            <div><strong>조회</strong><small>링크 반응</small></div>
            <div><strong>지도 클릭</strong><small>길찾기 관심</small></div>
            <div><strong>문의 접수</strong><small>고객 질문</small></div>
          </div>
          <p className={styles.demoNote}>예시 화면은 실제 고객 통계가 아닙니다. 조회·클릭은 방문 또는 구매 건수가 아닙니다.</p>
        </div>
      </div>
      <div className={styles.flow} id="live-workflow">
        {[
          ["01","공유","같은 주소와 QR로 고객에게 최신 안내를 전달하세요."],
          ["02","확인","조회·지도 클릭·문의 접수를 지점과 경로별로 구분해 확인하세요."],
          ["03","개선","주간 비교와 AI 운영 제안을 참고해 다음 안내를 준비하세요."],
        ].map(([num, title, detail]) => <article key={num}><span>{num}</span><h2>{title}</h2><p>{detail}</p></article>)}
      </div>
    </section>
  );
}
