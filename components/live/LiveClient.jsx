"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import LivePublic from './LivePublic';

function sessionId(ref,slug) {
  const key='bl-live-v1:'+slug;
  if(!ref.current){
    try{ref.current=sessionStorage.getItem(key)}catch{}
    if(!ref.current){
      ref.current=crypto.randomUUID();
      try{sessionStorage.setItem(key,ref.current)}catch{}
    }
  }
  return ref.current;
}
export default function LiveClient({link,links,slug,qa,source}){
  const session=useRef(null);
  const router=useRouter();
  const [receipt,setReceipt]=useState(null), [busy,setBusy]=useState(false),[error,setError]=useState('');
  const sequence=useRef(0);
  const send=useCallback(async(kind,topic)=>{
    const r=await fetch('/api/live/event',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',
      keepalive:true,body:JSON.stringify({kind,topic,slug,qa,session:sessionId(session,slug),source})});
    const data=await r.json();
    if(!r.ok||!data?.ok)throw Error(data.userMessage||'연결을 확인해 주세요.');
    return data;
  },[slug,qa,source]);
  const track=useCallback(kind=>{void send(kind).catch(()=>{})},[send]);
  const query=useCallback(async(topic,quiet=false)=>{
    const n=++sequence.current;
    if(!quiet)setBusy(true);
    setError('');
    try{
      const data=await send(topic?'inquiry':'read',topic);
      if(n===sequence.current)setReceipt(data.receipt);
    }catch(e){
      if(n===sequence.current&&!quiet)setError(e.message&&/[가-힣]/.test(e.message)?e.message:'처리 결과를 확인하지 못했습니다. 페이지를 다시 열어 주세요.');
    }finally{if(n===sequence.current&&!quiet)setBusy(false)}
  },[send]);
  useEffect(()=>{
    const shown=()=>{if(document.visibilityState==='visible')track('view')};
    shown();
    const restore=e=>{if(e.persisted)router.refresh()};
    document.addEventListener('visibilitychange',shown);
    window.addEventListener('pageshow',restore);
    if(slug!=='grabgo')void query(undefined,true);
    return ()=>{document.removeEventListener('visibilitychange',shown);window.removeEventListener('pageshow',restore)};
  },[query,slug,track,router]);
  return <div id="landing-main"><LivePublic link={link} links={links} track={track} ask={topic=>query(topic)} receipt={receipt}
    checkReply={()=>query()} busy={busy} error={error} qa={qa}/></div>;
}
