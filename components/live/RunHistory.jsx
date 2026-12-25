"use client";

import {useState} from 'react';
import {channels,goals} from '@/lib/live/weekly.mjs';
import css from './ActionBoard.module.css';

const stamp=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const when=iso=>iso&&Number.isFinite(Date.parse(iso))?stamp.format(new Date(iso)):'시각 미확인';
const count=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString('ko-KR')+'건':'—';

export function ExecutionSummary({items,goal,qa}){
  const latest=items.map(item=>item.runs?.[0]).filter(Boolean);
  const completed=latest.filter(run=>run.completed).length;
  return <div className={css.overview}>
    <b>{qa?'테스트 · ':''}{goals[goal]} · 이 화면의 지점별 최근 실행</b>
    <span>측정 중 <b>{latest.length-completed}곳</b></span>
    <span>측정 완료 <b>{completed}곳</b></span>
    <span>기록 없음 <b>{items.length-latest.length}곳</b></span>
  </div>;
}

// The only write is a deliberate second click. QA uses the same controls but
// carries a separate scope through the request and never opens the public link.
function ConfirmRun({item,run,goal,qa,disabled,onChange}){
  const [open,setOpen]=useState(false);
  const offer=item.offer;
  if(!run&&!offer)return null;
  const name=run?'기록 취소':qa?'테스트 실행 기록':'실행 기록';
  const confirm=run?'실행 기록 취소':qa?'테스트 기록 확인':'실행 완료로 기록';
  const chosen=run||offer;
  const earlier=!run&&offer.headline!==item.headline;
  return <div className={css.record}>
    {earlier&&!open&&<small>이전에 추천한 행동 · {offer.headline}</small>}
    <button type="button" className={run?css.undo:css.primary} disabled={disabled} aria-expanded={open}
      onClick={()=>setOpen(!open)}>{open?'닫기':name}</button>
    {open&&<div className={css.confirm} role="group" aria-label={name+' 확인'}>
      <small>{qa?'테스트 · ':''}{item.title} · {goals[goal]}</small>
      <b>{chosen.headline}</b>
      {run?<p>{when(run.startedAt)}에 기록한 실행을 성과 집계와 다음 추천에서 제외할까요? 고객의 이용 기록은 그대로 남아요.</p>:
        <p>{qa?'테스트 데이터만 사용해 측정을 시작할까요? 실제 실적에는 포함되지 않습니다.':
          '이 행동을 실제로 마쳤나요? 지금부터 반응을 측정합니다. 게시하거나 고객에게 발송하지 않습니다.'}</p>}
      <button type="button" className={run?css.exclude:css.primary} disabled={disabled} onClick={()=>{
        setOpen(false);
        onChange(item,run?{action:'cancel',id:run.id}:{action:'start',code:offer.code,pickedAt:offer.pickedAt});
      }}>{confirm}</button>
    </div>}
  </div>;
}

function Run({run,...props}){
  const pending=run.metric==='pending30';
  const source=channels[run.channel];
  const value=(n,total)=>!pending&&total===0?'기록 없음':count(n);
  return <div className={css.run}>
    <div className={css.row}>
      <b>{props.qa?'테스트 · ':''}{run.completed?'측정 완료':'측정 중'}</b>
      <span>{run.outcome}</span>
    </div>
    <b>{run.headline}</b>
    <small>{when(run.startedAt)} 실행 · {when(run.endsAt)} {run.completed?'종료':'종료 예정'}</small>
    <div className={css.comparison}>
      <b>{run.label}</b>
      <div><small>{pending?'추천 당시':'실행 전 7일'}</small><b>{value(run.before,run.beforeTotal)}</b></div>
      <div><small>{pending?(run.completed?'24시간 후':'현재'):(run.completed?'실행 후 7일':'실행 후 현재까지')}</small><b>{value(run.after,run.afterTotal)}</b></div>
    </div>
    {run.afterTotal!==0&&<small>실행 후{source?' · '+source:''} · 조회 {count(run.views)} · 지도 클릭 {count(run.directions)} · 문의 {count(run.inquiries)}</small>}
    {run.note&&<p>{run.note}</p>}
    <ConfirmRun {...props} run={run}/>
  </div>;
}

export function RunHistory(props){
  const {runs=[],learning}=props.item;
  if(!runs.length&&!learning)return null;
  return <div className={css.history}>
    {runs[0]&&<Run {...props} run={runs[0]}/>}
    {runs.length>1&&<details>
      <summary>이전 실행 {runs.length-1}건</summary>
      {runs.slice(1).map(run=><Run key={run.id} {...props} run={run}/>)}
    </details>}
    {learning&&<div className={css.learning}><b>다음 추천에 반영할 점</b><p>{learning}</p></div>}
  </div>;
}

export function StartRun(props){
  return <ConfirmRun {...props}/>;
}
