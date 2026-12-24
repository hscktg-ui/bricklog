"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchWithAuth } from "@/lib/api/clientAuth";
import WeeklyReport from "./WeeklyReport";
import css from "./LiveManager.module.css";

const API = "/api/live/manage";
const METRICS = [
  ["view","조회"], ["directions","지도 클릭"], ["website","홈페이지"],
  ["question_open","문의 열기"], ["inquiry","문의 접수"],
];
const SOURCES = { direct:"경로 미지정", naver:"네이버", instagram:"인스타그램", kakao:"카카오", qr:"QR", blog:"블로그", other:"기타" };
const isFixed = l => l?.brand === "grabgo" || l?.slug?.startsWith("grabgo-");
const count = x => Number.isSafeInteger(x) && x >= 0 ? x.toLocaleString("ko-KR") : "—";
const stamp = iso => {
  if (!iso || !Number.isFinite(Date.parse(iso))) return "";
  return new Date(Date.parse(iso)+32400000).toISOString().slice(0,16);
};
const localTime = iso => stamp(iso).replace("T"," ") || "—";
const idOf = x => String(x ?? "");
const fields = [
  ["title","페이지 제목",100],["address","매장 주소",180],
  ["summary","소개와 이용 안내",800,4],["notice","이용 안내 또는 오늘의 공지",400,3],
  ["website","공식 홈페이지",500],["map_url","길찾기 링크",500],
];

function initialForm(link,store) {
  return {
    slug:link?.slug || "",
    title:link?.title ?? store?.name ?? "",
    address:link?.address ?? store?.address ?? "",
    summary:link?.summary ?? "", notice:link?.notice ?? "",
    image:link?.image ?? "",
    website:link?.website ?? store?.url ?? "",
    map_url:link?.map_url ?? store?.naver ?? "",
    fresh_until:stamp(link?.fresh_until),
  };
}

const sum = rows => Object.fromEntries(METRICS.map(([k])=>[
  k, rows.length && rows.every(r=>Number.isSafeInteger(r?.[k]) && r[k]>=0)
    ? rows.reduce((n,r)=>n+r[k],0) : null,
]));

function Metrics({rows,heading}) {
  return <div className={css.tableWrap} tabIndex={0} role="region" aria-label={heading}>
    <table className={css.table}>
      <thead><tr><th scope="col">{heading}</th>{METRICS.map(([k,label])=><th key={k} scope="col">{label}</th>)}</tr></thead>
      <tbody>{rows.map(([name,row],i)=><tr key={name+i}>
        <th scope="row">{name}</th>{METRICS.map(([k])=><td key={k}>{count(row?.[k])}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}
function Periods({links}) {
  return <Metrics heading="기간" rows={[["오늘","today"],["7일","week"],["30일","month"]]
    .map(([label,k])=>[label,sum(links.map(l=>l.stats?.[k]))])}/>;
}

async function photoData(file) {
  if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 15*1024*1024)
    throw Error("15MB 이내의 JPG, PNG, WebP 사진을 선택해 주세요.");
  const bitmap = await createImageBitmap(file, {imageOrientation:"from-image"});
  try {
    const canvas=document.createElement("canvas");
    const ctx=canvas.getContext("2d",{alpha:false});
    if(!ctx) throw Error("사진을 처리할 수 없습니다.");
    for(const edge of [1600,1280,1024,800,640,480]) {
      const scale=Math.min(1,edge / Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for(const type of ["image/webp","image/jpeg"]) {
        const data=canvas.toDataURL(type,0.82);
        if(data.startsWith("data:"+type+";base64,") && data.length < 340000) return data;
      }
    }
    throw Error("더 작은 사진을 선택해 주세요.");
  } finally { bitmap.close(); }
}

function Share({link,initialSource}) {
  const [source,setSource]=useState(initialSource);
  const [copied,setCopied]=useState("");
  const [qrFailed,setQrFailed]=useState(false);
  const path="/live/"+encodeURIComponent(link.slug);
  const suffix=source==="direct"?"":"?src="+source;
  const href=path+suffix;
  const qr="/api/live/qr?slug="+encodeURIComponent(link.slug);
  const qa=href+(suffix?"&":"?")+"qa=1";
  const sharePath=(label,url,preview=url)=><div className={css.shareRow}>
    <a href={preview} target="_blank" rel="noopener noreferrer">{label} ↗</a>
    <button type="button" className={css.sub} onClick={async()=>{
      const value=new URL(url,window.location.origin).href;
      try {await navigator.clipboard.writeText(value);setCopied(url);}
      catch {window.prompt("이 주소를 복사하세요.",value);}
    }}>{copied===url?"복사됨":"주소 복사"}</button>
  </div>;
  return <section id="live-share" tabIndex={-1} className={css.panel}>
    <h3>공개 링크 공유</h3>
    <div className={css.share}>
      <div>
        <label>게시할 채널
          <select value={source} onChange={e=>{setSource(e.target.value);setCopied("");}}>
            {Object.entries(SOURCES).map(([k,name])=><option key={k} value={k}>{name}</option>)}
          </select>
        </label>
        <div className={css.path}>{href}</div>
        <small>미리보기는 집계에서 제외됩니다. 복사한 주소는 고객용입니다.</small>
        {sharePath("고객 화면 미리보기",href,qa)}
        {isFixed(link)&&sharePath("전체 지점 미리보기","/live/grabgo"+suffix,"/live/grabgo"+suffix+(suffix?"&":"?")+"qa=1")}

      </div>
      <div className={css.qr}>
        {qrFailed?<p>QR을 표시하지 못했습니다.</p>:<>
          {/* Browser-native rendering handles same-origin generated QR images. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img width="136" height="136" src={qr} onError={()=>setQrFailed(true)} alt={link.title+" 고객용 QR"}/>
          <a href={qr+"&download=1"} download={link.slug+"-qr.svg"}>지점 QR 저장 ↓</a>
        </>}
      </div>
    </div>
  </section>;
}

function Breakdown({link,admin}) {
  const daily=link.stats?.daily || [], sources=link.stats?.sources || [];
  return <section className={css.panel}>
    <h3>이 지점의 이용 기록</h3>
    <Periods links={[link]}/>
    <details><summary>최근 7일 일별 기록</summary>
      {daily.length?<Metrics heading="날짜" rows={daily.map(r=>[r.day,r])}/>:<p>표시할 일별 기록이 없습니다.</p>}
    </details>
    <details><summary>최근 30일 유입 경로</summary>
      {sources.length?<Metrics heading="경로" rows={sources.map(r=>[SOURCES[r.source]||"기타",r])}/>:<p>표시할 경로 기록이 없습니다.</p>}
    </details>
    {admin&&link.qa_counts&&<details><summary>테스트 기록 · 고객 집계 제외</summary>
      <Metrics heading="구분" rows={[["테스트",link.qa_counts]]}/>
    </details>}
  </section>;
}

function Inquiry({question,disabled,send,onDirty,answer}) {
  const [review,setReview]=useState(false);
  return <article className={css.inquiry}>
    <strong>{question.qa===true&&<span className={css.muted}>테스트</span>} {question.topic}</strong><small>{localTime(question.created_at)}</small>
    {question.answer?<><p>{question.answer}</p><small>답변 완료 · {localTime(question.answered_at)}</small></>:
      <form onSubmit={e=>{e.preventDefault();if(!review){setReview(true);return}if(answer.trim())send(question.id,answer.trim());}}>
        <label>사이트에 표시할 답변
          <textarea value={answer} rows={3} required maxLength={400} placeholder="확인한 내용만 적어 주세요."
            disabled={disabled} onChange={e=>{setReview(false);onDirty(question.id,e.target.value)}}/>
        </label>
        {review&&<p>개인정보가 없는지 확인하세요. 등록한 답변은 수정할 수 없습니다.</p>}
        <button type="submit" className={css.primary} disabled={disabled||!answer.trim()}>{review?"확인 후 답변 등록":"답변 검토"}</button>
      </form>}
  </article>;
}

export default function LiveManager({stores=[],admin=false,initialId,onDirty}) {
  const [weekly,setWeekly]=useState(null);
  const [scope,setScope]=useState("");
  const firstLoad=useRef(true);
  const [action,setAction]=useState(null);
  useEffect(()=>{
    if(!action)return;
    const frame=requestAnimationFrame(()=>{
      const el=document.getElementById('live-'+action.place);
      if(el){el.scrollIntoView({block:'start'});el.focus({preventScroll:true});}
    });
    return ()=>cancelAnimationFrame(frame);
  },[action]);
  const [hub,setHub]=useState(null);
  const [confirmSave,setConfirmSave]=useState(null);
  const [links,setLinks]=useState(null),[selected,setSelected]=useState(idOf(initialId));
  const [editor,setEditor]=useState(null),[pending,setPending]=useState(false);
  const [message,setMessage]=useState(""),[error,setError]=useState("");
  const [stale,setStale]=useState(false);
  const [answers,setAnswers]=useState({});
  const request=useRef(0),busy=useRef(false);
  const options=stores.map(s=>({id:idOf(s.id),name:s.name,store:s}));
  for(const l of links||[]) if(!options.some(s=>s.id===idOf(l.store_id)))
    options.push({id:idOf(l.store_id),name:l.title,store:null});
  const chosen=options.find(s=>s.id===selected)||options[0];
  const link=links?.find(l=>idOf(l.store_id)===chosen?.id);
  const draft=editor?.id===chosen?.id && editor ? editor.fields : initialForm(link,chosen?.store);
  const questions=Array.isArray(link?.questions)?link.questions:[];
  const unsaved=!!editor || Object.values(answers).some(Boolean);
  const disabled=pending||stale;
  const load=useCallback(async()=>{
    const seq=++request.current;
    const result=await fetchWithAuth(API,{method:"GET",cache:"no-store"});
    if(seq!==request.current)return false;
    if(!result?.ok||!Array.isArray(result.links))throw Error("링크 목록을 읽을 수 없습니다.");
    if(firstLoad.current){
      firstLoad.current=false;
      const query=new URLSearchParams(window.location.search);
      const slug=query.get("link");
      const target=slug&&result.links.find(l=>l.slug===slug);
      if(target){
        setSelected(idOf(target.store_id));setScope(target.slug);
        const place=query.get("action"),source=query.get("src");
        if(place==="edit"||place==="inbox"||(place==="share"&&target.published))
          setAction({slug,place,source:Object.hasOwn(SOURCES,source)?source:"direct",key:1});
      }
      else if(slug)setError("이 계정에 해당 링크가 없습니다. 아래에서 지점을 선택하세요.");
    }
    setWeekly(result.weekly??null);setHub(result.hub??null);setLinks(result.links);setStale(false);return true;
  },[]);
  useEffect(()=>{
    let active=true;
    load().catch(()=>{if(active)setError("링크를 불러오지 못했습니다. 다시 불러오기를 눌러 주세요.");});
    return ()=>{active=false;request.current++;};
  },[load]);
  useEffect(()=>{
    onDirty?.(unsaved);
  },[onDirty,unsaved]);
  const clear=()=>{setConfirmSave(null);setError("");setMessage("");};
  const leave=()=>!busy.current&&(!unsaved||window.confirm("아직 저장하지 않은 입력을 닫을까요?"));
  const jump=(place,slug,source)=>{
    const next=links?.find(l=>l.slug===slug);
    if(!next||disabled)return;
    if(idOf(next.store_id)!==chosen?.id){
      if(!leave())return;
      clear();setSelected(idOf(next.store_id));setEditor(null);setAnswers({});
    }
    setAction(prev=>({slug,place,source:Object.hasOwn(SOURCES,source)?source:'direct',key:(prev?.key||0)+1}));
  };
  const update=patch=>{clear();setEditor({id:chosen.id,fields:{...draft,...patch}});};
  async function reload(){
    if(!leave())return;
    clear();busy.current=true;setPending(true);
    try{if(await load()){setEditor(null);setAnswers({});setMessage("최신 상태를 불러왔습니다.");}}
    catch{setError("최신 상태를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.");}
    finally{busy.current=false;setPending(false);}
  }
  async function submit(body,notice){
    if(busy.current||stale)return;
    busy.current=true;setPending(true);clear();
    try{
      const result=await fetchWithAuth(API,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      if(!result?.ok)throw Error(result?.userMessage||"저장할 수 없습니다.");
      if(body.action==="save")setEditor(null);
      else setAnswers(prev=>({...prev,[body.id]:""}));
      setMessage(notice);
      try{await load();}
      catch{setStale(true);setError("저장은 완료했지만 최신 상태를 불러오지 못했습니다. 다시 불러와 확인하세요.");}
    }catch(e){
      setError(e?.message||"저장 결과를 확인할 수 없습니다. 최신 상태를 다시 불러오세요.");
    }finally{busy.current=false;setPending(false);}
  }
  async function attach(e){
    const file=e.target.files?.[0];e.target.value="";
    if(!file||busy.current)return;
    clear();busy.current=true;setPending(true);
    try{update({image:await photoData(file)});}
    catch(e){setError(e?.message&&e.name==="Error"?e.message:"사진을 읽지 못했습니다. 다른 사진을 선택해 주세요.");}
    finally{busy.current=false;setPending(false);}
  }
  function save(published,hiding=false){
    clear();
    if(!chosen || disabled)return;
    const data=hiding?initialForm(link,chosen.store):draft;
    const slug=link?.slug||data.slug.trim();
    if(!link&&(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length<3||slug.length>48||slug.startsWith("grabgo")))
      return setError("주소는 영문 소문자와 숫자, 단어 사이의 붙임표로 3~48자까지 입력하세요. grabgo로 시작하는 주소는 사용할 수 없습니다.");
    if(!data.title.trim())return setError("페이지 제목을 입력하세요.");
    if(!data.summary.trim())return setError("소개와 이용 안내를 입력하세요.");
    const payload={action:"save",store_id:link?.store_id??chosen.store?.id,slug,published,version:link?link.version:0,image:data.image};
    if(link&&(!Number.isInteger(link.version)||link.version<1))
      return setError("저장된 버전을 확인할 수 없습니다. 최신 상태를 다시 불러오세요.");
    for(const [key,label,limit] of fields){
      payload[key]=data[key].trim();
      if(payload[key].length>limit)return setError(label+"은 "+limit+"자 이내로 입력하세요.");
      if((key==="website"||key==="map_url")&&payload[key]){
        try{
          const url=new URL(payload[key]);
          if(url.protocol!=="https:"||url.username||url.password)throw Error();
        }catch{return setError(label+"에 https://로 시작하는 공개 주소를 입력하세요.");}
      }
    }
    const until=data.fresh_until?Date.parse(data.fresh_until+":00+09:00"):null;
    if(until!==null&&!Number.isFinite(until))return setError("안내 기준 시각을 다시 확인해 주세요.");
    payload.fresh_until=link&&data.fresh_until===stamp(link.fresh_until)?link.fresh_until??null:until?new Date(until).toISOString():null;
    const question=hiding?"공개 중인 페이지를 숨길까요? 저장 전 수정 사항은 반영되지 않습니다.":
      published?(link?.published?"수정 내용을 같은 주소에 즉시 공개할까요?":"이 주소로 누구나 열 수 있게 공개할까요?"):"";
    const notice=hiding?"페이지를 비공개로 바꿨습니다.":published?"공개 페이지에 반영했습니다.":"비공개로 저장했습니다.";
    if(question){setConfirmSave({question,payload,notice});return;}
    submit(payload,notice);
  }
  const send=(id,answer)=>{
    if(editor)return setError("페이지 수정 사항을 먼저 저장하거나 취소하세요.");
    submit({action:"answer",id,answer},"답변을 등록했습니다.");
  };

  return <section className={css.root} aria-busy={pending}>
    <div className={css.row}>
      <h2>고객용 링크</h2>
      <button type="button" className={css.sub} disabled={pending||(!links&&!error)} onClick={reload}>다시 불러오기</button>
    </div>
    {error&&<p role="alert" className={css.error}>{error}</p>}
    {(message||pending)&&<p role="status" className={css.good}>{pending?"처리 중입니다…":message}</p>}
    {!links&&!error&&<p>지점별 공개 상태를 확인하고 있습니다.</p>}
    {links&&<>
      {!!links.length&&weekly&&<WeeklyReport initialScope={scope} links={links} weekly={weekly} hub={hub} jump={jump} disabled={disabled}/>}
      {!!links.length&&<section className={css.panel}>
        <div className={css.row}><h3>전체 지점 · 고객 기록</h3><small>공개 {links.filter(l=>l.published).length} / 등록 {links.length}</small></div>
        <Periods links={links}/>
        {hub&&<div>
          <p><b>통합 페이지 조회</b> · 오늘 {count(hub.stats?.today?.view)} · 7일 {count(hub.stats?.week?.view)} · 30일 {count(hub.stats?.month?.view)}</p>
          <small>지점 합계와 따로 집계합니다.{admin&&" 테스트 조회 "+count(hub.qa_counts?.view)+"건"}</small>
          <div className={css.actions}><a href="/live/grabgo?qa=1" target="_blank" rel="noopener noreferrer">전체 지점 미리보기 ↗</a>
            <a download="grabgo-qr.svg" href="/api/live/qr?slug=grabgo&download=1">통합 QR 저장 ↓</a></div>
        </div>}
        {links.some(l=>l.questions.some(q=>!q.qa&&!q.answer))&&<div><b>답변을 기다리는 문의</b>
          {links.map(l=>{const n=l.questions.filter(q=>!q.qa&&!q.answer).length;return n?<p key={l.slug}>{l.title} · {n}건</p>:null})}
        </div>}
        <small>한국시간 기준입니다. 각 행동은 탭·지점별로 하루 한 번, 문의 접수는 제출 건별로 셉니다. 테스트는 제외합니다. 지도 클릭은 실제 방문을 뜻하지 않습니다. — 표시는 미집계입니다.</small>
        <details><summary>지점별 최근 30일 비교</summary>
          <Metrics heading="지점" rows={links.map(l=>[l.title,l.stats?.month])}/>
        </details>
      </section>}
      {!chosen?null:<>
        <div className={css.row}>
          <label className={css.picker}>관리할 지점
            <select disabled={pending} value={chosen.id} onChange={e=>{
              if(leave()){clear();setSelected(e.target.value);setAnswers({});setEditor(null);}
            }}>
              {options.map(o=>{
                const entry=links.find(l=>idOf(l.store_id)===o.id);
                return <option key={o.id} value={o.id}>{o.name} · {!entry?"미등록":entry.published?"공개":"비공개"}</option>;
              })}
            </select>
          </label>
          <span className={link?.published?css.badge:css.muted}>{!link?"새 링크":link.published?"공개 중":"비공개"}</span>
        </div>
        {link?.published&&!stale&&<Share key={link.slug+':'+(action?.key||0)} link={link}
          initialSource={action?.slug===link.slug&&action.place==='share'?action.source:'direct'}/>}
        <section id="live-edit" tabIndex={-1} className={css.panel}>
          <div className={css.row}><h3>{link?"안내 수정":"고객 안내 만들기"}</h3>
            {link&&<small>최근 저장 {localTime(link.updated_at)}</small>}
          </div>
          <fieldset disabled={disabled} className={css.edit}>
            <label>공유 주소
              <span className={css.url}><span>/live/</span><input value={draft.slug} readOnly={!!link}
                maxLength={48} autoCapitalize="none" spellCheck={false} placeholder="my-store" onChange={e=>update({slug:e.target.value})}/></span>
            </label>
            <small>{link?"처음 정한 주소는 유지됩니다.":"저장 후 주소를 변경할 수 없습니다. 영문 소문자·숫자·붙임표를 사용하세요."}</small>
            {fields.map(([key,label,max,rows])=>{
              const props={value:draft[key],maxLength:max,onChange:e=>update({[key]:e.target.value})};
              const url=key==="website"||key==="map_url";
              return <label key={key}>{label}{rows?<textarea {...props} rows={rows}/>:<input {...props} type={url?"url":"text"} placeholder={url?"https://":undefined}/>}</label>;
            })}
            <label>대표 사진
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={attach}/>
            </label>
            <small>사진은 기기에서 크기를 줄이고 메타데이터를 제거합니다. 인물이나 연락처가 보이지 않는 사진을 선택하세요.</small>
            {draft.image&&/^(https:\/\/|data:image\/(?:jpeg|webp|png);base64,)/i.test(draft.image)&&<div className={css.row}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={draft.image} referrerPolicy="no-referrer" className={css.preview} alt="선택한 대표 사진"/>
              <button type="button" className={css.sub} onClick={()=>update({image:""})}>사진 빼기</button>
            </div>}
            <label>현황 안내 유효 시각 · 한국시간, 선택
              <input type="datetime-local" value={draft.fresh_until} onChange={e=>update({fresh_until:e.target.value})}/>
            </label>
            <div className={css.actions}>
              <button type="button" className={css.sub} onClick={()=>update({fresh_until:stamp(new Date(Date.now()+7200000).toISOString())})}>지금부터 2시간</button>
              <button type="button" className={css.sub} onClick={()=>update({fresh_until:""})}>시각 해제</button>
            </div>
            <small>유효 시각이 지나면 공지와 업로드한 사진이 고객 화면에서 사라집니다. 공개를 중지하려면 페이지를 직접 숨기세요. 고객 정보나 내부 자료는 입력하지 마세요.</small>
            <div className={css.actions}>
              {!link?.published&&<button type="button" className={css.sub} onClick={()=>save(false)}>비공개 저장</button>}
              <button type="button" className={css.primary} onClick={()=>save(true)}>{link?.published?"수정 내용 공개":"저장하고 공개"}</button>
              {!!editor&&<button type="button" className={css.sub} onClick={()=>{if(window.confirm("저장하지 않은 페이지 수정을 취소할까요?")){setEditor(null);clear();}}}>수정 취소</button>}
              {link?.published&&<button type="button" className={css.danger} onClick={()=>save(false,true)}>페이지 숨기기</button>}
            </div>
            {confirmSave&&<div role="group" aria-label="공개 상태 확인">
              <p>{confirmSave.payload.title} · {confirmSave.question}</p>
              <div className={css.actions}>
                <button type="button" className={css.primary} onClick={()=>submit(confirmSave.payload,confirmSave.notice)}>{confirmSave.payload.published?"확인 후 공개":"확인 후 숨기기"}</button>
                <button type="button" className={css.sub} onClick={clear}>취소</button>
              </div>
            </div>}
          </fieldset>
        </section>
        {link&&<>
          <section id="live-inbox" tabIndex={-1} className={css.panel}>
            <div className={css.row}><h3>고객 문의</h3><small>미답변 {questions.filter(q=>!q.qa&&!q.answer).length}건{questions.some(q=>q.qa)?" · 테스트 미답변 "+questions.filter(q=>q.qa&&!q.answer).length+"건":""}</small></div>
            <small>익명으로 접수한 문의입니다. 개인정보를 제외한 답변을 등록하세요. 고객은 사이트에서 확인합니다.</small>
            {!questions.length&&<p>아직 접수된 문의가 없습니다.</p>}
            {questions.map(q=><Inquiry key={chosen.id+":"+q.id} question={q} disabled={disabled}
              send={send} answer={answers[q.id]||""} onDirty={(id,text)=>setAnswers(prev=>({...prev,[id]:text}))}/>)}
          </section>
          <Breakdown link={link} admin={admin}/>
        </>}
      </>}
    </>}
  </section>;
}
