"use client";
import { useEffect, useRef, useState } from "react";
import { parseBriefs, deliveryLabel, summarizeInput } from "@/lib/generation/batchReview.mjs";

const action="rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-50";
function SignupValidationProbe() {
  const active=useRef(null);
  const [checking,setChecking]=useState(false);
  const [result,setResult]=useState("");
  useEffect(()=>()=>{active.current?.abort();active.current=null;},[]);

  async function check(){
    if(active.current)return;
    const controller=new AbortController();
    active.current=controller;
    setChecking(true);
    setResult("");
    const timer=setTimeout(()=>controller.abort(),20000);
    const start=performance.now();
    try{
      const res=await fetch("/api/auth/signup/register",{
        method:"POST",credentials:"omit",redirect:"error",cache:"no-store",
        referrerPolicy:"no-referrer",signal:controller.signal,
        headers:{"Content-Type":"application/json"},body:"{}",
      });
      const data=await res.json().catch(()=>null);
      const elapsed=Math.round(performance.now()-start);
      const timing=res.headers.get("Server-Timing")||"";
      const ms=timing.match(/(?:^|,)\s*register\s*;\s*dur=([0-9]+(?:\.[0-9]+)?)(?=\s*[,;]|\s*$)/i)?.[1];
      const expected=res.status===400 && data?.ok===false && data?.code==="VALIDATION";
      const outcome=expected?"빈 입력 정상 거절":"예상과 다른 응답";
      const lookupStart=performance.now();
      let lookup="이메일 조회 확인 불가";
      if (expected) {
        try {
          // Reserved, non-routable QA address. This GET never creates an account.
          const status=await fetch("/api/auth/check-email?email=registration-probe%40example.invalid",{
            credentials:"omit",redirect:"error",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal
          });
          const check=await status.json();
          if(status.ok && check?.ok===true && check.valid===true && typeof check.registered==="boolean") {
            lookup="이메일 조회 "+Math.round(performance.now()-lookupStart)+"ms";
          } else lookup="이메일 조회 미완료 (HTTP "+status.status+")";
        } catch {lookup="이메일 조회 응답 없음";}
      }
      if(active.current===controller)setResult(
        outcome+" (HTTP "+res.status+") · 왕복 "+elapsed+"ms · 서버 "+(ms?ms+"ms":"측정값 없음")+" · "+lookup
      );
    }catch{
      if(active.current===controller)setResult(controller.signal.aborted?"20초 내 응답 없음":"응답을 받지 못했습니다.");
    }finally{
      clearTimeout(timer);
      if(active.current===controller){active.current=null;setChecking(false);}
    }
  }
  return <div className="mt-4 border-t pt-3 text-sm">
    <button type="button" className={action} disabled={checking} onClick={check}>
      {checking?"검사 중…":"회원가입 입력 검증 시간 측정"}
    </button>
    <p className="mt-1 text-slate-600">빈 요청 거절과 테스트 주소의 이메일 중복 조회를 각각 한 번 측정합니다. 계정 생성이나 로그인 시간은 포함되지 않습니다.</p>
    <p className="mt-1 font-semibold" role="status">{result}</p>
  </div>;
}

export default function OperatorBatch() {
  const [text,setText]=useState("");
  const [rows,setRows]=useState([]);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [expanded,setExpanded]=useState(false);
  const active=useRef(null);
  const pending=rows.filter(r=>!r.started).length;
  const finished=rows.filter(r=>r.pack||r.error).length;
  useEffect(()=>()=>{active.current?.abort();},[]);
  useEffect(()=>{
    if(!busy)return;
    const warn=e=>{e.preventDefault();e.returnValue="";};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[busy]);
  function prepare(){
    try{
      const inputs=parseBriefs(text);
      setRows(inputs.map((input,i)=>({n:i+1,input,stage:"대기"})));
      setNotice("");
    }catch(e){setNotice(e.message);}
  }
  async function start(){
    if(active.current||!pending)return;
    const ctrl=new AbortController();
    active.current=ctrl;
    const {signal}=ctrl;
    setNotice(""); setBusy(true);
    const todo=rows.filter(r=>!r.started);
    let halt=false,next=0,quota=false;
    try{
      const {runProductionBlog}=await import("@/lib/generation/operatorBatch");
      const worker=async(first=false)=>{
        while(todo.length && !signal.aborted && !halt){
          const cur=todo.shift();
          const when=Math.max(Date.now(),next);
          next=when+9000;
          if(when>Date.now())await new Promise(resolve=>setTimeout(resolve,when-Date.now()));
          if(signal.aborted||halt)return;
          const change=p=>{if(!signal.aborted)setRows(items=>items.map(item=>item.n===cur.n?{...item,...p}:item));};
          change({started:true,stage:"준비 중"});
          try {
            const res=await runProductionBlog(cur.input,{signal,onJob:jobId=>change({jobId}),onStage:s=>change({stage:String(s).slice(0,55)})});
            if(res.pack?._meta?.providerExhausted){halt=true;quota=true;}
            change({production:true,jobId:res.jobId,input:summarizeInput(res.input),pack:res.pack,elapsedMs:res.elapsedMs,stage:deliveryLabel(res.pack)});
          }catch(e){
            if(signal.aborted)return;
            change({error:e.code||"failed",stage:e.code?e.message:"생성 실패",elapsedMs:e.elapsedMs});
            if(e.code==="provider_limit")quota=true;
            if(first||["rate_limit","provider_limit","auth_required","start_failed","invalid_input","service_error","network","timeout","research_failed"].includes(e.code))halt=true;
          }
          if(first)return;
        }
      };
      // The first real row doubles as a readiness check. Never start the
      // remaining workers during an outage. It is not an extra paid probe.
      await worker(true);
      if(!halt&&!signal.aborted)await Promise.all([worker(),worker(),worker(),worker()]);
      if(halt && !signal.aborted)setNotice(quota?
        "AI 이용 한도가 소진돼 추가 접수를 중단했습니다. 운영 API의 잔액을 확인하세요.":
        "오류가 발생해 추가 접수를 중단했습니다. 이미 접수된 작업의 완료 여부를 확인하세요.");
    }catch{setNotice("검사 모듈을 열지 못했습니다. 페이지를 새로 열어 주세요.");}
    finally{if(active.current===ctrl){active.current=null;setBusy(false);}}
  }
  function stop(){
    active.current?.abort();active.current=null;
    setBusy(false);
    setRows(a=>a.map(r=>r.started&&!r.pack&&!r.error?{...r,error:"cancelled",stage:"응답 대기 중단"}:r));
    setNotice("추가 접수를 중지했습니다. 접수된 작업은 서버에서 끝날 수 있습니다.");
  }
  return <section className="my-4 rounded-2xl border border-slate-200 bg-white p-5 text-slate-900">
    <h2 className="text-lg font-bold">운영 AI 원고 검사</h2>
    <p className="my-2 text-sm text-slate-600">실제 조사와 생성 한도를 사용합니다. 첫 요청이 성공하면 나머지 요청을 시작합니다. 자동 게시하지 않습니다. 결과는 이 탭에서만 확인할 수 있고 탭을 닫으면 검사 목록이 사라집니다.</p>
    {!rows.length?<><label className="block text-sm">상호 | 지역 | 업종 | 주제 | 참고자료(선택) (한 줄에 한 건, 최대 30건)
      <textarea className="mt-2 w-full rounded-lg border p-3" aria-label="생성 검사 목록" rows={4} value={text} onChange={e=>setText(e.target.value)} placeholder="새봄가구 | 서울 | 가구점 | 침대 크기 비교"/></label>
      <button type="button" className={action} onClick={prepare}>입력 목록 확인</button></>:
    <>
      <div className="my-3 flex flex-wrap items-center gap-2">
        <strong role="status">처리 {finished} / {rows.length}건 · 원고 {rows.filter(r=>r.pack).length}건</strong>
        {busy?<button type="button" className={action} onClick={stop}>추가 접수 중지</button>:
          <button type="button" className={action+" bg-emerald-800 text-white"} disabled={!pending} onClick={start}>운영 생성 시작 ({pending}건)</button>}
        <button type="button" disabled={busy} className={action} onClick={()=>{if(!finished||window.confirm("화면에서 검사 결과를 지울까요?")){setRows([]);setNotice("");setExpanded(false);}}}>목록 수정</button>
      </div>
      <ol className="max-h-96 overflow-auto divide-y text-sm">{rows.map(r=><li key={r.n} className="py-2">
        <div className="flex flex-wrap justify-between gap-1"><b>{r.n}. {r.input.brandName}</b><span>{r.stage} {r.elapsedMs!=null? (r.elapsedMs/1000).toFixed(1)+"초":""}</span></div>
        <div className="text-xs text-slate-600">{r.input.region} · {r.input.industry} · {r.input.topic}</div>
        {r.pack&&<details><summary className="cursor-pointer text-emerald-800">원문 보기</summary>
          <h3 className="mt-3 font-semibold">{r.pack.title||r.pack.representativeTitle}</h3>
          {r.pack.sections.map((s,i)=><div key={i} className="my-3 whitespace-pre-line"><b>{s.heading}</b><p>{s.body}</p></div>)}
          <p>{r.pack.conclusion}</p></details>}
      </li>)}</ol>
      <button type="button" className={action+" mt-3"} onClick={()=>setExpanded(!expanded)}>{expanded?"검사 기록 닫기":"검사 기록 보기"}</button>
      {expanded&&<div className="mt-2 text-sm">내부 검사용입니다. 거래처 자료가 포함되어 있으므로 공개하지 마세요.
        <textarea readOnly rows={6} className="mt-1 w-full rounded border p-2 font-mono text-xs" aria-label="원문 및 검사 기록 JSON" value={JSON.stringify(rows)}/></div>}
    </>}
    {notice&&<p className="mt-2 text-sm" role="alert">{notice}</p>}
    <SignupValidationProbe/>
  </section>;
}
