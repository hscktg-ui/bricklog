"use client";

import dynamic from "next/dynamic";
import Logo from "@/components/Logo";
import styles from "./LiveLinkHero.module.css";

function InitialLanding() {
  return (
    <div id="briclog-initial-loading" aria-busy="true">
      <header className={styles.loadingHeader}><Logo showIcon wordmark="BRICLOG" iconSize={28} /></header>
      <section className={[styles.hero, styles.loadingHero].join(" ")} aria-label="브릭로그 시작 화면">
        <div className={styles.quietScreen}>
          <div className={styles.quietCenter} lang="en">
            <h1 lang="en">Beyond <em>the link.</em></h1>
            <p className={styles.quietDescription} lang="ko">하나의 링크와 QR로 안내하고, 조회·문의를 확인하세요.</p>
            <p className={styles.quietLoading} role="status" lang="ko">브릭로그를 여는 중…</p>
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
