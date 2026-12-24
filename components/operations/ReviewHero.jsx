"use client";
import { useRef, useState } from 'react';
import { examples, checkPublicText } from '@/lib/operations/publicCheck.mjs';
import './operations.css';

export function Findings({items}) {
  return items.map((i,n)=><div key={n} className={"bo-issue "+(i.severity==="block"?"stop":"")}>
    <b>{i.severity==="block"?"수정 필요":i.severity==="ai"?"AI 확인 제안":"확인 필요"} · {i.field}</b>
    <p>“{i.quote}”</p><p>{i.reason}</p>{i.suggestion&&<small>{i.suggestion}</small>}
  </div>);
}
function Result({result}){
  const {type,fields,unmatched,issues}=result;
  if(type==='empty')return <div className="bo-tip">두 칸을 채우면 아래에 결과가 바로 나타납니다.</div>;
  if(type==='ambiguous')return <div className="bo-issue">첫 칸의 {fields.join('·')} 조건이 서로 다릅니다. 지금 적용되는 조건만 남겨 주세요.</div>;
  if(type==='unknown')return <div className="bo-issue"><b>비교할 조건을 찾지 못했어요.</b><p>두 칸에 가격, 결제, 예약, 배송 또는 영업시간을 구체적으로 적어 주세요. 날짜와 장소는 직접 확인해 주세요.</p></div>;
  if(type==='issues')return <><Findings items={issues.slice(0,4)}/>{issues.length>4&&<small>외 {issues.length-4}건 · 위 문장부터 고쳐 보세요.</small>}</>;
  return <div className="bo-info"><b>✓ {fields.join('·')}에서 다른 점을 찾지 못했어요.</b>
    <p>{unmatched.length?unmatched.join('·')+' 조건은 비교하지 못했어요. 직접 확인해 주세요.':'표시된 항목만 비교했습니다. 날짜와 장소도 확인해 주세요.'}</p></div>;
}
export default function ReviewHero({onStart}) {
  const [idx,setIdx]=useState(0);
  const [fixed,setFixed]=useState(false);
  const [mine,setMine]=useState({facts:'',text:''});
  const input=useRef(null);
  const card=useRef(null);
  const custom=idx<0;
  const sample=examples[idx];
  const facts=custom?mine.facts:sample[1];
  const text=custom?mine.text:sample[fixed?3:2];
  const result=checkPublicText(facts,text);
  const edit=update=>{setMine({facts,text,...update});setIdx(-1)};
  const start=()=>{
    setIdx(-1);
    requestAnimationFrame(()=>{
      card.current?.scrollIntoView({block:'start'});
      input.current?.focus({preventScroll:true});
    });
  };
  return <section className="bo bo-hero" id="review-tools">
    <div className="bo-hero-wrap">
      <div className="bo-title">
        <div className="bo-overline"><span className="bo-dot"/>BRICLOG &nbsp; / &nbsp; 안내글 점검</div>
        <h2 className="bo-review-headline">공지에 적은 조건,<br/><em>지금도 맞나요?</em></h2>
        <p>바뀐 가격과 예약 조건을 예전 공지나 AI가 쓴 글과 비교해 보세요. 고쳐야 할 문장과 그 이유를 바로 보여드려요.</p>
        <div className="bo-row"><button type="button" className="bo-btn main" onClick={start}>내 글로 확인하기 <span aria-hidden="true">→</span></button>
        <a href="#public-brand-test" className="bo-link">새 글 만들기</a></div>
        <small className="bo-free">가입 없이 무료로 점검할 수 있어요.</small>
      </div>
      <div className="bo-card bo-trial" id="ops-test" ref={card}>
        <div className="bo-row split"><h2>{custom?'내 글 점검':'예시로 살펴보기'}</h2>
        {custom?<button className="bo-link" type="button" onClick={()=>{setMine({facts:'',text:''});input.current?.focus()}}>입력 지우기</button>:<button className="bo-link" type="button" onClick={start}>{mine.facts||mine.text?'내 글로 돌아가기':'직접 입력'}</button>}</div>
        <div className="bo-row bo-examples" role="group" aria-label="점검 예시">{examples.map(([name],i)=><button type="button" key={name} aria-pressed={idx===i} className="bo-pill" onClick={()=>{setIdx(i);setFixed(false)}}>{name}</button>)}</div>
        <label>지금 맞는 정보<input ref={input} value={facts} maxLength={1500} autoComplete="off" placeholder="예) 수업료 1회 5만 원, 당일 예약 불가" onChange={e=>edit({facts:e.target.value})}/></label>
        <label>확인할 안내글<textarea rows={2} value={text} maxLength={8000} autoComplete="off" placeholder="예전 공지나 올릴 글을 붙여 넣으세요." onChange={e=>edit({text:e.target.value})}/></label>
        <div role="status" aria-live="polite" aria-atomic="true"><Result result={result}/></div>
        {!custom&&<button type="button" className="bo-btn bo-compare" onClick={()=>setFixed(x=>!x)}>{fixed?'수정 전 예시 보기':'수정한 예시와 비교하기'} <span aria-hidden="true">↔</span></button>}
        <small>기본 규칙으로 이 화면에서만 비교합니다. 점검 내용은 저장되지 않습니다.</small>
      </div>
    </div>
    <section className="bo-flow" id="create-with-briclog">{[
      ['내 글 바로 점검','모임 회비부터 쇼핑몰 배송 조건까지, 두 칸에 입력하면 달라진 문장을 찾을 수 있어요.'],
      ['작업실에서 AI로 검토','로그인 후 자주 쓰는 기준을 등록하고, AI로 조건이 빠졌거나 오해하기 쉬운 표현을 살펴보세요.'],
      ['수정과 게시 기록','어디에 어떤 글을 올렸는지 기록하세요. 실제 게시는 각 사이트에서 직접 진행합니다.']
    ].map(([a,b],i)=><article key={a}><div className="bo-overline">0{i+1}</div><h2>{a}</h2><p>{b}</p>{i===1&&<button className="bo-link" type="button" onClick={onStart}>무료 작업실 시작하기 →</button>}</article>)}</section>
  </section>;
}
