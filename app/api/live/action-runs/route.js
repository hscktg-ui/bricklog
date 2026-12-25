import {requireVerifiedUser} from '@/lib/api/auth';
import {checkRateLimit} from '@/lib/api/rateLimit';
import {createServiceSupabase} from '@/lib/supabase/server';
import {bodyOf,problem,respond} from '@/lib/live/http';
import {INDEX,slugOK} from '@/lib/live/core.mjs';
import {goals} from '@/lib/live/weekly.mjs';

export const runtime='nodejs';
const failed=()=>problem('실행 기록을 확인하지 못했습니다. 최신 기록을 먼저 확인하세요.',503);
const uuid=/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
function valid(b){
  if(!b||!slugOK(b.slug)||b.slug===INDEX||typeof b.qa!=='boolean'||
    typeof b.goal!=='string'||!Object.hasOwn(goals,b.goal))return false;
  if(b.action==='cancel')return Object.keys(b).length===5&&typeof b.id==='string'&&uuid.test(b.id);
  return b.action==='start'&&Object.keys(b).length===6&&typeof b.code==='string'&&
    /^[a-z][a-z0-9_]{0,47}$/.test(b.code)&&typeof b.pickedAt==='string'&&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(b.pickedAt)&&Number.isFinite(Date.parse(b.pickedAt));
}

export async function POST(request){
  try{
    const uid=(await requireVerifiedUser(request))?.user?.id;
    if(!uid)return problem('로그인이 필요합니다.',401);
    const b=await bodyOf(request,1024);
    if(!valid(b))return problem('지점과 실행할 추천을 다시 확인하세요.');
    if(!checkRateLimit('live:record:'+uid,{windowMs:60000,max:40}).ok)
      return problem('잠시 후 다시 시도하세요.',429);
    const db=createServiceSupabase();
    if(!db)return failed();
    // Lock, owner check, offer check and timestamping are a single DB operation.
    const {error,data}=await db.rpc('briclog_change_action_run',{
      p_owner:uid,p_slug:b.slug,p_goal:b.goal,p_qa:b.qa,p_action:b.action,
      p_code:b.code??null,p_picked_at:b.pickedAt??null,p_id:b.id??null
    });
    if(error)return failed();
    if(data!==true)return problem('이미 처리했거나 추천이 변경되었습니다. 최신 기록을 확인하세요.',409);
    return respond({ok:true});
  }catch{return failed()}
}
