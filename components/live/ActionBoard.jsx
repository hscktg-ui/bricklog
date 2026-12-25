"use client";

import {useCallback,useEffect,useRef,useState} from 'react';
import {fetchWithAuth} from '@/lib/api/clientAuth';
import {channels,goals} from '@/lib/live/weekly.mjs';
import {ExecutionSummary,RunHistory,StartRun} from './RunHistory';
import css from './ActionBoard.module.css';

const PAGE_SIZE=8;
const targets={inbox:'문의 확인',edit:'안내 수정',share:'공유 설정'};
const modes={basic:'기본 제안',ai:'AI 추천',saved:'오늘의 AI 추천',mixed:'AI 추천과 기본 제안',fallback:'기본 제안 · AI 분석 미완료'};
const time=iso=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(iso));
const day=iso=>iso.slice(5,10).replace('-','.');

function Invitation({item,disabled}){
  const [state,setState]=useState('');
  const path='/live/'+encodeURIComponent(item.slug)+(item.source?'?src='+encodeURIComponent(item.source):'');
  const message=item.script+'\n'+new URL(path,'https://briclog.ai').href;
  async function copy(){
    setState('copying');
    try{
      await navigator.clipboard.writeText(message);
      setState('done');
    }catch{setState('manual')}
  }
  return <details className={css.invite}>
    <summary>{item.source?channels[item.source]+' ':''}공유 문구와 링크</summary>
    <p>{message}</p>
    <button type="button" onClick={copy} disabled={disabled||state==='copying'}>{state==='done'?'복사됨':'문구와 링크 복사'}</button>
    {state==='manual'&&<small role="status">위 문구와 주소를 선택해 직접 복사하세요.</small>}
  </details>;
}

function Card({item,qa,admin,jump,disabled,mixed,goal,onChange,notice}){
  const tracking={item,goal,qa,disabled,onChange};
  const {slug,title,target,source}=item;
  const actionable=!qa&&item.when!=='집계 후'&&Object.hasOwn(targets,target);
  const label=targets[target]+' →';
  const href='/?ops=1&live=1&link='+encodeURIComponent(slug)+'&action='+target+'&src='+encodeURIComponent(source||'');
  return <article className={css.card} aria-label={title}>
    <div className={css.meta}>
      <span className={css.signal}>{item.signal}</span>
      <b>{qa?'테스트 · ':item.pickedAt?'AI '+time(item.pickedAt)+' · ':mixed?'기본 제안 · ':''}{item.when}</b>
    </div>
    <h4>{title}</h4>
    {notice&&<p role={notice.failed?'alert':'status'} className={notice.failed?css.alert:css.notice}>{notice.text}</p>}
    <RunHistory {...tracking}/>
    {item.runs?.length>0&&<small>{item.when==='집계 후'?'집계 후 검토할 제안':'현재 제안'}</small>}
    <strong>{item.headline}</strong>
    <small className={css.why}>{item.measurement?.baselineState==='no_record'?'수집 집계 기준 · ':''}{item.evidence}</small>
    <p>{item.detail}</p>
    <div className={css.check}>
      <b>{item.measurement?.baselineState==='no_record'
        ?item.measure+' · 기록 없음'
        :item.measure+' · '+item.baseline.toLocaleString('ko-KR')+'건'}</b>
      {item.measurement?.periodKind==='kst_7d'?<>
        <small>기준 {day(item.measurement.start)}–{day(item.measurement.end)} · {time(item.measurement.asOf)}까지 (한국시간)</small>
        <small>실행 기록 시점부터 7일간 {item.measurement.channel?'같은 경로의 ':''}반응을 집계합니다.</small>
      </>:item.measurement?.periodKind==='rolling_30d_pending'?<>
        <small>기준 최근 30일 · {time(item.measurement.asOf)} 현재 남은 미답변</small>
        <small>답변 후 실행을 기록하면 24시간 동안 미답변 수를 확인합니다.</small>
      </>:<small>{day(item.review)} 확인 · 상세 집계 기간 미확인</small>}
      {item.measurement?.baselineState==='no_record'&&<small>수집 기록이 없어 실제 반응 0건이라고 단정할 수 없어요.</small>}
      <p>{item.followUp}</p>
    </div>
    {!qa&&target==='share'&&item.script&&<Invitation item={item} disabled={disabled}/>}
    {(item.offer||actionable)&&<div className={css.runControls}>
      {actionable&&(admin&&!disabled?<a className={css.link} href={href}>{label}</a>:
        <button type="button" className={css.link} disabled={disabled||!jump} onClick={()=>jump(target,slug,source)}>{label}</button>)}
      <StartRun {...tracking}/>
    </div>}
  </article>;
}

// Remount only for a change in scope or evidence. Admin polling returns new link objects each minute.
function Recommendations({slugList,goal,setGoal,qa,admin,jump,disabled}){
  const [report,setReport]=useState(null),[busy,setBusy]=useState('basic'),[error,setError]=useState('');
  const [notice,setNotice]=useState(null);
  const seq=useRef(0),writing=useRef(false);
  const load=useCallback(async (ai,afterWrite=false)=>{
    if(!afterWrite)setNotice(null);
    const id=++seq.current;
    setBusy(ai?'ai':'basic');
    setError('');
    try{
      const slugs=JSON.parse(slugList);
      const data=await fetchWithAuth('/api/live/actions',{method:'POST',cache:'no-store',timeoutMs:36000,
        body:JSON.stringify({slugs,qa,goal,ai})});
      if(id!==seq.current)return;
      const received=new Set(data?.items?.map(item=>item.slug));
      if(!data?.ok||data.qa!==qa||data.goal!==goal||!Object.hasOwn(modes,data.mode)||
        !slugs.every(slug=>received.has(slug))||data.items.length!==slugs.length)
        throw Error('지점 기록이 달라졌어요. 제안을 다시 불러오세요.');
      setReport(data);
    }catch(e){
      if(id===seq.current){
        setReport(null);
        setError(/[가-힣]/.test(e.message)?e.message:'제안을 불러오지 못했어요. 잠시 후 다시 시도하세요.');
      }
    }finally{if(id===seq.current)setBusy('')}
  },[slugList,qa,goal]);
  useEffect(()=>{
    const timer=setTimeout(()=>load(false),0);
    return ()=>{clearTimeout(timer);seq.current++};
  },[load]);

  const locked=disabled||!!busy;
  async function changeRun(item,change){
    if(locked||writing.current)return;
    writing.current=true;
    const id=++seq.current;
    const {slug}=item;
    setBusy('writing');setNotice(null);setError('');
    try{
      const response=await fetchWithAuth('/api/live/action-runs',{method:'POST',cache:'no-store',timeoutMs:18000,
        body:JSON.stringify({...change,slug,goal,qa})});
      if(id!==seq.current)return;
      if(!response?.ok)throw Error();
      setNotice({slug,text:(qa?'테스트 · ':'')+(change.action==='start'?'실행을 기록했습니다.':'실행 기록을 취소했습니다.')});
      await load(false,true);
    }catch(e){
      if(id===seq.current){
        setNotice({slug,failed:true,text:/[가-힣]/.test(e.message)?e.message:'저장 여부를 확인하지 못했습니다. 최신 기록을 먼저 확인하세요.'});
      }
    }finally{
      writing.current=false;
      if(id===seq.current)setBusy('');
    }
  }
  return <>
    <div className={css.controls}>
      <label>영업 목표
        <select disabled={busy==='writing'} value={goal} onChange={e=>setGoal(e.target.value)}>
          {Object.entries(goals).map(([key,value])=><option key={key} value={key}>{value}</option>)}
        </select>
      </label>
      <button type="button" className={css.primary} onClick={()=>load(true)} disabled={locked}>
        {busy==='ai'?'지점별 분석 중…':'AI 영업 행동 추천'}
      </button>
      <button type="button" onClick={()=>load(false)} disabled={locked}>{error?'다시 시도':'최신 기록 확인'}</button>
    </div>
    <small>{qa?'AI 추천을 받은 뒤 테스트 실행을 기록하면 테스트 반응만 추적합니다.':'AI 추천을 받으면 오늘 안에 실행을 기록할 수 있습니다. 실제로 마친 일만 기록하세요. 다음 추천에는 그 뒤의 고객 반응도 반영합니다.'}</small>
    <details className={css.help}>
      <summary>집계와 AI 활용 기준</summary>
      <p>실행 시각 전후 각각 7일간 같은 지표를 봅니다. 미답변은 추천 당시 남은 건수와 실행 후 24시간 동안의 잔여 건수를 비교합니다.</p>
      <p>조회·클릭·문의 건수만으로는 실제 방문이나 매출, 변화의 원인을 알 수 없습니다. AI에는 활동 집계와 문의 주제, 이전 실행 결과를 익명으로 전달합니다. 지점명과 답변 원문은 제외합니다.</p>
    </details>
    <div role="status" aria-live="polite" className={css.status}>
      {busy?<span>{busy==='ai'?'AI가 지점별로 다음 행동을 고르고 있습니다.':busy==='writing'?'실행 기록을 저장하고 있습니다.':'최근 기록을 확인하고 있습니다.'}{report&&' · 이전 결과 표시 중'}</span>:
        report&&<>
          <b>{qa?'테스트 · ':''}{modes[report.mode]} · {report.items.length}곳</b>
          <span>{day(report.start)} ~ {day(report.end)} · {time(report.asOf)} 기준 · 한국시간</span>
        </>}
    </div>
    {!report&&notice&&<p role="status" className={css.notice}>{notice.text}</p>}
    {error&&<p className={css.alert} role="alert">{error}</p>}
    {report?.offerFailed&&!busy&&<p className={css.alert} role="alert">이번 추천을 실행 기록용으로 저장하지 못했습니다. ‘AI 영업 행동 추천’을 다시 눌러 주세요.</p>}
    {report?.retained===false&&!busy&&<p className={css.alert}>이번 AI 추천을 저장하지 못해 이 화면에서만 볼 수 있습니다.</p>}
    {!busy&&(report?.retained||report?.mode==='saved'||report?.mode==='mixed')&&<small>오늘의 AI 추천은 같은 목표로 작업실과 어드민에서 다시 볼 수 있어요. 지점 기록이 바뀌면 새로 분석해 주세요.</small>}
    {report?.mode==='fallback'&&!busy&&<p className={css.alert}>AI 추천을 확인하지 못해 집계에 따른 기본 제안을 표시합니다. 잠시 후 다시 요청하세요.</p>}
    {report&&admin&&<ExecutionSummary items={report.items} qa={qa} goal={goal}/>}
    {report&&<div className={css.grid} aria-busy={!!busy}>
      {report.items.map(item=><Card key={report.asOf+item.slug} item={item} goal={goal} onChange={changeRun}
        notice={notice?.slug===item.slug?notice:null} mixed={report.mode==='mixed'} qa={qa} admin={admin} jump={jump} disabled={locked}/>)}
    </div>}
  </>;
}

export default function ActionBoard({links,qa=false,admin=false,jump,disabled=false,filters,onFilters}){
  const [local,setLocal]=useState({test:false,goal:'inquiry',page:0});
  const current=filters??local;
  const {test,goal,page}=current;
  const change=patch=>(onFilters??setLocal)({...current,...patch});
  if(!links.length)return null;
  const isTest=admin?test:qa;
  const pages=Math.ceil(links.length/PAGE_SIZE),index=Math.min(page,pages-1);
  const visible=links.slice(index*PAGE_SIZE,(index+1)*PAGE_SIZE);
  const slugList=JSON.stringify(visible.map(l=>l.slug));
  const revision=JSON.stringify([goal,isTest,visible.map(l=>[l.slug,l.published,l.updatedAt||l.updated_at,l.expired,
    l.waiting,l.periods?.[7]||l.stats?.week,l.questions?.filter(q=>q.qa===isTest&&!q.answered_at).length])]);
  return <section className={css.board} aria-label="지점별 영업 행동">
    <div className={css.row}>
      <h3>지점별 영업 행동</h3>
      {admin&&<div role="group" aria-label="영업 행동 분석 데이터" className={css.switcher}>
        {[false,true].map(flag=><button key={String(flag)} type="button" aria-pressed={isTest===flag}
          onClick={()=>change({test:flag})}>{flag?'테스트 기록':'고객 기록'}</button>)}
      </div>}
    </div>
    {isTest?<p className={css.alert}>테스트 기록만 분석합니다. 실제 영업 실적에서 제외됩니다.</p>:
      <small>내 작업실의 최근 7일 반응을 바탕으로 지점마다 할 일 하나를 제안합니다.</small>}
    {pages>1&&<div className={css.controls}>
        <button type="button" disabled={!index} onClick={()=>change({page:index-1})}>이전</button>
        <span>{index+1} / {pages} · 이 화면 {visible.length}곳</span>
        <button type="button" disabled={index+1>=pages} onClick={()=>change({page:index+1})}>다음</button>
    </div>}
    <Recommendations key={revision} slugList={slugList} goal={goal} setGoal={value=>change({goal:value})} qa={isTest} admin={admin} jump={jump} disabled={disabled}/>
  </section>;
}
