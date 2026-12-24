import {requireAdminApi} from '@/lib/api/adminGuard';
import {createServiceSupabase} from '@/lib/supabase/server';
import {LINKS,EVENTS,seoul} from '@/lib/live/core.mjs';
import {respond,problem} from '@/lib/live/http';
import {pages} from '@/lib/live/weeklyData';
import {linkOverview} from '@/lib/admin/linkOverview.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const failed=()=>problem('링크 현황을 집계하지 못했습니다. 잠시 후 다시 확인하세요.',503);

export async function GET(request){
  const gate=await requireAdminApi(request);
  if(gate.denied||gate.rateLimited)return gate.denied||gate.rateLimited;
  const uid=gate.auth?.user?.id;
  if(!uid)return problem('확인할 수 없는 요청입니다.',404);
  try{
    const db=createServiceSupabase();
    if(!db)return failed();
    const now=Date.now();
    const [inventory,activity,pending,own]=await Promise.all([
      pages(()=>db.from(LINKS).select('slug,owner_id,published,fresh_until').order('slug')),
      pages(()=>db.from('briclog_live_counts').select('day,slug,source,qa,view,directions,website,question_open,inquiry')
        .gte('day',seoul(now-29*86400000)).lte('day',seoul(now)).order('day').order('slug').order('source').order('qa')),
      pages(()=>db.from(EVENTS).select('slug,qa,kind,created_at,answered_at').eq('kind','inquiry').eq('qa',false)
        .is('answered_at',null).gte('created_at',new Date(now-30*86400000).toISOString()).order('created_at').order('id')),
      pages(()=>db.from(LINKS).select('slug,owner_id,published,title,updated_at,fresh_until').eq('owner_id',uid).order('slug')),
    ]);
    const overview=linkOverview({uid,now,inventory,activity,pending,own});
    const revision=process.env.VERCEL_GIT_COMMIT_SHA||'';
    return respond({ok:true,overview,version:/^[a-f0-9]{40}$/.test(revision)?revision.slice(0,7):null});
  }catch{return failed()}
}
