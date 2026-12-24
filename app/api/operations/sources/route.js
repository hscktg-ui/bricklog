import { requireVerifiedUser, isAdminEmail } from "@/lib/api/auth";
import { checkRateLimit } from "@/lib/api/rateLimit";
import { STORES } from "@/lib/operations/stores.mjs";
export const runtime='nodejs';
export const maxDuration=25;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
// No caller-provided URLs, headers, credentials or redirects. Extract only the
// visible store section, excluding adjacent locations and embedded scripts.
async function readStore(s) {
  const at=new Date().toISOString();
  try {
    const r=await fetch(s.url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(11000)});
    if(!r.ok||!r.headers.get('content-type')?.includes('text/html')) throw Error('unavailable');
    const html=await r.text();
    if(html.length>2500000)throw Error('large');
    const plain=html.replace(/<(script|style|noscript|svg|head)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
      .replace(/<!--[\s\S]*?-->/g,'').replace(/<\/?(?:p|section|address|h[1-6]|div|li|dt|dd|br|article|header|main)\b[^>]*>/gi,'\n')
      .replace(/<[^>]*>/g,'').replace(/&(?:nbsp|#160);/g,' ').replace(/&amp;/g,'&').replace(/[ \t]+/g,' ')
      .split(/\n\s*가까운 매장\s*\n/)[0].split('\n').map(t=>t.trim()).filter(Boolean).join('\n');
    const start=plain.indexOf(s.branch);
    const text=plain.slice(start);
    if(start<0||!text.includes('매장 정보')||!text.includes('결제'))throw Error('incomplete');
    if(text.length>5000)return {slug:s.slug,at,error:'원문이 길어 전체를 검수하지 못했습니다. 공식 홈페이지에서 직접 확인해 주세요.'};
    return {slug:s.slug,url:s.url,at,text};
  } catch {return {slug:s.slug,at,error:'페이지를 읽지 못했습니다. 원문을 직접 확인해 주세요.'};}
}
export async function POST(request) {
  let auth;
  try { auth=await requireVerifiedUser(request); }
  catch { return reply({userMessage:'로그인 확인에 실패했습니다. 잠시 후 다시 시도해 주세요.'},503); }
  if(auth?.error||!auth?.user?.id||!auth.user.email||!isAdminEmail(auth.user.email))return reply({userMessage:'관리자 계정에서 확인해 주세요.'},403);
  if(!checkRateLimit('ops-source:'+auth.user.id,{max:6,windowMs:60000}).ok)return reply({userMessage:'잠시 후 다시 점검해 주세요.'},429);
  return reply({ok:true,results:await Promise.all(STORES.map(readStore))});
}
