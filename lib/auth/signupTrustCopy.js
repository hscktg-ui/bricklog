/**
 * 가입 화면 — 브릭로그 문자 인증 vs 이메일 링크 안내 SSOT
 */
import { isBriclogFreeLaunchMode, FREE_LAUNCH_USER_MESSAGE } from "@/lib/billing/freeLaunchMode";

/**
 * @param {{
 *   phoneRequired: boolean,
 *   smsSenderLabel?: string,
 *   publicTestDraft?: { brandName?: string } | null,
 * }} input
 */
export function getSignupTrustCopy({
  phoneRequired,
  smsSenderLabel = "070-8844-7209",
  publicTestDraft = null,
}) {
  const planHint = isBriclogFreeLaunchMode()
    ? FREE_LAUNCH_USER_MESSAGE
    : "무료 플랜은 월 5회, 하루 2회까지 생성할 수 있습니다.";
  const brand = String(publicTestDraft?.brandName || "").trim();
  const draftHint = brand
    ? `같은 탭에서 가입하면 「${brand}」의 브랜드명·지역·주제를 다시 사용할 수 있습니다. 초안은 작업실에서 새로 만드세요.`
    : "";

  if (phoneRequired) {
    return {
      headline: "휴대폰 문자로 가입 확인",
      body: "가입 확인은 「[브릭로그]」 문자만 사용합니다. 이메일 인증 링크는 보내지 않습니다.",
      emailHint: "이메일은 로그인용입니다. 중복만 확인합니다.",
      smsHint: "휴대폰 번호는 계정당 하나만 등록됩니다. 이미 쓰인 번호는 가입·문자 인증이 차단됩니다.",
      planHint,
      onboardingHint:
        draftHint ||
        "작업실에서 고객 안내 링크와 QR을 만들거나 운영 기준을 등록해 기존 공지와 초안을 검수하세요.",
      workshopHint:
        "게시할 글은 직접 확인한 뒤 각 채널에 올려 주세요.",
    };
  }

  return {
    headline: "이메일·비밀번호로 가입",
    body: draftHint || "가입하면 작업실에서 고객 안내 링크와 QR을 만들고, 문의와 조회 기록을 관리하거나 안내글을 검수할 수 있습니다.",
    emailHint: "",
    smsHint: "",
    planHint,
    onboardingHint: "고객 링크를 관리하거나 현재 기준과 기존 공지를 비교해 보세요.",
    workshopHint: "외부 채널에 자동으로 게시되지 않습니다.",
  };
}
