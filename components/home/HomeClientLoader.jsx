"use client";

import dynamic from "next/dynamic";
import Logo from "@/components/Logo";
import styles from "./LiveLinkHero.module.css";

function InitialLanding() {
  return (
    <div id="briclog-initial-loading" aria-busy="true">
      <header className={styles.loadingHeader}><Logo showIcon wordmark="BRICLOG" iconSize={28} /></header>
      <section className={[styles.hero, styles.loadingHero].join(" ")} aria-label="브릭로그 시작 화면">
        <div className={styles.wrap}>
          <div className={styles.copy}>
            <p className={styles.eyebrow}><span aria-hidden="true" className={styles.brick} /> BRICLOG <span className={styles.divider} aria-hidden="true" /> LIVE LINK</p>
            <h1>한 번 만든 링크,<br /><em>계속 쌓이는 결과.</em></h1>
            <p className={styles.summary}>주소와 QR은 그대로, 고객 안내는 최신으로. 조회·지도 클릭·문의를 확인하고 다음 행동을 정하세요.</p>
            <p className={styles.loadingStatus} role="status"><span aria-hidden="true" /> 브릭로그를 여는 중…</p>
          </div>
          <div className={styles.loadingPreview} aria-hidden="true">
            <span /><span /><span /><span />
          </div>
        </div>
      </section>
    </div>
  );
}

const HomeClient = dynamic(() => import("@/components/home/HomeClient"), {
  ssr: false,
  loading: InitialLanding,
});

export default function HomeClientLoader({
  trendCatalog,
  initialQuery = "",
  initialCategory = "all",
}) {
  return (
    <HomeClient
      trendCatalog={trendCatalog}
      initialQuery={initialQuery}
      initialCategory={initialCategory}
    />
  );
}
