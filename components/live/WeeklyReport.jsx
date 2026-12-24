"use client";

import {useMemo,useState} from 'react';
import {fetchWithAuth} from '@/lib/api/clientAuth';
import {buildWeekly,optionsFor,channels,goals} from '@/lib/live/weekly.mjs';
import {INDEX} from '@/lib/live/core.mjs';
import ActionBoard from './ActionBoard';
import SalesCompare from './SalesCompare';
import s from './WeeklyReport.module.css';

const number=n=>n.toLocaleString('ko-KR');
const date=d=>d.slice(5).replace('-','.');
const indicators=[['view','지점 조회'],['directions','지도 클릭'],['website','홈페이지 클릭'],['question_open','문의 열기'],['inquiry','문의 접수']];
function Values({rows,heading}){
  return <div className={s.scroll} role="region" aria-label={heading} tabIndex={0}>
    <table><thead><tr><th scope="col">{heading}</th>{indicators.map(([key,label])=><th key={key} scope="col">{label}</th>)}</tr></thead>
      <tbody>{rows.map(([name,r],i)=><tr key={i}><th scope="row">{name}</th>{indicators.map(([key])=><td key={key}>{number(r[key])}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

function NextStep({report,jump,disabled}){
  const [result,setResult]=useState(null),[error,setError]=useState('');
  const [loading,setLoading]=useState(false),[goal,setGoal]=useState('inquiry');
  const options=optionsFor(report);
  const first=report.stores.find(l=>l.published);
  const button=(label,place,slug)=>!report.qa&&<button type="button" className={s.cta} disabled={disabled} onClick={()=>jump(place,slug)}>{label} →</button>;
  if(!options.length)return <div className={s.next}>
    <strong>{report.qa?'해당 기간에 지점 테스트 기록이 없습니다.':!first?'공개 중인 지점이 없습니다.':'첫 고객 반응을 기다리고 있어요.'}</strong>
    {!report.qa&&<><p>{first?'게시할 채널을 선택해 링크를 복사하세요. 첫 조회가 기록되면 경로별 반응을 비교할 수 있어요.':'공유 전에 안내를 확인하고 고객용 링크를 공개하세요.'}</p>
      {first?button((report.stores.length>1?first.title+' · ':'')+'채널별 링크 만들기','share',first.slug):button('안내 확인','edit',report.stores[0]?.slug)}</>}
  </div>;

  async function analyze(){
    setLoading(true);setResult(null);setError('');
    try{
      const r=await fetchWithAuth('/api/live/weekly',{method:'POST',timeoutMs:26000,
        body:JSON.stringify({scope:report.scope,goal,qa:report.qa,end:report.end})});
      const item=options.find(x=>x.code===r.code&&x.slug===r.slug&&x.evidence===r.evidence);
      if(!r?.ok||!item)throw Error('집계가 변경되었습니다. 다시 불러와 주세요.');
      setResult(item);
    }catch(e){setError(/[가-힣]/.test(e.message)?e.message:'AI에 연결하지 못했습니다. 기본 제안을 확인하세요.')}
    finally{setLoading(false)}
  }
  const action=result||options[0];
  const store=report.stores.find(l=>l.slug===action.slug);
  const eligible=report.stores.filter(s=>s.published);
  const metric=action.code==='map'?'directions':action.code==='contact'?'question_open':'view';
  const target=store||eligible.sort((a,b)=>b.totals[metric]-a.totals[metric])[0]||report.stores[0];
  return <div className={s.next} aria-busy={loading}>
    <div className={s.controls}>
      <label>이번 주 목표
        <select value={goal} disabled={loading} onChange={e=>{setGoal(e.target.value);setResult(null);setError('')}}>
          {Object.entries(goals).map(([k,name])=><option key={k} value={k}>{name}</option>)}
        </select>
      </label>
      <button type="button" className={s.cta} onClick={analyze} disabled={loading||disabled}>{loading?'분석 중…':report.qa?'테스트 기록으로 AI 분석':'AI로 우선순위 정하기'}</button>
    </div>
    <small>AI에는 지점명과 답변, 매출을 제외한 활동 집계와 문의 주제만 전달해요.</small>
    {error&&<p role="alert" className={s.error}>{error}</p>}
    <div className={s.result} aria-live="polite">
      <b>{report.qa?'테스트 · ':''}{result?'AI가 고른 다음 행동':'기본 제안'}</b>
      <strong>{action.title}</strong>
      <p>{store?store.title+' · ':''}{action.evidence}</p>
      <p>{action.detail}</p>
      <small>다음 7일에 확인할 항목 · {action.measure}</small>
      {target&&(action.target!=='share'||target.published)&&button((report.stores.length>1&&!store?target.title+' · ':'')+({inbox:'문의 확인',edit:'안내 수정',share:'공유 설정'})[action.target],action.target,target.slug)}
    </div>
  </div>;
}

export default function WeeklyReport({links,weekly,hub,jump,disabled,initialScope=""}){
  const [selected,setSelected]=useState(initialScope),[qa,setQA]=useState(false);
  const scope=links.some(l=>l.slug===selected)?selected:'';
  const report=useMemo(()=>buildWeekly({links:hub?[...links,{slug:INDEX}]:links,questions:links.flatMap(l=>l.questions),
    counts:weekly.counts,now:weekly.now,scope,qa}),[links,weekly,scope,qa,hub]);
  const previous=report.previous;
  const priorExists=indicators.some(([k])=>previous.totals[k]>0);
  const daily=report.daily;
  const max=Math.max(...daily.map(d=>d.view),1);
  return <section className={s.report} aria-label="고객 링크 주간 분석">
    <div className={s.head}>
      <div><h3>{qa?'주간 분석 · 테스트':'주간 분석'}</h3>
        <small>{report.start} ~ {date(report.end)} · 한국시간 오늘 포함 · 집계 중</small></div>
      <div className={s.tabs} role="group" aria-label="분석 데이터">
        <button type="button" aria-pressed={!qa} onClick={()=>setQA(false)}>고객 기록</button>
        <button type="button" aria-pressed={qa} onClick={()=>setQA(true)}>테스트 기록</button>
      </div>
    </div>
    {qa&&<p className={s.test} role="status">테스트 전용입니다. 고객 기록 및 매출 대조에서 제외됩니다.</p>}
    <div className={s.scope}>
      <select aria-label="주간 분석 지점" value={scope} onChange={e=>setSelected(e.target.value)}>
        <option value="">전체 지점 · {links.length}곳</option>
        {links.map(l=><option key={l.slug} value={l.slug}>{l.title}{!l.published?' · 비공개':''}</option>)}
      </select>
      {report.hasHub&&<small>별도 집계 · 통합 페이지 조회 {number(report.hub)}회</small>}
    </div>
    <div className={s.metrics}>{indicators.map(([k,label])=><div key={k}>
      <span>{label}</span><strong>{number(report.totals[k])}</strong>
      {priorExists&&<small>직전 {number(previous.totals[k])}</small>}
    </div>)}</div>
    <small>{priorExists?'직전 7일은 '+date(previous.start)+' ~ '+date(previous.end)+'입니다.':'직전 7일에 비교할 지점 활동이 없습니다.'} 조회·클릭은 같은 탭에서 지점·행동별 하루 한 번씩 셉니다. 지도 클릭만으로 매장 방문 여부를 알 수 없어요.</small>
    <ActionBoard key={weekly.now} links={scope?links.filter(l=>l.slug===scope):links} qa={qa} jump={jump} disabled={disabled}/>
    {report.active&&!scope&&links.length>1&&<details>
      <summary>전체 지점에서 이번 주 우선순위 한 가지 고르기</summary>
      <NextStep key={JSON.stringify([scope,qa,weekly.now])} report={report} jump={jump} disabled={disabled}/>
    </details>}
    <details>
      <summary>유입 경로와 문의 주제 · 미답변 {report.unanswered}건</summary>
      {report.sources.length?<Values heading="경로" rows={report.sources.map(r=>[channels[r.source],r])}/>:<p>이 기간에 지점 활동이 없습니다.</p>}
      <small>공유 주소에 표시한 경로별로 집계합니다. 조회와 문의가 서로 다른 경로에서 기록될 수 있습니다.</small>
      {report.topics.map(r=><p className={s.topic} key={r.topic}><b>{r.topic}</b><span>{r.count}건 · 미답변 {r.unanswered}건</span></p>)}
    </details>
    <details>
      <summary>지점별 비교와 일별 추이</summary>
      <Values heading="지점" rows={report.stores.map(r=>[r.title,r.totals])}/>
      {report.totals.view>0&&<div className={s.chart} aria-label="7일간 지점 조회">{daily.map(r=><div key={r.day}>
        <b>{number(r.view)}</b><span style={{height:Math.round(r.view/max*62)+'px'}}/><small>{date(r.day)}</small>
      </div>)}</div>}
      <Values heading="날짜" rows={daily.map(r=>[date(r.day),r])}/>
    </details>
    {!qa&&<SalesCompare report={report}/>}
  </section>;
}
