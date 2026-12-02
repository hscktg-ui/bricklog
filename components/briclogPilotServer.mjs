// Imported only by the route handler. No browser SDK, raw exceptions or URL properties.
import { buildBatch, isAllowed } from './briclogPilotCore.mjs';

const headers = { 'Cache-Control':'private, no-store', 'X-Robots-Tag':'noindex, nofollow' };
const answer = (status, state, more = {}) =>
    Response.json({ state, ...more }, { status, headers });

export async function deliver(events, token, send = fetch) {
  if (!events.length || !/^phc_[a-zA-Z0-9_-]{25,150}$/.test(token || '')) return false;
  const stamp=new Date().toISOString();
  const r=await send('https://us.i.posthog.com/i/v1/analytics/events',{
    method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000),
    headers:{Authorization:'Bearer '+token, 'Content-Type':'application/json',
       'User-Agent':'briclog-server/1.0.0','PostHog-Sdk-Info':'briclog-server/1.0.0',
       'PostHog-Request-Id':crypto.randomUUID(),'PostHog-Attempt':'1',
       'PostHog-Request-Timestamp':stamp},
    body:JSON.stringify({created_at:stamp, batch:events})
  });
  if (!r.ok) return false;
  const ack=(await r.json()).results;
  // Fail closed. Do not retry a partial or unknown receipt, or send after withdrawal.
  return events.every(e => ack?.[e.uuid]?.result === 'ok');
}

export async function handlePost(req,services) {
  try {
    const origin=req.headers.get('origin');
    if (origin!=='https://briclog.ai' || req.headers.get('host')!=='briclog.ai' ||
        req.headers.get('sec-fetch-site')!=='same-origin') return answer(403,'blocked');
    if (!services.live()) return answer(503,'inactive');
    if ((req.headers.get('content-type')||'').split(';')[0]!=='application/json') return answer(415,'invalid');
    const raw=await req.text();
    if (raw.length>900) return answer(413,'invalid');
    let a;
    try { a=JSON.parse(raw); } catch {return answer(400,'invalid');}
    if (!isAllowed(a)) return answer(400,'invalid');
    if (a.op!=='stop' && (req.headers.get('dnt')==='1' || req.headers.get('sec-gpc')==='1')) return answer(403,'opt_out');
    const user=(a.op==='qa') ? null : await services.auth(req);
    if (a.op!=='qa' && (!user || user.id!==a.self || user.is_anonymous)) return answer(403,'ineligible');
    const who=user?.id??null;
    const valid=await services.claim(a.op,who,a);
    if(!valid) return answer(403,'ineligible');
    if(a.op==='stop')return answer(200,'stopped');
    const batch=buildBatch(a,valid);
    if(!batch.length) return answer(400,'invalid');
    if (who && !(await services.claim('check',who,{grant:a.grant||valid.grant}))?.valid) return answer(403,'ineligible');
    if (req.signal.aborted) return answer(409,'aborted');
    if(!await services.send(batch))return answer(503,'unconfirmed');
    return answer(200,'accepted',a.op==='allow'?{grant:valid.grant,sector:valid.sector}:{});
  } catch {return answer(503,'unconfirmed');}
}

// Without an armed one-use QA window, the button never sends an event to PostHog.
export function checkPage(){
  const nonce=crypto.randomUUID();
  return new Response(`<!doctype html><html lang="ko"><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>브릭로그 분석 수신 점검</title>
<main><h1>브릭로그 분석 수신 점검</h1><p>운영자가 허용한 시간에 한 번만 실행됩니다.
아래 버튼을 누르면 가상 문구로 클립보드를 바꾸고 PostHog 미국 서버에 일회성 QA 결과를 보냅니다. 매장 실적에는 포함되지 않습니다.</p>
<button type="button">가상 문구 복사와 수신 점검</button><p role="status"></p></main>
<script nonce="${nonce}">
document.querySelector('button').onclick = async function() {
  this.disabled=true;
  const msg=document.querySelector('[role=status]');
  let result='ok';
  if(navigator.doNotTrack==='1'||navigator.globalPrivacyControl===true){msg.textContent='수집 거부';return}
  try {await navigator.clipboard.writeText('브릭로그 복사 점검용 예시')}
  catch {result='clipboard_denied'}
  try {
    const res=await fetch(location.pathname,{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'qa',result})});
    const ack=await res.json();
    msg.textContent=(result==='ok'?'예시 복사 완료':'복사 실패')+' / '+ack.state;
  } catch {msg.textContent='수신 미확인'}
};
</script></html>`,{headers:{...headers,'Content-Type':'text/html; charset=utf-8',
    'Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; connect-src 'self'; frame-ancestors 'none'"}});
}
