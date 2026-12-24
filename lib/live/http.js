import { checkRateLimit, getClientIp } from '@/lib/api/rateLimit';
import { createHash } from 'node:crypto';
export const hash=value=>createHash('sha256').update(value).digest('hex');
export const respond=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'}});
export const problem=(userMessage,status=400)=>respond({ok:false,userMessage},status);
export function throttled(request,bucket,max){
  return !checkRateLimit('live:'+bucket+':'+hash(getClientIp(request)),{max,windowMs:60000}).ok;
}
export async function bodyOf(request,limit) {
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||'')||Number(request.headers.get('content-length')||0)>limit||!request.body)return null;
  const origin=request.headers.get('origin');
  if(origin&&origin!==new URL(request.url).origin)return null;
  const stream=request.body.getReader();
  try{
    let n=0;const chunks=[];
    while(true){
      const {done,value}=await stream.read();if(done)break;
      n+=value.length;
      if(n>limit){await stream.cancel();return null}
      chunks.push(value);
    }
    const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return body&&typeof body==='object'&&!Array.isArray(body)?body:null;
  }catch{return null}finally{stream.releaseLock()}
}
