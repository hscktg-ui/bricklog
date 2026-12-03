// Public instructions only. No script, font service, identifiers or shared app telemetry.
// A static response also keeps this page out of the dashboard's client bundle.
export function guidePage() {
  return new Response(`<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>매장 담당자 참여 안내 | 브릭로그</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f7f8f5;color:#142c24;font:1rem/1.55 system-ui,"Apple SD Gothic Neo","Noto Sans CJK KR",sans-serif;word-break:keep-all;overflow-wrap:anywhere}
main{max-width:66rem;margin:auto;padding:1.5rem clamp(1.1rem,4vw,3rem) 3rem}
header,footer,.action{display:flex;align-items:center;justify-content:space-between;gap:1rem}
header{border-bottom:1px solid #cdd8d1;padding-bottom:1rem}
mark,header b{background:none;color:#00684d}
header b{font:800 1.22rem Arial,sans-serif;letter-spacing:.03em}
header span,.fine,footer{color:#456056;font-size:.875rem}
.grid{display:grid;grid-template-columns:1.05fr 1fr;gap:4rem;align-items:start;margin:clamp(2rem,8vh,5rem) 0 2.5rem}
.label{font-weight:650;font-size:.88rem;color:#00684d}
h1,h2,h3,p{margin:0}
h1{font-size:clamp(2rem,4.1vw,3.5rem);letter-spacing:-.055em;line-height:1.24;margin:.75rem 0 1.2rem}
h2,h3{font-size:1.1rem;letter-spacing:-.02em}
p{color:#40584e}
a{color:#00634a;text-underline-offset:.22em}
a:focus-visible,summary:focus-visible{outline:3px solid #2a6de0;outline-offset:4px}
.action{max-width:23rem;margin:1.6rem 0 .6rem;border-radius:.8rem;padding:.94rem 1.25rem;background:#00674b;color:white;font-weight:680;text-decoration:none}
.action:hover{background:#074739}
.panel{border:1px solid #dce3dc;border-radius:1.25rem;background:white;padding:clamp(1.15rem,3vw,2rem)}
ol{margin:0;padding:0;list-style:none}
li{display:grid;grid-template-columns:2.1rem auto;gap:.8rem;margin-bottom:1.35rem}
li b{background:#e4f6eb;color:#00654d;border-radius:50%;text-align:center;height:2.1rem;line-height:2.1rem;font-size:.9rem}
li p{margin-top:.35rem}
.pair{border-top:1px solid #dce3dc;padding-top:1.1rem}
.pair p{margin-top:.35rem;font-size:.93rem}
.pair b{color:#00654d;padding-right:.5rem}
details{border-top:1px solid #cdd8d1}
summary{cursor:pointer;padding:1rem 0;font-weight:600}
details p{padding-bottom:1rem;max-width:45rem}
footer{margin-top:1rem;flex-wrap:wrap}
@media(max-width:49rem){.grid{grid-template-columns:1fr;gap:1.5rem;margin:1.75rem 0}.action{max-width:none}header{flex-wrap:wrap}li{grid-template-columns:1.9rem auto}li b{height:1.9rem;line-height:1.9rem}main{padding-top:1.1rem}}
</style></head><body><main>
<header><b>BRICLOG</b><span>매장 담당자 참여 안내</span></header>
<div class="grid">
<section>
<div class="label">초대받은 매장 담당자용</div>
<h1>내 매장 글을 복사하고<br><mark>7일 안에 한 편 더</mark></h1>
<p>같은 브랜드에서 다른 소재의 글을 써 보세요. 처음이라면 작업실에서 내 매장을 선택하고 확인번호를 운영자에게 보여 주세요.</p>
<a class="action" href="/?pilot=1&amp;auth=login">작업실에서 내 매장 확인 <span aria-hidden="true">→</span></a>
<p class="fine">계정이 없으면 로그인 화면에서 가입할 수 있습니다.</p>
</section>
<section class="panel" aria-label="참여 순서">
<ol aria-label="세 단계">
<li><b aria-hidden="true">1</b><div><h2>매장 확인번호 보기</h2><p>작업실에서 ‘매장 실사용 참여’를 펼치세요. 번호는 계정과 매장에 따라 달라집니다.</p></div></li>
<li><b aria-hidden="true">2</b><div><h2>첫 글 전체 복사</h2><p>등록 확인 후 측정에 동의하면 소재를 선택할 수 있습니다. 매장 글을 생성·저장한 뒤 전체를 복사하세요.</p></div></li>
<li><b aria-hidden="true">3</b><div><h2>다른 소재로 다시 쓰기</h2><p>첫 복사부터 168시간 안에 새 글을 복사하세요. 새로 방문하면 이 페이지에서 작업실을 열어 주세요.</p></div></li>
</ol>
<div class="pair"><h3>이렇게 이어 써 보세요</h3>
<p><b>꽃집</b> 꽃다발 구매 방법 → 생화 보관법</p>
<p><b>가구점</b> 행사 안내 → 방문·체험 안내</p></div>
</section></div>
<details><summary>확인번호나 참여 메뉴가 보이지 않나요?</summary>
<p>로그인 후 작업실에 본인이 관리하는 매장을 저장하세요. 로그인 후 메뉴가 사라지면 이 페이지 버튼을 다시 누르세요. 맛보기와 추적 거부 설정이 켜진 브라우저에서는 측정 메뉴가 보이지 않습니다. 참여하지 않아도 서비스는 그대로 이용할 수 있습니다.</p></details>
<details><summary>어떤 정보가 기록되나요?</summary>
<p>확인번호를 보는 것만으로는 분석이 시작되지 않습니다. 등록 뒤 이번 방문의 미국 전송에 동의한 경우에만 PostHog에 가명 식별자와 소재, 복사 결과 등을 보냅니다. 글 원문과 확인번호는 보내지 않습니다. 예시 복사와 제목만 복사한 기록은 매장 실적에서 제외합니다. 실제 게시 여부는 별도로 확인합니다.</p></details>
<footer><span>측정은 작업실에서 언제든 중지할 수 있습니다.</span><a href="/privacy">개인정보 처리방침</a></footer>
</main></body></html>`, { headers: {
    "Content-Type":"text/html; charset=utf-8",
    "Cache-Control":"private, no-store",
    "X-Robots-Tag":"noindex, nofollow",
    "Referrer-Policy":"no-referrer",
    "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  } });
}
