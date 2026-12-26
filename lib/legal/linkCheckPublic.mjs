// Public documentation for BRICLOG Link Check only; not the website's general policies.
export const LINK_CHECK_ROUTES = Object.freeze({
  overview: '/link-check', support: '/link-check/support',
  privacy: '/link-check/privacy', terms: '/link-check/terms',
});
export const LINK_CHECK_ENTRY = '/?landing=1#quick-demo';
export const LINK_CHECK_SUPPORT_EMAIL = 'support@briclog.ai';
export const LINK_CHECK_PAGES = {
  overview: {
    title: { ko: '브릭로그 링크 체크', en: 'BRICLOG Link Check' },
    description: '무료 공개 고객 링크 점검 · QR 안내 | Free public link review and QR guidance',
    sections: [
      { ko: ['Beyond the link.', '공개 고객 안내 링크 하나 또는 직접 제공한 공개 안내문을 점검하고, 근거가 있는 개선안 한 가지를 제안합니다. 주소 형식만 확인한 경우 사이트 내용·안전성·접근 여부를 확인했다고 표시하지 않습니다.'], en: ['Beyond the link.', 'Review one public customer-facing link or supplied public copy and get one evidence-based improvement. A format-only check is not confirmation of the destination’s content, safety or accessibility.'] },
      { ko: ['사용 방법', '공개 URL 또는 안내문을 제공하세요. 확인 범위와 고객의 다음 행동을 구분하여 안내합니다. 실제 정보가 부족하면 질문하며 방문·클릭·문의·매출·검색 순위를 추정하거나 보장하지 않습니다.'], en: ['How to use it', 'Provide a public URL or public-facing copy. We distinguish the scope of the review from the suggested next action. If facts are missing, we ask rather than invent them or guarantee traffic, inquiries, revenue or search ranking.'] },
      { ko: ['무료 이용 및 다음 단계', 'Link Check는 무료 ChatGPT용 스킬이며 구매·결제 기능과 원격 MCP 서버, BRICLOG 계정 연동이 없습니다. 가입 없이 BRICLOG 웹의 주소 형식을 점검할 수 있습니다. 실제 고객 링크·QR의 생성 및 수정은 BRICLOG 웹에 회원가입한 뒤 별도로 진행합니다.'], en: ['Free use and next steps', 'Link Check is a free ChatGPT skill with no purchase or payment function, remote MCP server or BRICLOG account connection. BRICLOG’s web address-format check is available without signing up. Creating and editing actual customer links and QR codes requires signing up on the BRICLOG website.'] },
    ],
  },
  support: {
    title: { ko: '링크 체크 지원', en: 'Link Check support' },
    description: 'BRICLOG Link Check 지원 및 문의 | Help and contact for the free skill',
    fallback: { href: '/terms', ko: '기존 BRICLOG 웹 이용약관의 공식 사업자 연락처(제14조)에서도 문의할 수 있습니다.', en: 'You can also contact the official business contact listed in Article 14 of the existing BRICLOG website terms.' },
    sections: [
      { ko: ['점검 범위 안내', '본문 미확인이라고 표시되면 실제 공개 사이트의 내용이나 접속 상태는 검사되지 않았습니다. 로그인·결제·개인정보가 포함된 링크 대신 공개 안내문 또는 공개 URL을 제공하세요.'], en: ['What was checked', 'If the result says the content was not verified, the actual website content or availability was not checked. Provide public copy or a public URL, not login, payment or personal-information links.'] },
      { ko: ['도움이 필요할 때', 'BRICLOG 웹 도움말에서 고객 링크·QR·안내글 점검을 확인할 수 있습니다. Link Check 문의는 아래 이메일로 보내 주세요. 실제 고객 링크와 QR은 BRICLOG 웹에서 관리하며 이 스킬이 자동으로 발급하거나 수정하지 않습니다.'], en: ['Getting help', 'See BRICLOG’s web help for customer links, QR codes and notice review. Contact the email below for Link Check support. Actual customer links and QR codes are managed on the BRICLOG website, not issued or edited automatically by this skill.'] },
    ],
  },
  privacy: {
    title: { ko: '링크 체크 개인정보 안내', en: 'Link Check privacy policy' },
    description: 'BRICLOG Link Check 스킬별 개인정보 처리 범위 | Privacy scope for the ChatGPT skill',
    sections: [
      { ko: ['Link Check와 BRICLOG 웹의 구분', '해신이 제공하는 BRICLOG Link Check는 사용자가 대화에 입력한 공개 URL 또는 공개 안내문의 개선을 돕는 ChatGPT용 스킬입니다. 해신은 이 스킬의 ChatGPT 대화 입력 및 로그를 별도로 수집·저장·전송하지 않습니다. 별도 원격 MCP 서버, BRICLOG 계정 연동이나 외부 고객 데이터 조회·저장 기능은 포함되어 있지 않습니다.'], en: ['Link Check and the BRICLOG website', 'BRICLOG Link Check, provided by Haeshin (해신), is a ChatGPT skill for reviewing public URLs or public copy supplied in conversation. Haeshin does not separately collect, store or transmit the skill’s ChatGPT conversation inputs or logs. The skill contains no separate remote MCP server, BRICLOG account connection or external customer-data retrieval or storage feature.'] },
      { ko: ['주소 점검 및 공개 정보 확인', '주소 형식 점검 스크립트는 네트워크 요청을 하지 않으며 원본 URL을 결과에 출력하거나 파일로 저장하지 않도록 구현되어 있습니다. 실제 공개 콘텐츠 확인을 요청한 경우 허용된 읽기 전용 공개 정보 도구를 사용할 수 있고 확인 범위를 명시합니다. 임의 URL로 직접 네트워크 요청을 보내지 않습니다. 로그인·비공개 주소, 비밀 토큰, 고객 개인정보를 입력하지 마세요.'], en: ['Address checks and public information', 'The address-format script does not make network requests and is designed not to echo the original URL or save it to a file. If actual public content review is requested, an authorized read-only public information tool may be used, with the verified scope disclosed. The skill does not make direct network requests to arbitrary URLs. Do not enter logins, private URLs, secret tokens or customer personal information.'] },
      { ko: ['ChatGPT와 별도 웹 서비스', 'ChatGPT 대화와 호스트 도구에는 이용 중인 ChatGPT/OpenAI 정책 및 계정 설정이 적용됩니다. 해신은 호스트 플랫폼의 보유기간이나 삭제 조치 등을 이 페이지에서 단정하지 않습니다. BRICLOG 웹 사이트를 직접 방문하거나 회원가입해 웹 기능을 이용할 때에는 아래 기존 웹 개인정보처리방침이 적용됩니다. 문의는 고객 지원 연락처로 보내 주세요.'], en: ['ChatGPT and the separate web service', 'ChatGPT conversations and host tools are subject to the applicable ChatGPT/OpenAI policies and account settings. Haeshin does not make assertions here about the host platform’s retention period or deletion actions. Visiting or signing up for the separate BRICLOG website is governed by the existing website privacy policy linked below. Contact support with any questions.'] },
    ],
  },
  terms: {
    title: { ko: '링크 체크 이용약관', en: 'Link Check terms of service' },
    description: 'BRICLOG Link Check 스킬의 이용 범위 | Terms for the free ChatGPT skill',
    sections: [
      { ko: ['서비스 범위', '해신이 제공하는 BRICLOG Link Check는 공개 고객 안내 링크와 안내문을 점검하는 무료 보조 스킬입니다. 계정 접근, 구매·결제, 고객 연락, 예약, 게시, 실제 링크 또는 QR 발급·수정을 대신 실행하지 않습니다.'], en: ['Scope of the service', 'BRICLOG Link Check, provided by Haeshin (해신), is a free assistance skill for reviewing public customer-facing links and copy. It does not access accounts or carry out purchases, payments, customer contact, reservations, publishing, or issuing or editing actual links or QR codes.'] },
      { ko: ['확인 및 제안의 한계', '사용자는 입력의 정확성, 공개 여부 및 제공 권한을 확인하고 제안을 게시·사용하기 전에 사실관계와 적용되는 업종별 규정 및 법적 요구사항을 확인해야 합니다. URL 형식 적합 여부는 실제 사이트 내용·접근·보안 검증과 동일하지 않습니다. 검색 노출, 방문, 문의, 전환 또는 매출을 보장하지 않습니다.'], en: ['Limits of the review', 'Users should verify the accuracy and public status of inputs and their right to provide them, and verify facts and applicable industry rules and legal requirements before use or publication. Valid URL format is not the same as verifying a site’s content, availability or security. Search visibility, visits, inquiries, conversion and revenue are not guaranteed.'] },
      { ko: ['무료 스킬과 웹 서비스', '이 스킬 자체는 무료이며 결제 기능이 없습니다. ChatGPT 이용 조건은 별도로 적용될 수 있습니다. 실제 고객 링크·QR 생성 및 관리는 가입 후 BRICLOG 웹에서 별도로 이루어지며 아래 기존 웹 이용약관과 해당 웹 화면의 안내가 적용됩니다.'], en: ['Free skill and separate web service', 'The skill is free and has no payment feature. ChatGPT’s terms of use may apply separately. Actual customer-link and QR creation and management take place on the BRICLOG website after sign-up, subject to the existing website terms and its displayed conditions.'] },
    ],
  },
};
