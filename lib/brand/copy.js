/**
 * BRICLOG 고객-facing 카피 — 단일 소스
 * 짧고, 한국어로 자연스럽게. 「쌓다」만 은유. AI·OS·운영도구 표현 금지.
 */

export const BRAND_VOICE = {
  metaphor:
    "오늘의 주제로 이야기 · 플레이스 · 인스타가 쌓입니다. 채널은 달라도 브랜드 목소리는 이어집니다.",
  promise:
    "조사하고 확인한 뒤, 복사해 각 앱에 붙이면 됩니다.",
  freeHook:
    "지금은 전 기능 무료입니다. 브랜드·지역·주제로 샘플을 먼저 맞춘 뒤, 작업실에서 운영 글을 이어가세요.",
};

/** 공개 제품 두 줄. 한 주제로 네 채널이 아니다. */
export const BRICLOG_PUBLIC_LINES = {
  operating: "이야기 · 플레이스 · 인스타",
  detail: "",
  chips: ["이야기", "플레이스", "인스타"],
  oneLiner: "운영 글 세 채널을 한 흐름으로 맞춥니다.",
};

/** 최상단·로고 옆 — 한 줄 */
export const BRICLOG_SLOGAN = "한 번 만든 링크, 계속 쌓이는 결과.";
export const BRICLOG_SLOGAN_SHORT = BRICLOG_SLOGAN;

export const BRAND_TAGLINE = BRICLOG_SLOGAN;

/** 푸터 보조 — 짧게 */
export const BRAND_PHILOSOPHY =
  "Discover. Understand. Apply. Create.";

/** 검색·OG·구조화 데이터 — 콘텐츠 제작 의도 우선, AI 트렌드는 보조 */
export const BRAND_META_TITLE =
  "브릭로그 | 고객 링크·QR·유입 분석";
export const BRAND_META_TITLE_SHORT = "BRICLOG";
export const BRAND_META_TITLE_KO = "브릭로그";
export const BRAND_META_DESCRIPTION =
  "고객 안내를 하나의 링크와 QR로 공유하고 수정하세요. 조회·지도 클릭·문의 접수, 지점별 주간 분석과 AI 운영 제안을 확인할 수 있습니다. 가입 없이 안내글 점검과 공개 링크 열람도 가능합니다.";
export const BRAND_META_DESCRIPTION_EN =
  "Share customer updates with a reusable link and QR code. Review link views, map clicks and inquiries by location, compare weekly activity and use AI action suggestions.";
export const BRAND_META_KEYWORDS =
  "브릭로그, BRICLOG, briclog.ai, 고객 링크, QR 코드, 유입 분석, 문의 관리, 지점별 주간 분석, AI 운영 제안, AI 블로그 글쓰기, 블로그 글 자동 생성, 스마트플레이스 소식 작성, 인스타그램 캡션 생성, 매장 콘텐츠 AI, 브랜드 마케팅 AI, 네이버 블로그, 스마트플레이스, 인스타그램, 지역 브랜드, AI 도구 순위, AI 트렌드, AI 순위, AI 랭킹, ChatGPT 순위, 제미니 순위, AI trend ranking, AI tools ranking";

/** 검색·랜딩 SSR에 노출 — 최신 업데이트 한 줄 */
export const BRAND_LATEST_UPDATE = {
  label: "2026년 12월 업데이트",
  headline: "살아있는 링크 · QR · 조회·문의 주간 분석",
  bullets: ["같은 주소·QR로 최신 고객 안내 공유", "조회·지도 클릭·문의 접수 구분", "지점별 주간 비교와 AI 운영 제안", "안내글 점검과 주간 AI 랭킹"],

};

export const SITE_FOOTER_TAGLINE = BRICLOG_SLOGAN;
export const SITE_FOOTER_DESCRIPTION = BRAND_PHILOSOPHY;

/** 요금제 표시명 (id: free | brand | studio) */
export const PLAN_DISPLAY_NAMES = {
  free: "무료",
  brand: "플러스",
  studio: "스튜디오",
};

/** 랜딩 하단 CTA */
export const LANDING_CTA_HEADLINE = "자주 쓰는 안내를 한곳에서";
export const LANDING_CTA_SUB = BRAND_VOICE.freeHook;
export const LANDING_CTA_PHILOSOPHY = "";
export const LANDING_CTA_FOOTNOTE =
  "지금은 전 기능 무료 · 결제 없이 작업실에서 이어가기";

/** 랜딩 전환 CTA — nav · hero · sticky · final 공통 */
export const LANDING_PRIMARY_CTA = "무료로 콘텐츠 만들기";
export const LANDING_PRIMARY_SUB =
  "가입 없이 미리보기 · 전체 초안 복사는 가입 후 작업실에서";
export const LANDING_SECONDARY_CTA = "AI 트렌드 살펴보기";
export const LANDING_LOGIN_HINT = "이미 쓰는 중이에요?";
export const LANDING_LOGIN_CTA = "로그인";
export const LANDING_NAV_START_CTA = "시작하기";
export const LANDING_NAV_SIGNUP_CTA = "작업실 만들기";
export const LANDING_FOOTER_SIGNUP_CTA = "작업실 만들기";

/** 샘플 성공 후 고정 가입 유도 */
export const PUBLIC_TEST_STICKY_SIGNUP_HEADLINE =
  "무료 체험 결과";
export const PUBLIC_TEST_STICKY_SIGNUP_CTA = "무료로 이 브랜드 작업실 열기";
export const PUBLIC_TEST_RESULT_SIGNUP_CTA =
  "무료 작업실에서 글쓰기";

/** 무료 테스트 결과 → 가입 설득 */
export const PUBLIC_TEST_SIGNUP_UNLOCKS = [
  "이번 달 운영 계획 초안",
  "전체 이야기·플레이스·인스타 초안",
  "브랜드 말투·지역 기억",
  "발행 준비도·맥락 점검",
];

export const LANDING_STATS_MODE_LABEL = {
  live: "실측 집계",
  seed: "베타 집계",
  fallback: "베타 집계",
};

export const LANDING_HERO_DEFAULT = {
  headline: "브랜드의 생각을,",
  headlineBreak: "콘텐츠로.",
  sub: "브랜드명·지역·주제만 넣으면 이야기·플레이스·인스타 초안이 한 흐름으로 나옵니다.",
  ideaFallback: "신메뉴 · 기념일 · 시즌 — 한 줄이면 됩니다.",
};

export const PUBLIC_TEST_HERO = {
  headline: "브랜드명 · 지역 · 주제",
  headlineBreak: "한 줄이면 샘플이 나옵니다",
  sub: "맥락 점검과 발행 준비도까지 포함한 미리보기입니다. 마음에 들면 이번 달 운영으로 이어가세요.",
  cta: LANDING_PRIMARY_CTA,
  signupSave: "지금 무료입니다. 이 브랜드 그대로 이번 달 운영을 작업실에서 이어가세요.",
  signupRecord: "방금 만든 샘플을 브랜드 운영 기록으로 이을까요?",
  signupPhilosophy:
    "작업실에 이으면 브랜드 말투·지난 글·운영 계획이 이어집니다. 지금은 전 기능 무료입니다.",
};

export const LANDING_PRICING_INTRO = "지금은 전 기능 무료";
export const LANDING_PRICING_SUB =
  "이야기 · 플레이스 · 인스타를 제한 없이 맞춰 보세요. 유료 플랜(플러스·스튜디오)은 결제 연동 후 순차 도입합니다.";

export const LANDING_HERO_MOBILE_TRUST = [
  "발행 전 점검",
  "운영 글 세 채널",
  "채널 톤 분리",
  "브랜드 기억",
];

export const LANDING_PAYMENT_BETA_NOTE =
  "지금은 스튜디오 전 기능을 무료로 이용할 수 있습니다. 표시된 유료 요금은 향후 결제 연동 시 적용될 예정이며, 현재는 청구되지 않습니다.";

export const LANDING_STATS_TITLE = "브릭로그에 쌓인 글";
export const LANDING_STATS_SUB = "";
