import {requireVerifiedUser} from '@/lib/api/auth';
import {checkRateLimit} from '@/lib/api/rateLimit';
import {createServiceSupabase} from '@/lib/supabase/server';
import {getOpenAIClient} from '@/lib/llm/openaiSdk';
import {buildChatCompletionCreateParams} from '@/lib/llm/openaiCompletionParams';
import {bodyOf,problem,respond} from '@/lib/live/http';
import {INDEX,slugOK} from '@/lib/live/core.mjs';
import {forAnalysis} from '@/lib/live/weeklyData';
import {buildWeekly,goals,modelFacts,resolveChoice} from '@/lib/live/weekly.mjs';

export const runtime='nodejs';
export const maxDuration=30;

const instructions=`매장 운영자가 다음 7일에 확인할 행동을 고른다. 주어진 options 중 목표와 기록에 맞는 code 하나만 반환한다.
미답변이 있으면 answer를 우선한다. 그 외에는 문의 주제, 경로별 행동 분포, 요청한 목표 순으로 판단한다.
rollingSevenDays는 오늘 진행 중인 수치를 포함한다. priorSevenDays가 모두 0이면 비교할 근거가 부족하다.
미지정 경로가 많으면 경로 구분을, 위치 문의가 있으면 지도 확인을, 한 지점의 같은 문의가 반복되면 안내 보완을 고려한다.
고객 수, 구매 전환, 실제 방문, 성장, 인과를 추정하지 않는다. test=true이면 검사용 가상 상황 안에서만 선택한다.`;

export async function POST(request){
  try{
    const auth=await requireVerifiedUser(request);
    if(!auth.user?.id)return problem('로그인이 필요합니다.',401);
    const b=await bodyOf(request,1024);
    if(!b||Object.keys(b).length!==4||typeof b.qa!=='boolean'||typeof b.scope!=='string'||(b.scope&&!slugOK(b.scope))||b.scope===INDEX||
      typeof b.goal!=='string'||!Object.hasOwn(goals,b.goal)||typeof b.end!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.end))
      return problem('분석할 지점과 목표를 확인해 주세요.');
    for(const [windowMs,max] of [[60000,4],[3600000,20]]){
      if(!checkRateLimit('live:weekly:'+windowMs+':'+auth.user.id,{max,windowMs}).ok)
        return problem('요청이 많습니다. 잠시 후 다시 분석해 주세요.',429);
    }
    const db=createServiceSupabase();
    if(!db)return problem('매장 기록을 불러올 수 없습니다.',503);
    const data=await forAnalysis(db,auth.user.id,b.scope,b.qa);
    if(!data)return problem('분석할 지점을 찾을 수 없습니다.',404);
    const report=buildWeekly(data);
    if(report.end!==b.end)return problem('집계일이 바뀌었습니다. 다시 불러와 주세요.',409);
    const facts=modelFacts(report,b.goal);
    const codes=facts.options.map(x=>x.code);
    if(!codes.length)return problem('선택한 기간에 분석할 지점 기록이 없습니다.',422);
    const client=getOpenAIClient();
    if(!client)return problem('AI에 연결할 수 없습니다. 주간 집계와 기본 제안을 확인하세요.',503);
    const params=buildChatCompletionCreateParams({
      messages:[{role:'system',content:instructions},{role:'user',content:JSON.stringify(facts)}],
      maxTokens:900,store:false,responseFormat:{type:'json_schema',json_schema:{name:'weekly_action',strict:true,
        schema:{type:'object',additionalProperties:false,required:['code'],properties:{code:{type:'string',enum:report.unanswered?['answer']:codes}}}}},
    });
    const response=await client.responses.create(params,{timeout:18000,maxRetries:0,signal:request.signal});
    const item=response.status==='completed'&&response.output_text?resolveChoice(report,JSON.parse(response.output_text)):null;
    if(!item)return problem('주간 기록과 AI 제안을 대조할 수 없습니다. 기본 제안을 확인하세요.',502);
    return respond({ok:true,code:item.code,slug:item.slug,evidence:item.evidence});
  }catch{
    return problem('AI 분석을 마치지 못했습니다. 기본 제안을 확인하거나 잠시 후 다시 시도하세요.',502);
  }
}
