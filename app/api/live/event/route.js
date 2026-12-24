import {randomBytes} from 'node:crypto';
import {createServiceSupabase} from '@/lib/supabase/server';
import {respond,problem,throttled,bodyOf,hash} from '@/lib/live/http';
import {KEYS,TOPICS,sourceOf,seoul,slugOK,LINKS,EVENTS,INDEX} from '@/lib/live/core.mjs';
export const runtime='nodejs';
const lifetime=30*86400;
const fields='topic,created_at,answer,answered_at';
const fail=()=>problem('연결이 원활하지 않습니다. 잠시 후 다시 시도해 주세요.',503);

export async function POST(request) {
  try{
    const data=await bodyOf(request,1500);
    if(!data||!slugOK(data.slug)||data.slug===INDEX||typeof data.qa!=='boolean')return problem('주소를 확인해 주세요.');
    const {qa,kind,topic,session}=data;
    const slug=data.slug==='grabgo'?INDEX:data.slug;
    if((kind!=='read'&&!KEYS.includes(kind))||(slug===INDEX&&kind!=='view')||
      typeof session!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(session))return problem('요청 내용을 확인해 주세요.');
    const inquiry=kind==='inquiry';
    if(inquiry&&!TOPICS.includes(topic))return problem('문의할 항목을 선택해 주세요.');
    if(throttled(request,inquiry?'ask':'events',inquiry?15:200))return problem('잠시 후 다시 시도해 주세요.',429);
    const key='briclog_q_'+(qa?'qa_':'live_')+slug;
    const token=request.cookies.get(key)?.value;
    const hasReceipt=token&&/^[a-f0-9]{64}$/.test(token);
    if(kind==='read'&&!hasReceipt)return respond({ok:true,receipt:null});
    const db=createServiceSupabase();if(!db)return fail();
    const found=await db.from(LINKS).select('map_url,website').eq('slug',slug).eq('published',true).maybeSingle();
    if(found.error)return fail();
    if(!found.data||(kind==='directions'&&!found.data.map_url)||(kind==='website'&&!found.data.website))return problem('공개 중인 안내를 찾지 못했습니다.',404);
    if((kind==='read'||inquiry)&&hasReceipt){
      const {data:prior,error}=await db.from(EVENTS).select(fields).eq('slug',slug).eq('qa',qa)
        .eq('kind','inquiry').eq('ticket_hash',hash(token)).gte('created_at',new Date(Date.now()-lifetime*1000).toISOString()).maybeSingle();
      if(error)return fail();
      const mayAsk=!!prior?.answered_at&&seoul(Date.parse(prior.created_at))!==seoul();
      if(kind==='read'||(prior&&!mayAsk))return respond({ok:true,receipt:prior?{...prior,mayAsk}:null});
    }
    const now=new Date();
    const ticket=inquiry?randomBytes(32).toString('hex'):null;
    const row={slug,kind,source:sourceOf(data.source),qa,created_at:now.toISOString(),
      session_key:hash([slug,seoul(+now),qa,session].join('/')),
      ...(inquiry?{topic,ticket_hash:hash(ticket)}:{})};
    const result=await db.from(EVENTS).insert(row);
    if(result.error?.code==='23505')return inquiry?problem('이미 접수한 문의입니다. 처음 요청한 브라우저에서 확인해 주세요.',409):respond({ok:true});
    if(result.error)return fail();
    if(!inquiry)return respond({ok:true});
    const response=respond({ok:true,receipt:{topic,created_at:row.created_at,answer:null,answered_at:null}});
    response.headers.append('Set-Cookie',key+'='+ticket+'; Path=/api/live/event; Max-Age='+lifetime+'; Secure; HttpOnly; SameSite=Lax');
    return response;
  }catch{return fail()}
}
