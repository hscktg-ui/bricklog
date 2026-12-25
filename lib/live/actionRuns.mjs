// Counts and windows come only from the scoped database report, never the
// submitted execution form. Old comparisons stop changing at the cutoff.
export function describeRun(r){
  if(!r||typeof r.completed!=='boolean'||!Number.isFinite(Date.parse(r.startedAt))||
     !(Date.parse(r.endsAt)>Date.parse(r.startedAt))||
     ['before','after','beforeTotal','afterTotal','views','directions','inquiries']
       .some(k=>!Number.isSafeInteger(r[k])||r[k]<0))throw Error('invalid window');
  if(r.metric==='pending30'){
    return {outcome:r.completed?'24시간 확인 완료':'24시간 확인 중',
      note:'최근 30일 미답변 잔여량입니다. 새 문의와 기간이 지난 문의도 건수에 영향을 줍니다.'};
  }
  if(!r.completed)return {outcome:'집계 중',note:r.afterTotal
    ?'7일이 끝나면 같은 길이의 두 기간을 비교합니다.'
    :'아직 실행 후 수집된 기록이 없습니다. 집계가 끝날 때까지 기다려 주세요.'};
  if(!r.beforeTotal||!r.afterTotal)return {outcome:'비교 기록 부족',note:
    (!r.beforeTotal&&!r.afterTotal?'두 기간 모두':!r.beforeTotal?'실행 전':'실행 후')+
    ' 수집 기록이 없어 수치의 증감을 판단하지 않습니다.'};
  const delta=r.after-r.before;
  const caution=r.metric==='topic'?'같은 주제 문의와 전체 조회를 함께 보세요.':
    '해당 기간의 차이입니다. 이 행동만의 효과로 볼 수는 없습니다.';
  return {outcome:delta===0?'같은 건수':Math.abs(delta).toLocaleString('ko-KR')+'건 '+(delta>0?'증가':'감소'),
    note:(r.before+r.after<5?'기록이 적어 더 지켜보세요. ':'')+caution};
}

export async function readRuns(db,uid,slugs,qa,goal){
  const {data,error}=await db.rpc('briclog_action_report',{p_owner:uid,p_slugs:slugs,p_qa:qa,p_goal:goal});
  if(error||!Array.isArray(data)||data.length!==slugs.length)throw Error('run report');
  const offers=new Map(),runs=[];
  for(const slug of slugs){
    const row=data.find(x=>x.slug===slug);
    if(!Array.isArray(row?.runs)||row.runs.length>3)throw Error('incomplete history');
    if(row.offer)offers.set(slug,row.offer);
    for(const run of row.runs)runs.push({...run,...describeRun(run),slug,qa,goal});
  }
  return {offers,runs};
}

// Keep the exact verified choice until the end of the local day. Editing the
// notice or answering a question can change the evidence before confirmation.
export async function withHistory(db,uid,batch,offers,result){
  const bySlug=new Map(batch.plans.map(plan=>[plan.slug,plan]));
  const open=slug=>bySlug.get(slug).runs.some(r=>!r.completed);
  let failed=false;
  if(result.mode==='ai'){
    const rows=result.items.filter(item=>!open(item.slug)).map(item=>({
      owner_id:uid,slug:item.slug,qa:batch.qa,goal:batch.goal,code:item.code,
      headline:item.headline,metric:item.measurement.metricKey,label:item.measurement.label,
      channel:item.measurement.channel,topic:item.measurement.topic,
      baseline:item.measurement.baselineValue,picked_at:batch.asOf
    }));
    if(rows.length){
      try{
        const {error}=await db.from('briclog_live_action_offers').upsert(rows,{onConflict:'owner_id,slug,goal,qa'});
        if(error)throw Error('offer unavailable');
        for(const r of rows)offers.set(r.slug,{code:r.code,headline:r.headline,pickedAt:r.picked_at});
      }catch{failed=true}
    }
  }
  const items=result.items.map(item=>{
    const plan=bySlug.get(item.slug);
    const offer=open(item.slug)||failed?null:offers.get(item.slug)??null;
    return {...item,runs:plan.runs,learning:plan.learning,offer};
  });
  return {...result,items,offerFailed:failed};
}
