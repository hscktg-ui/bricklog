"use client";
import { useState, useEffect, useRef, useMemo } from 'react';
import LiveManager from '@/components/live/LiveManager';
import Logo from '@/components/Logo';
import { profileNeedsSetup } from '@/lib/auth/profilePersonalization';
import { isProfileAdmin } from '@/lib/auth/profileClient';
import { supabase } from '@/lib/supabaseClient';
import { fetchWithAuth } from '@/lib/api/clientAuth';
import { stashLandingCreateIntent } from '@/lib/landing/landingCreateIntent';
import { auditText } from '@/lib/operations/audit.mjs';
import { sampleStores, storeBySlug } from '@/lib/operations/stores.mjs';
import { recordStatus, scan, reviewedStore, revisedStore, auditState } from '@/lib/operations/workspace.mjs';
import { Findings } from './ReviewHero';
import { indexParagraphs, paragraphIssues } from '@/lib/operations/paragraphReview.mjs';
import ColumnPicker from './ColumnPicker';
import './operations.css';

const NOW=()=>new Date().toISOString();
const id=()=>crypto.randomUUID();
const date=t=> t ? new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}) : '확인 전';
const safe=url=>/^https:\/\/[^\s]+$/i.test(url||'')?url:'';
const inputs={name:'이름 (가게·수업·모임 등)',branch:'지점명 (선택)',address:'주소 (선택)',url:'참고 링크 (선택)',facts:'지금 맞는 정보',basis:'확인한 자료와 날짜',banned:'사용하지 않을 표현 (선택)'};
const hints={name:'예) 주말 도예 수업',branch:'지점이 여러 곳일 때만 적어 주세요',address:'도로명과 상세 호수',url:'https://',facts:'예) 수업료 1회 5만 원. 당일 예약 불가.',basis:'예) 12월 24일 수업 공지',banned:'쉼표로 분리'};
const empty=()=>({name:'',branch:'',address:'',url:'',facts:'',basis:'',banned:'',docs:[],changes:[]});
const newCopy=()=>({title:'',text:'',kind:'원고',assignee:'',url:'',ai:[]});
function OutcomeComparison({entries}){
  const records=entries.filter(e=>e.values&&e.day&&e.campaign).sort((a,b)=>b.day.localeCompare(a.day));
  const last=records[0];
  if(!last)return null;
  const previous=records.find(e=>e.day<last.day&&e.campaign===last.campaign);
  const delta=k=>{
    const current=last.values[k],prior=previous?.values[k];
    if(current==null||prior==null)return "비교값 없음";
    const diff=current-prior;
    return diff===0?"변동 없음":(diff>0?"+":"")+diff.toLocaleString("ko-KR")+"건";
  };
  return <section className="bo-card">
    <h2>{last.campaign} · 최근 성과</h2>
    <p>{last.day} {previous?" · "+previous.day+" 대비":" · 같은 출처로 다음 집계를 기록하면 변화를 비교합니다."}</p>
    <div className="bo-metrics bo-three">{["문의","방문","전환"].map(k=><div key={k}><small>{k}</small><strong>{last.values[k]?.toLocaleString('ko-KR')??"—"}</strong><small>{delta(k)}</small></div>)}</div>
    <small>입력한 수치를 비교합니다. 같은 날 같은 출처는 마지막 기록을 사용합니다. 게시물의 직접 효과를 뜻하지 않습니다.</small>
  </section>;
}
const statusOf=(s,d,all,index)=>{
  const current=d.kind==='live'&&s.unavailable?'확인 실패':recordStatus(d,s,all);
  return index && !problem(current) && !d.verified && paragraphIssues(d,s,index).length ? '확인 필요' : current;
};
const problem=s=>['충돌','확인 필요','확인 실패'].includes(s);
function TextField({label,value,onChange,lines,hint,max=120,lock=false,type='text'}){
  const props={value:value??'',onChange:e=>onChange(e.target.value),placeholder:hint,maxLength:max,readOnly:lock};
  return <label>{label}{lines?<textarea {...props} rows={lines}/>:<input type={type} {...props}/>}</label>;
}
function Tag({children}){return <span className={'bo-tag '+(problem(children)?'red':['원문 일치','반영 확인','충돌 없음'].includes(children)?'green':'')}>{children}</span>}
function LinkOut({url,children}){return safe(url)?<a className="bo-link" href={url} target="_blank" rel="noopener noreferrer">{children} ↗</a>:null}
const diffEvent=(s,e)=>({...s,changes:[{at:NOW(),...e},...s.changes].slice(0,100)});

export default function Operations({user,profile,onLogout,onProfile}){
  const admin=isProfileAdmin(profile);
  const [db,setDB]=useState(null),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[error,setError]=useState('');
  const [sid,pick]=useState(''),[page,view]=useState('홈'),[edit,setEdit]=useState(empty),[draft,setDraft]=useState(newCopy);
  const [proof,setProof]=useState(''),[metrics,measure]=useState({}),[dirty,change]=useState(false);
  const [aiDone,setAI]=useState(false), [imported,importRows]=useState([]);
  const saving=useRef(false);
  useEffect(()=>{
    let active=true;
    async function init(){
      try {
        const {data,error}=await supabase.from('briclog_operations').select('workspace,version').eq('owner_id',user.id).maybeSingle();
        if(!active)return;
        if(error||(data&&!Array.isArray(data.workspace?.stores)))throw Error();
        const stores=data?.workspace?.stores||[];
        setDB({stores,version:data?.version||0});pick(stores[0]?.id||'');
        if(new URLSearchParams(window.location.search).get('live')==='1')view('링크');
      } catch {if(active)setError('저장된 운영 정보를 불러오지 못했습니다. 새로고침해 주세요. 기존 자료는 그대로 유지됩니다.');}
    }
    init();return()=>{active=false};
  },[user.id]);
  useEffect(()=>{
    if(!dirty&&!busy)return;
    const warn=e=>{e.preventDefault();e.returnValue='';};
    window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
  },[dirty,busy]);
  const all=db?.stores||[],store=all.find(a=>a.id===sid)||all[0];
  const paragraphIndex=useMemo(()=>indexParagraphs(db?.stores || []),[db?.stores]);
  const rows=all.flatMap(s=>s.docs.map(d=>({s,d,status:statusOf(s,d,all,paragraphIndex)})));
  const unavailable=all.filter(s=>s.unavailable&&!s.docs.some(d=>d.kind==='live'));
  const flagged=rows.filter(i=>problem(i.status)), approved=rows.filter(i=>i.status==='재확인 대기');
  const issues=store&&draft.text.trim()?[
    ...scan(draft.text,store,all,draft.kind==='live'),
    ...(!draft.verified ? paragraphIssues(draft,store,paragraphIndex) : []),
  ]:[];
  const cached=store?.docs.find(d=>d.id===draft.id);
  const locked=draft.kind==='live';
  function clear(){setError('');setMsg('')}
  function leave(){return !busy&&(!dirty||window.confirm('저장하지 않은 입력을 닫을까요?'));}
  function go(next,s=store,d=null){
    if(next==='링크'&&page==='링크')return;
    if(!leave())return;
    clear();change(false);pick(s?.id||'');setAI(false);setProof('');measure({});importRows([]);
    if(next==='기준')setEdit(s||empty());
    if(next==='검수')setDraft(d||newCopy());
    view(next);window.scrollTo(0,0);
  }
  async function write(stores,notice){
    if(saving.current)return false;
    saving.current=true;setBusy(true);clear();
    try{
      const workspace={stores},version=db.version+1;
      if(new Blob([JSON.stringify(workspace)]).size>1850000)throw Error('저장할 자료가 너무 큽니다. 원고 분량을 줄여 주세요.');
      const payload={workspace,version,updated_at:NOW()};
      const table=supabase.from('briclog_operations');
      const q=db.version?table.update(payload).eq('owner_id',user.id).eq('version',db.version):table.insert({...payload,owner_id:user.id});
      const result=await q.select('version').maybeSingle();
      if(result.error&&result.error.code!=='23505')throw Error('자료를 저장하지 못했습니다. 연결과 로그인 상태를 확인해 주세요.');
      if(!result.data)throw Error('다른 창에서 먼저 저장했습니다. 입력을 복사한 뒤 새로고침해 주세요.');
      setDB({stores,version});setMsg(notice);change(false);return true;
    } catch(e){setError(e.message||'저장할 수 없습니다.');return false}
    finally{saving.current=false;setBusy(false)}
  }
  const replace=(s,notice)=>write(all.map(x=>x.id===s.id?s:x),notice);
  async function refreshSites(){
    if(!leave())return;clear();setBusy(true);
    try{
      const {results}=await fetchWithAuth('/api/operations/sources',{method:'POST',timeoutMs:22000});
      if(!Array.isArray(results)||results.length!==4)throw Error('일부 원문을 불러오지 못했습니다.');
      const stores=[...all];
      for(const f of sampleStores(NOW()))if(!stores.some(s=>s.id===f.id))stores.push(f);
      const next=stores.map(s=>{
        const item=results.find(x=>x.slug===s.slug);
        return item?reviewedStore(s,item,stores):s;
      });
      const n=results.filter(r=>r.text).length;
      if(await write(next,'공식 홈페이지 '+n+'/4곳 조회 · '+(n===4?'최신 원문과 기준을 비교했습니다.':'실패한 지점은 이전 자료와 구분해 표시합니다.'))){
        pick(next.find(x=>x.slug)?.id);view('홈');
      }
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function saveStore(openLinks=false){
    const cleaned={...edit};
    for(const k of Object.keys(inputs))cleaned[k]=(edit[k]||'').trim();
    if(!cleaned.name||!cleaned.facts||!cleaned.basis)return setError('이름과 현재 정보, 확인한 자료와 날짜를 입력하세요.');
    if(cleaned.url&&!safe(cleaned.url))return setError('참고 링크는 https://로 시작해야 합니다.');
    if(all.some(s=>s.id!==cleaned.id&&s.name===cleaned.name&&s.branch===cleaned.branch))return setError('같은 이름과 지점으로 등록한 기준이 있습니다.');
    if(auditText(cleaned.facts).some(i=>i.severity==='block'))return setError('운영 기준 안에 모순되는 문장이 있습니다. 가능 여부를 하나로 정리해 주세요.');
    const next=edit.id?revisedStore(store,cleaned,NOW()):diffEvent({...cleaned,id:id(),updated:NOW()},{what:'기준 등록',note:cleaned.basis});
    const notice=openLinks?'기준을 저장했습니다. 아래 ‘고객 안내 만들기’에서 고객에게 보여 줄 내용을 작성하고 공개 여부를 선택하세요.':'기준을 등록했습니다.';
    if(await (edit.id?replace(next,'저장한 원고를 최신 기준으로 재검수했습니다.'):write([...all,next],notice))){
      pick(next.id);view(openLinks?'링크':'지점');setEdit(next);window.scrollTo(0,0);
    }
  }
  function patch(k,v){
    setDraft({...draft,[k]:v,approved:null,verified:null,ai:[],aiAt:null});setAI(false);change(true);clear()
  }
  async function analyze(){
    if(!draft.text.trim())return setError('확인할 원고를 입력하세요.');
    setBusy(true);clear();
    try{
      const body={text:draft.text,branch:store.name.includes(store.branch)?store.name:store.name+' '+store.branch,
        facts:[store.address,store.facts,store.banned?'금지 표현 '+store.banned:''].filter(Boolean).join('\n')};
      const {findings}=await fetchWithAuth('/api/operations/explain',{method:'POST',body:JSON.stringify(body),timeoutMs:25000});
      setDraft({...draft,ai:findings,aiAt:NOW()});setAI(true);
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function saveDoc(action){
    const text=draft.text.trim(),title=draft.title.trim();
    if(!text||!title)return setError('제목과 내용을 입력하세요.');
    if(draft.url&&!safe(draft.url))return setError('근거 링크는 https://로 시작해야 합니다.');
    if(action!=='원고 저장'&&issues.length)return setError('충돌 또는 미확인 항목을 먼저 해결하세요.');
    if(action!=='원고 저장'&&!draft.assignee.trim())return setError('담당자를 적어 주세요.');
    const at=NOW(),next={...draft,title,text,id:draft.id||id(),at};
    if(action==='수정 승인'){
      if(draft.ai?.length&&!window.confirm('AI가 제안한 항목을 모두 직접 확인했나요?'))return;
      next.approved=at;next.verified=null;
    }
    if(action==='반영 확인'){
      if(!draft.approved||!safe(draft.url)||!proof.trim()||proof.trim().replace(/\s+/g,' ')!==text.replace(/\s+/g,' '))return setError('승인한 원문과 반영된 문장이 다르거나 근거 링크가 없습니다. 확인 후 다시 시도하세요.');
      next.verified=at;
    }
    let s={...store,docs:[next,...store.docs.filter(d=>d.id!==next.id)]};
    s=diffEvent(s,{at,what:action,note:[title,next.assignee,auditState(issues)].filter(Boolean).join(' · '),url:next.url,...(cached&&cached.text!==text?{before:cached.text,after:text}:{})});
    if(await replace(s,action+' 완료 · 외부 게시물은 변경하지 않았습니다.')){setDraft(next);setProof('');}
  }
  async function findPrior(){
    clear();setBusy(true);
    try{
      const {data,error}=await supabase.from('content_items').select('id,title,full_content,channel,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(40);
      if(error)throw Error('기존 원고를 읽을 수 없습니다.');
      const list=(data||[]).filter(x=>typeof x.full_content==='string'&&x.full_content.trim());
      importRows(list);if(!list.length)setMsg('불러올 수 있는 저장 원고가 없습니다.');
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function logMetrics(){
    const keys=['문의','방문','전환'];
    if(!metrics.day||!metrics.source?.trim()||!keys.some(k=>metrics[k]?.length))return setError('날짜, 집계 출처와 수치 한 개 이상을 입력해 주세요.');
    if(keys.some(k=>metrics[k]&&!/^\d{1,8}$/.test(metrics[k])))return setError('건수는 0 이상의 정수로 입력하세요.');
    const values=Object.fromEntries(keys.map(k=>[k,metrics[k]?Number(metrics[k]):null]));
    if(await replace(diffEvent(store,{what:'성과 기록',campaign:metrics.source.trim(),note:metrics.day+' · '+metrics.source+' · '+keys.map(k=>k+' '+(values[k]??'미집계')).join(' / '),values,day:metrics.day}),'수치를 기록했습니다.'))measure({});
  }
  function launch(){
    if(!leave())return;
    if(store)stashLandingCreateIntent({create:'blog',brandName:store.name,region:store.address?.split(' ').slice(0,3).join(' ')||store.branch,topic:store.facts});
    window.location.assign('/?studio=1');
  }
  const docRow=({s,d,status})=><button className="bo-listrow" key={s.id+d.id} onClick={()=>go('검수',s,d)}>
    <span><b>{d.title}</b><small>{s.name} · {d.kind==='live'?'홈페이지':d.kind} · {d.assignee||date(d.at)}</small></span><Tag>{status}</Tag></button>;
  const editField=k=><TextField key={k} label={inputs[k]} hint={hints[k]} value={edit[k]} lines={k==='facts'?5:0} max={k==='facts'?2800:k==='url'?700:k==='name'?76:k==='branch'?40:200} lock={!!edit.slug&&['branch','url'].includes(k)} onChange={v=>{setEdit({...edit,[k]:v});change(true)}}/>;
  return <div className="bo bo-app">
    <header className="bo-header"><div className="bo-row split bo-wrap">
      <Logo showIcon wordmark="BRICLOG" iconSize={28} className="items-center" onClick={()=>go('홈')}/>
      <div className="bo-row">
        <button className="bo-link" onClick={launch}>콘텐츠 작업실 ↗</button>
        {admin&&<a className="bo-link" href="/admin">관리자</a>}
        <details className="bo-account"><summary>계정</summary><div>
          {!profileNeedsSetup(profile)?null:<button onClick={onProfile}>프로필</button>}
          <a href="/?landing=1#trend-list">AI 트렌드</a>
          <button onClick={()=>leave()&&onLogout()}>로그아웃</button>
        </div></details>
      </div>
    </div></header>
    <main id="landing-main" className="bo-wrap bo-main">
      <div className="bo-row split"><div><div className="bo-overline">BRICLOG &nbsp; / &nbsp; OPERATIONS</div><h1>{admin?'지점 운영':'고객 링크와 안내글 작업실'}</h1></div>
      <div className="bo-row">{admin&&db&&<button className="bo-btn" disabled={busy} onClick={refreshSites}>{all.some(s=>s.slug)?'4개점 홈페이지 다시 점검':'그랩앤고 4개점 불러와 점검'}</button>}
        <button className="bo-btn main" disabled={!db||busy} onClick={()=>go('기준',null)}>{admin?'＋ 지점 추가':'＋ 기준 추가'}</button>
      </div></div>
      {error&&<p className="bo-issue stop" role="alert">{error}</p>}
      {busy||msg?<p className="bo-info" role="status">{busy?'처리 중입니다…':msg}</p>:null}
      {!db&&!error&&<p>지점 정보를 불러오는 중입니다…</p>}
      {db&&<fieldset disabled={busy} className="bo-fieldset"><div className="bo-tabs" role="group" aria-label="작업실 메뉴">
        {[['홈','전체 현황'],['링크','고객 링크'],['지점',admin?'지점별 원고':'내 원고'],['검수','원고 검수'],['기록','이력·성과']].map(([to,title])=><button key={to} disabled={!store&&to!=='홈'&&to!=='링크'} aria-pressed={page===to} onClick={()=>go(to)}>{title}</button>)}
      </div>
      {(page==='홈'||(page==='링크'&&!store))&&<section className="bo-start" aria-labelledby="bo-start-heading">
        <div className="bo-start-body">
          <div>
            <div className="bo-overline">살아있는 링크</div>
            <h2 id="bo-start-heading">{store?'고객 안내와 반응을 한곳에서':'첫 고객 링크를 만들어 보세요'}</h2>
            <p>{store?'링크를 만들거나 같은 주소의 안내를 수정하세요. 접수된 문의에 답하고 최근 7일의 반응을 확인할 수 있어요.':'가게, 수업, 모임의 기본 정보를 먼저 등록하세요. 고객에게 공개할 내용은 다음 단계에서 선택합니다.'}</p>
          </div>
          <div className="bo-start-actions">
            <button className="bo-btn main" onClick={()=>store?go('링크',store):go('기준',null)}>{store?'고객 링크 열기':'첫 기준 등록'} <span aria-hidden="true">→</span></button>
            {!store&&<button className="bo-link" onClick={launch}>기존 원고·브랜드 열기 ↗</button>}
          </div>
        </div>
        {!store&&<ol className="bo-start-steps">
          <li><b>기준 등록</b><small>이름과 현재 정보, 확인한 자료를 적어요.</small></li>
          <li><b>고객 링크 만들기</b><small>주소와 안내를 정하고 공개할 때 QR을 받아요.</small></li>
          <li><b>반응 확인</b><small>공유한 뒤 조회와 문의를 주간 분석에서 살펴보세요.</small></li>
        </ol>}
      </section>}
      {page==='링크'&&<LiveManager stores={all} initialId={store?.id} admin={admin} onDirty={change}/>}
      {page==='홈'&&<>
        {all.length>0&&<><div className="bo-metrics" role="group" aria-label="원고 검수 현황">{[[admin?'등록 지점':'등록한 기준',all.length],['확인할 항목',flagged.length+unavailable.length],['승인 대기',rows.filter(r=>r.status==='승인 대기').length],['반영 재확인',approved.length]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
        <div className="bo-grid">{all.map(s=>{
          const mine=rows.filter(r=>r.s.id===s.id), count=mine.filter(r=>problem(r.status)).length;
          return <article key={s.id} className="bo-card">
            <div className="bo-row split"><h2>{s.name}{s.branch&&!s.name.includes(s.branch)?' · '+s.branch:''}</h2><Tag>{s.unavailable?'확인 실패':count?'확인 필요':mine.some(r=>r.d.kind==='live')?'원문 일치':mine.length?'검수됨':'원고 없음'}</Tag></div>
            {s.address&&<p>{s.address}</p>}<p className="bo-muted">{s.facts}</p>
            <small>{s.unavailable||(s.checked?'공식 홈페이지 조회 · '+date(s.checked):'기준 등록 · '+date(s.updated))}</small>
            <div className="bo-row split"><button className="bo-link" onClick={()=>go('지점',s)}>원고 {mine.length}건 · 확인 필요 {count}건 →</button><button className="bo-btn" onClick={()=>go('링크',s)}>고객 링크</button><button className="bo-btn" onClick={()=>go('검수',s)}>원고 검수</button></div>
          </article>;
        })}</div>
        <div className="bo-card"><h2>먼저 확인할 항목</h2>{unavailable.map(s=><div key={s.id} className="bo-issue stop">{s.name} · 공식 안내 조회 실패 <LinkOut url={s.url}>직접 확인</LinkOut></div>)}{[...flagged,...approved,...rows.filter(x=>x.status==='승인 대기')].map(docRow)}{!unavailable.length&&!rows.some(i=>i.status!=='원문 일치'&&i.status!=='반영 확인')&&<p>등록한 원고 중 대기 건이 없습니다. 새 공지와 기존 글을 추가해 점검하세요.</p>}</div></>}
        <small>기준과 원고는 현재 계정에 저장됩니다. 원문 일치는 수집한 홈페이지의 주요 조건에 대한 규칙 검사 결과입니다. 외부 사이트를 수정하거나 게시하지 않습니다.</small>
      </>}
      {page==='기준'&&<section className="bo-card"><h2>{edit.id?'기준 수정':'새 기준 등록'}</h2>
        {!edit.id&&<p>이름, 지금 맞는 정보, 확인한 자료와 날짜를 적어 주세요. 기준을 저장해도 고객에게 자동 공개되지 않습니다.</p>}
        <div className="bo-grid">{Object.keys(inputs).slice(0,4).map(editField)}</div>{editField('facts')}
        <div className="bo-grid">{editField('basis')}{editField('banned')}</div>
        <small>{edit.id?'기준이 바뀌면 기존 승인과 반영 확인이 해제됩니다. 이전 내역은 이력에 남습니다.':'다음 화면에 이름과 주소, 참고 링크가 미리 입력됩니다. 고객에게 보여 줄 정보인지 공개 전에 확인하세요.'}</small>
        <div className="bo-row">
          {!edit.id&&<button className="bo-btn main" onClick={()=>saveStore(true)}>저장하고 고객 링크 만들기</button>}
          <button className={edit.id?'bo-btn main':'bo-btn'} onClick={()=>saveStore()}>{edit.id?'기준 저장':'기준만 저장'}</button>
          <button className="bo-link" onClick={()=>go('홈')}>취소</button>
        </div></section>}
      {store&&['지점','검수','기록'].includes(page)&&<div className="bo-row split">
        <select aria-label="점검할 기준" value={store.id} onChange={e=>go(page,all.find(a=>a.id===e.target.value))}>{all.map(s=><option key={s.id} value={s.id}>{s.name}{s.branch&&!s.name.includes(s.branch)?' · '+s.branch:''}</option>)}</select>
        <div className="bo-row"><LinkOut url={store.url}>공식 페이지</LinkOut><LinkOut url={storeBySlug(store.slug)?.naver}>네이버</LinkOut><button className="bo-link" onClick={()=>go('기준',store)}>기준 수정</button></div>
      </div>}
      {page==='지점'&&store&&<>
        <article className="bo-card"><h2>현재 운영 기준</h2><p>{store.address}</p><p>{store.facts}</p><small>{store.basis} · {date(store.updated)}</small>{store.unavailable&&<p role="alert">{store.unavailable}</p>}</article>
        <article className="bo-card"><div className="bo-row split"><h2>안내글과 원고</h2><button className="bo-btn main" onClick={()=>go('검수')}>원고 추가</button></div>
        {rows.filter(x=>x.s.id===store.id).map(docRow)}{!store.docs.length&&<p>기존 안내글이나 새 원고를 추가하세요.</p>}</article>
      </>}
      {page==='검수'&&store&&<>
        <div className="bo-info"><b>대조 기준</b>　{store.facts} {store.banned&&' · 제외 표현 '+store.banned}</div>
        <div className="bo-grid bo-edit"><section className="bo-card">
          <div className="bo-row split"><h2>{locked?'홈페이지 원문':'원고 검수'}</h2>
          {locked?<button className="bo-link" onClick={()=>go('검수',store,{...newCopy(),text:draft.text,title:'홈페이지 수정안',url:draft.url})}>사본으로 수정 →</button>:
          <button className="bo-link" onClick={findPrior}>저장한 글 불러오기</button>}</div>
          {!locked&&imported.length>0&&<select aria-label="저장한 글 선택" value="" onChange={e=>{const item=imported.find(x=>x.id===e.target.value);if(item&&leave()){setDraft({...newCopy(),title:(item.title||'저장 원고').slice(0,120),text:item.full_content});change(true);setAI(false);importRows([])}}}><option value="">내 원고 선택 · 최근 40건</option>{imported.map(x=><option value={x.id} key={x.id}>{x.title||x.channel} · {date(x.updated_at)}</option>)}</select>}
          {locked?<small>{store.unavailable?'이전 조회 자료 · ':''}{date(draft.at)}</small>:<>
          {!draft.id&&!draft.text.trim()&&!draft.title.trim()&&<ColumnPicker
            key={store.id} store={store} busy={busy} index={paragraphIndex}
            onPick={({title,text})=>{
              setDraft({...newCopy(),kind:'블로그',title,text,assignee:draft.assignee,url:draft.url});
              change(true); setAI(false); clear(); importRows([]);
            }}/>}
          <TextField label="원고 제목" value={draft.title} hint="예) 졸업식 꽃다발 안내" onChange={v=>patch('title',v)}/>
          <div className="bo-pair"><label>구분<select value={draft.kind} onChange={e=>patch('kind',e.target.value)}>{['원고','홈페이지','플레이스','블로그','인스타','예약 글','점검표'].map(x=><option key={x}>{x}</option>)}</select></label>
          <TextField label="담당자" value={draft.assignee} hint="승인 시 필수" onChange={v=>patch('assignee',v)}/></div>
          <TextField label="근거 링크" max={700} value={draft.url} hint="https://" onChange={v=>patch('url',v)}/></>}
          <TextField label={locked?'조회된 지점 안내':'검수할 문장'} lines={locked?16:8} lock={locked} max={20000} value={draft.text} hint="기존 공지나 AI 초안을 붙여 넣으세요." onChange={v=>patch('text',v)}/>
          {!locked&&<div className="bo-row"><button className="bo-btn" onClick={()=>saveDoc('원고 저장')}>원고 저장</button>
          {!draft.approved&&<button className="bo-btn main" disabled={!draft.text.trim()||issues.length>0} onClick={()=>saveDoc('수정 승인')}>검토 후 승인</button>}</div>}
          {draft.approved&&<small>승인 · {date(draft.approved)} · {draft.assignee}</small>}
          {draft.verified&&<small>직접 대조 완료 · {date(draft.verified)}</small>}
          {draft.approved&&!draft.verified&&<>
            <TextField label="반영된 페이지에서 다시 복사한 문장" value={proof} lines={3} max={20000} onChange={v=>{setProof(v);change(true)}}/>
            <small>근거 링크와 승인 문장이 필요합니다. 링크는 직접 열어 확인하세요. 원고나 링크 수정 시 다시 승인해야 합니다.</small>
            <button className="bo-btn main" onClick={()=>saveDoc('반영 확인')}>승인본과 대조해 확인 기록</button></>}
        </section><aside className="bo-card"><div className="bo-row split"><h2>기본 검수</h2><Tag>{draft.text.trim()?auditState(issues):'입력 대기'}</Tag></div>
        <Findings items={issues}/>{!issues.length&&<p>{draft.text.trim()?'기본 규칙에서 충돌을 찾지 못했습니다. 누락된 조건과 문맥도 확인하세요.':'결제·가격·운영시간·지점 표기와 내 원고의 중복 문단을 확인합니다.'}</p>}
        {!locked&&<small>이 계정에 저장한 원고와 한 문단씩 비교합니다. 상호·지점명과 문장부호를 뺀 32자 이상 문단이 대상입니다.</small>}
        <hr/><div className="bo-row split"><h2>AI 문맥 검토</h2><button className="bo-btn" disabled={busy||!draft.text.trim()||draft.text.length>8000} onClick={analyze}>{busy?'처리 중…':'AI로 검토'}</button></div>
        <p>기준과 어긋나는 문장, 빠진 조건, 확인이 필요한 고객 약속을 찾습니다.</p>
        <small>버튼을 누르면 등록한 이름과 지점명, 주소, 기준, 원고를 OpenAI에 보냅니다. 개인정보와 비밀정보는 제외해 주세요. 원고는 8,000자까지 지원합니다.</small>
        {draft.ai?.length?<Findings items={draft.ai.map(x=>({...x,severity:'ai'}))}/>:aiDone||draft.aiAt?<p>AI가 추가로 제안한 항목이 없습니다.</p>:null}
        <small>AI 제안은 참고용입니다. 최종 승인 전 원문과 직접 대조하세요.</small>
        </aside></div>
      </>}
      {page==='기록'&&store&&<>
        <OutcomeComparison entries={store.changes}/>
        <div className="bo-card"><h2>문의·방문·전환 기록</h2><small>직접 확인한 수치만 입력하세요. 빈칸은 미집계로 남습니다.</small>
        <div className="bo-grid">{['day','source','문의','방문','전환'].map(k=><TextField key={k} label={k==='day'?'집계일':k==='source'?'출처 또는 캠페인':k+' 수'} type={k==='day'?'date':k==='source'?'text':'number'} value={metrics[k]} onChange={v=>{measure({...metrics,[k]:v});change(true)}}/>)}</div>
        <button className="bo-btn" onClick={logMetrics}>성과 기록</button></div>
        <div className="bo-card"><h2>변경 이력 · 최근 100건</h2>
          {store.changes.map((x,i)=><article className="bo-log" key={i}><div className="bo-row split"><b>{x.what}</b><small>{date(x.at)}</small></div><p>{x.note}</p><LinkOut url={x.url}>근거 열기</LinkOut>
          {x.before!==undefined&&<details><summary>변경 전후 비교</summary><p>이전 · {x.before}</p><p>변경 후 · {x.after}</p></details>}</article>)}
        </div></>}
      </fieldset>}
    </main>
  </div>;
}
