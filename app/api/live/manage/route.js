import { requireVerifiedUser } from '@/lib/api/auth';
import { createServiceSupabase } from '@/lib/supabase/server';
import { respond, problem, bodyOf, throttled } from '@/lib/live/http';
import { aggregate, readForm, seoul, LINKS, EVENTS, INDEX, publicFields } from '@/lib/live/core.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const unavailable=()=>problem('링크 작업실을 불러오지 못했습니다. 잠시 후 다시 확인하세요.',503);
async function context(request) {
  const who=await requireVerifiedUser(request);
  if(!who?.user?.id)return {error:problem('로그인 후 다시 시도하세요.',401)};
  const db=createServiceSupabase();
  return db?{db,uid:who.user.id}:{error:unavailable()};
}
async function pages(query) {
  const all=[];
  for(let from=0;;from+=500){
    const {data,error}=await query().range(from,from+499);
    if(error||!data)throw Error('stats read');
    all.push(...data);
    if(data.length<500)return all;
  }
}
export async function GET(request){
  try{
    const {db,uid,error}=await context(request);if(error)return error;
    const {data:mine,error:failed}=await db.from(LINKS).select('store_id,version,published,'+publicFields).eq('owner_id',uid).order('slug');
    if(failed||!mine)return unavailable();
    if(!mine.length)return respond({ok:true,links:[]});
    const now=Date.now(),slugs=mine.map(l=>l.slug);
    const [counts,questions]=await Promise.all([
      pages(()=>db.from('briclog_live_counts').select('*').in('slug',slugs).gte('day',seoul(now-29*86400000)).order('slug').order('day').order('source').order('qa')),
      pages(()=>db.from(EVENTS).select('id,slug,topic,created_at,answer,answered_at,qa').in('slug',slugs).eq('kind','inquiry')
        .gte('created_at',new Date(now-30*86400000).toISOString()).order('created_at',{ascending:false}).order('id'))
    ]);
    const links=mine.filter(l=>l.slug!==INDEX).map(l=>({...l,...aggregate(counts.filter(r=>r.slug===l.slug),now),questions:questions.filter(q=>q.slug===l.slug)}));
    const hub=slugs.includes(INDEX)?aggregate(counts.filter(r=>r.slug===INDEX),now):null;
    return respond({ok:true,links,hub});
  }catch{return unavailable()}
}
export async function POST(request){
  try{
    if(throttled(request,'owner',60))return problem('잠시 후 다시 시도하세요.',429);
    const {db,uid,error}=await context(request);if(error)return error;
    const b=await bodyOf(request,360000);
    if(!b)return problem('입력한 값과 사진 크기를 확인하세요.');
    if(b.action==='answer'){
      if(typeof b.id!=='string'||!/^[a-f0-9-]{36}$/.test(b.id)||typeof b.answer!=='string'||!b.answer.trim()||b.answer.length>400)return problem('답변 내용을 확인하세요.');
      const own=await db.from(LINKS).select('slug').eq('owner_id',uid);
      if(own.error)return unavailable();
      if(!own.data?.length)return problem('문의를 찾지 못했습니다.',404);
      const answer=await db.from(EVENTS).update({answer:b.answer.trim(),answered_at:new Date().toISOString()})
        .eq('id',b.id).in('slug',own.data.map(x=>x.slug)).eq('kind','inquiry')
        .gte('created_at',new Date(Date.now()-30*86400000).toISOString()).is('answered_at',null).select('id').maybeSingle();
      if(answer.error)return unavailable();
      if(!answer.data)return problem('이미 답변했거나 확인할 수 없는 문의입니다.',409);
      return respond({ok:true});
    }
    if(b.action!=='save'||typeof b.store_id!=='string'||b.store_id.length>100||!b.store_id||b.slug===INDEX)return problem('등록한 기준을 선택하세요.');
    const old=await db.from(LINKS).select('slug,version,image').eq('owner_id',uid).eq('store_id',b.store_id).maybeSingle();
    if(old.error)return unavailable();
    if(!old.data){
      const ops=await db.from('briclog_operations').select('workspace').eq('owner_id',uid).maybeSingle();
      if(ops.error)return unavailable();
      if(!ops.data?.workspace?.stores?.some(s=>s.id===b.store_id))return problem('먼저 작업실에 기준을 등록하세요.');
    }
    let fields;
    try{fields=readForm(b,old.data)}catch(e){return problem(e.message)}
    const q=old.data ? db.from(LINKS).update(fields).eq('owner_id',uid).eq('store_id',b.store_id).eq('slug',b.slug).eq('version',b.version)
      :db.from(LINKS).insert({...fields,owner_id:uid,store_id:b.store_id,slug:b.slug});
    const result=await q.select('version').maybeSingle();
    if(result.error?.code==='23505'||!result.data&&!result.error)return problem('이미 쓰는 주소이거나 다른 창에서 변경했습니다. 최신 내용을 확인하세요.',409);
    if(result.error)return unavailable();
    return respond({ok:true,version:result.data.version});
  }catch{return unavailable()}
}
