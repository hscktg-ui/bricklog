"use client";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { getAccessToken } from "@/lib/api/clientAuth";
import { formatPlaceForCopy, formatInstaForCopy } from "@/lib/contentFormat";
import { formatBlogFullCopy } from "@/utils/copyFormatter";
import { packFullContent } from "@/lib/memory/contentStore";
import { TOPICS, isId, isAllowed, copiedChannel, canMeasureCopy, nextTopicHint, storeReference } from "./briclogPilotCore.mjs";

const restricted = () => navigator.doNotTrack==="1" || navigator.globalPrivacyControl===true;
const optedRoute = () => new URLSearchParams(location.search).get("pilot")==="1" && !restricted();
function watchRoute(fn) {
  window.addEventListener("popstate",fn);
  return () => window.removeEventListener("popstate",fn);
}
function platform() {
  if (/android/i.test(navigator.userAgent)) return "android";
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1)) return "ios";
  return /Mac|Windows|Linux/.test(navigator.userAgent) ? "desktop" : "other";
}
async function api(path, data, valid) {
  // Token stays on the existing authenticated, same-origin product boundary.
  if (data && !isAllowed(data)) throw new Error("invalid");
  const token=await getAccessToken();
  if (!token || !valid()) throw new Error("closed");
  const r=await fetch(path,{ method:data?"POST":"GET",redirect:"error",cache:"no-store",
    headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(12000)});
  if (!r.ok) throw new Error("unconfirmed");
  return r.json();
}
const pilot=(a,valid)=>api("/api/briclog-pilot",a,valid);

// Keyed by the current account + brand. Nothing is stored, sent or copied.
function StoreReference({uid,brand}) {
  const [label,setLabel]=useState('');
  if (!isId(uid) || !isId(brand)) return <p>작업실에 내 매장을 추가하거나 저장한 브랜드를 선택하세요.</p>;
  async function toggle() {
    if (label) { setLabel(''); return; }
    try { setLabel(await storeReference(uid,brand)); }
    catch { setLabel('최신 브라우저에서 다시 열어 주세요.'); }
  }
  return <div className="rounded-xl bg-emerald-50 px-3 py-2 text-emerald-950">
    <p className="font-semibold">처음 참여하시면 매장부터 확인해 주세요.</p>
    <p className="mt-1 text-xs">지금 선택한 브랜드의 확인번호를 운영자에게만 보여 주세요. 번호를 열어도 등록이나 측정이 시작되지 않습니다.</p>
    <button type="button" onClick={toggle} className="min-h-11 text-sm font-semibold underline underline-offset-4" aria-expanded={!!label}>
      {label ? '확인번호 닫기' : '매장 확인번호 보기'}
    </button>
    {label && <output className="ph-no-capture block font-mono text-lg font-semibold" aria-label="내 매장 확인번호">{label}</output>}
  </div>;
}

function fieldsFor(channel,content,id) {
  if (!content || !isId(id) || typeof content !== "object") return null;
  const m=content._meta;
  if(!canMeasureCopy(content)) return null;
  const pack=packFullContent(channel,content)?.trim();
  if(!pack) return null;
  const formatted = channel==="place" ? formatPlaceForCopy(content)
    : channel==="instagram" ? formatInstaForCopy(content)
    : formatBlogFullCopy(content,{includeSubheadings:m?.includeSubheadings!==false});
  return {id,pack,ready:true,candidates:[content.fullCopyText,formatted]};
}

// Opt-in access at /?pilot=1 only. The query never assigns membership.
export default function useBriclogCopyPilot({uid, brand, demo, contents, ids, copy}) {
  const onPilotRoute=useSyncExternalStore(watchRoute,optedRoute,()=>false);
  const visible=onPilotRoute && !demo;
  const [active,setActive]=useState(false);
  const [topic,setTopic]=useState("");
  const [message,setMessage]=useState("");
  const ref=useRef(null);
  const revision=useRef(null);
  const [scope,setScope]=useState({uid,brand,visible});
  if(scope.uid!==uid || scope.brand!==brand || scope.visible!==visible){
    setScope({uid,brand,visible});
    setTopic("");setMessage("");
    if(scope.uid!==uid || scope.visible!==visible) setActive(false);
  }
  useLayoutEffect(()=>{
    revision.current={uid,brand,contents,ids,topic};
  });
  useLayoutEffect(()=>()=>{ref.current=null;},[uid,visible]);
  const valid=g=>ref.current===g && revision.current.uid===g.uid && optedRoute() && !demo;
  function stop() {
    const g=ref.current;
    ref.current=null;
    setActive(false);setTopic("");setMessage("이 화면에서 측정을 중지했습니다.");
    if(g?.grant) void pilot({op:"stop",grant:g.grant,self:g.uid},()=>revision.current.uid===g.uid).catch(()=>{
      if(!ref.current) setMessage("화면 측정 중지. 서버 확인이 지연되면 마지막 활동 30분 후 자동 만료됩니다.");
    });
  }
  async function allow(){
    if(!visible || demo || restricted() || ref.current) return;
    const g={uid,grant:null,busy:false,last:Date.now()};
    ref.current=g;
    setMessage("참여 자격 확인 중");
    try {
      const res=await pilot({op:"allow",self:uid,agreement:"pilot_us_202612_r1",platform:platform()},()=>valid(g));
      if(!valid(g)) return;
      if(!isId(res.grant)) throw new Error("unconfirmed");
      g.grant=res.grant;
      g.sector=res.sector;
      setActive(true);setMessage("실제 매장 글만 선택하세요. 같은 글의 소재는 바꿀 수 없습니다.");
    } catch {
      if(ref.current===g){
        ref.current=null;setMessage("등록 또는 수신이 확인되지 않았습니다. 측정 없이 이용할 수 있습니다.");
      }
    }
  }
  function copyChannel(text,menu){
    // Preserve the user gesture and existing copy path even if all checks fail.
    const done=copy(text,"전체 콘텐츠가 복사되었습니다.");
    const g=ref.current;
    if(!g?.grant || !valid(g) || g.busy || !visible) return done;
    if(Date.now()-g.last>=1800000){stop();setMessage("30분이 지나 다시 동의해야 합니다.");return done;}
    if(!topic || !isId(brand)){setMessage("이번 복사는 측정하지 않았습니다. 등록 브랜드와 소재를 선택하세요.");return done;}
    const snapshot=revision.current;
    g.busy=true;
    void (async()=>{
      const result=await done;
      if(!valid(g)) return;
      const choices=menu==="blog"?["blog","place","instagram"]:[menu];
      const fields=Object.fromEntries(choices.map(k=>[k,fieldsFor(k,contents[k],ids?.[k])]));
      const channel=copiedChannel(text,choices,fields);
      if(!channel || /\bundefined\b/.test(text)) throw new Error("partial");
      const x=fields[channel];
      const same=()=> valid(g) && revision.current.brand===brand && revision.current.topic===topic &&
         revision.current.ids?.[channel]===x.id && revision.current.contents[channel]===snapshot.contents[channel];
      // Compare with the existing product record inside this browser. No copy text or hash in analytics.
      const {item}=await api("/api/memory/content/"+x.id,null,same);
      if(!item || item.user_id!==uid || item.brand_id!==brand || item.channel!==channel ||
         (item.prompt_input?.structured_content && !canMeasureCopy(item.prompt_input.structured_content)) ||
         item.full_content?.trim()!==x.pack) throw new Error("revision");
      const r=await pilot({op:"copy",self:uid,grant:g.grant,item:x.id,brand,topic,
        attempt:crypto.randomUUID(),rev:item.updated_at,channel,result,platform:platform()},same);
      if(!same() || r.state!=="accepted")return;
      g.last=Date.now();
      setMessage(result==="ok"
        ? "매장 글 복사 신호 접수. 실제 게시 여부는 별도로 확인합니다. "+nextTopicHint(topic,g.sector)
        : "복사 실패 신호만 접수했습니다.");
    })().catch(()=>{
      if(valid(g)) setMessage("측정 미확인. 저장된 전체 글, 브랜드와 소재를 확인하세요.");
    }).finally(()=>{g.busy=false;});
    return done;
  }
  const panel=visible && !demo ? (
    <aside aria-label="브릭로그 매장 실사용 확인" className="max-h-[38dvh] shrink-0 overflow-y-auto border-y border-slate-200 bg-white px-4 py-2 text-sm text-slate-800">
      {active ? <div className="flex flex-wrap items-center gap-3">
        <label>매장 글 소재 <select className="rounded border p-1" value={topic} onChange={e=>setTopic(e.target.value)}>
          <option value="">선택 전에는 측정하지 않음</option>
          {Object.entries(TOPICS).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select></label>
        <button type="button" className="underline" onClick={stop}>동의 철회</button>
      </div> : <details className="max-w-2xl">
        <summary className="cursor-pointer py-2 font-semibold">매장 실사용 참여 · 확인번호와 측정 동의</summary>
        <StoreReference key={uid+':'+brand} uid={uid} brand={brand} />
        <p className="mt-3 font-semibold">운영자가 등록을 확인한 뒤 선택해 주세요.</p>
        <p className="my-2">선택 사항입니다. 동의하면 첫 복사와 7일 재사용 분석을 위해 동의 시점과 전체 복사 시점에 미국 PostHog, Inc. (privacy@posthog.com)로 가명 식별자, 시각, 업종, 기기 분류, 소재·채널·진입 경로 코드, 복사 성공·실패를 암호화해 보내고 최대 1년 보관합니다. 상호, 계정 정보, 원문, 화면 녹화는 보내지 않습니다. 아래 버튼을 누르지 않으면 전송되지 않으며 서비스 이용은 동일합니다. 동의 철회로 이후 측정을 중지하거나 <a className="underline" href="/privacy">브릭로그 개인정보 담당자</a>에게 삭제를 요청할 수 있습니다.</p>
        <button disabled={!isId(uid)||!isId(brand)} className="min-h-11 rounded-lg bg-slate-900 px-3 py-2 text-white disabled:opacity-50" type="button" onClick={allow}>이번 방문의 측정과 미국 전송에 동의</button>
      </details>}
      <p role="status" className="mt-1 text-xs">{message}</p>
    </aside>
  ) : null;
  return {copyChannel,panel,stop};
}
