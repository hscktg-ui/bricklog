import {requireVerifiedUser} from '@/lib/api/auth';
import {checkRateLimit} from '@/lib/api/rateLimit';
import {createServiceSupabase} from '@/lib/supabase/server';
import {getOpenAIClient} from '@/lib/llm/openaiSdk';
import {buildChatCompletionCreateParams} from '@/lib/llm/openaiCompletionParams';
import {bodyOf,problem,respond} from '@/lib/live/http';
import {LINKS,EVENTS} from '@/lib/live/core.mjs';
import {pages,readCounts} from '@/lib/live/weeklyData';
import {readRuns,withHistory} from '@/lib/live/actionRuns.mjs';
import {currentPicks,recordPicks} from '@/lib/live/actionPicks';
import {actionRequest,makePlans,modelInput} from '@/lib/live/actions.mjs';

export const runtime='nodejs';
export const maxDuration=40;
const unavailable=()=>problem('지점 기록을 확인하지 못했습니다. 잠시 후 다시 불러와 주세요.',503);
const instructions=`매장별로 오늘 할 영업 행동을 하나씩 결정하세요. 각 슬롯의 choices 안에서 code를 하나만 선택하세요.
recent는 한국시간으로 오늘을 포함한 7일, previous는 직전 7일입니다. 지점 사이에 실적을 섞거나 고객 수, 매출, 구매, 실제 방문을 추정하지 마세요.
미답변이 최우선입니다. 그 다음에는 해당 지점의 구체적인 문의 주제에 직접 답하는 행동을 선택하세요.
문의가 한 건뿐이면 원인을 단정하지 말고 확인하기 쉬운 작은 변경을 고르세요. 문의가 없으면 열기와 접수 차이, 경로별 반응, 목표를 고려하세요.
기록이 전혀 없는 지점에서는 첫 반응을 측정하는 실험을 고르세요. 같은 조건의 여러 지점이라면 서로 다른 채널을 시도할 수 있습니다.
executionHistory는 같은 지점·같은 목표의 최근 실행 순서입니다. 첫 항목이 가장 최근입니다. completed가 거짓이면 집계 중이므로 성패를 판단하지 말고 다음에 검토할 후보를 고르세요.
완료한 실행은 직전 7일과 실행 후 7일의 같은 지표를 비교합니다. pending30은 추천 당시 미답변 잔여량과 24시간 뒤 잔여량입니다.
beforeTotal이나 afterTotal이 0이면 비교 근거가 부족합니다. 경로별 조회 이후 문의가 없으면 문의 방법을 보완하고, 기록이 전혀 없으면 다른 경로 실험을 고려하세요. 주제 문의 건수의 증감 자체를 좋고 나쁨으로 해석하지 마세요.
test가 참이면 검사용 가상 상황 안에서만 판단하세요. 선택 이유나 새로운 문구는 반환하지 마세요.`;

async function choose(batch,signal){
  try{
    const client=getOpenAIClient();
    if(!client)return null;
    const {input,schema}=modelInput(batch);
    const params=buildChatCompletionCreateParams({
      messages:[{role:'system',content:instructions},{role:'user',content:JSON.stringify(input)}],
      maxTokens:1800,store:false,responseFormat:{type:'json_schema',json_schema:{name:'branch_actions',strict:true,schema}}
    });
    const response=await client.responses.create(params,{timeout:24000,maxRetries:0,signal});
    if(response.status==='completed'&&response.output_text)return JSON.parse(response.output_text);
  }catch{ /* A rejected or incomplete selection must never be labelled as AI. */ }
  return null;
}

export async function POST(request){
  try{
    const auth=await requireVerifiedUser(request);
    const uid=auth?.user?.id;
    if(!uid)return problem('로그인이 필요합니다.',401);
    const body=await bodyOf(request,1024);
    if(!actionRequest(body))return problem('분석할 지점과 영업 목표를 확인하세요.');
    const {slugs,goal,qa,ai}=body;
    const limits=ai?[[60000,5],[3600000,24]]:[[60000,60]];
    for(const [windowMs,max] of limits){
      if(!checkRateLimit('live:actions:'+ai+':'+windowMs+':'+uid,{windowMs,max}).ok)
        return problem('요청이 많습니다. 잠시 후 다시 시도하세요.',429);
    }
    const db=createServiceSupabase();
    if(!db)return unavailable();
    // Both screens are owner-scoped. Admin access does not widen the AI data boundary.
    const {data:links,error}=await db.from(LINKS).select('slug,title,published,fresh_until,map_url')
      .eq('owner_id',uid).in('slug',slugs).order('slug');
    if(error||!links)return unavailable();
    if(links.length!==slugs.length||!slugs.every(s=>links.some(l=>l.slug===s)))
      return problem('분석할 지점을 찾을 수 없습니다.',404);
    const now=Date.now();
    const [history,counts,questions]=await Promise.all([
      readRuns(db,uid,slugs,qa,goal),
      readCounts(db,slugs,now,14),
      pages(()=>db.from(EVENTS).select('slug,topic,created_at,answered_at,qa').in('slug',slugs)
        .eq('kind','inquiry').eq('qa',qa).gte('created_at',new Date(now-30*86400000).toISOString())
        .lte('created_at',new Date(now).toISOString()).order('created_at').order('id'))
    ]);
    const batch=makePlans({links,counts,questions,qa,goal,now,runs:history.runs});
    const result=ai?await recordPicks(db,uid,batch,await choose(batch,request.signal))
      :await currentPicks(db,uid,batch);
    return respond(await withHistory(db,uid,batch,history.offers,result));
  }catch{return unavailable()}
}
