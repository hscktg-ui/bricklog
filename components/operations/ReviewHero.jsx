"use client";
import { useState } from 'react';
import { scan } from '@/lib/operations/workspace.mjs';
import './operations.css';

const examples=[
  ['결제','카드로만 결제할 수 있습니다.','현금과 카드 모두 가능합니다.','결제는 카드만 가능합니다.'],
  ['예약','꽃바구니 예약은 중단했습니다.','졸업식 꽃바구니 예약을 받습니다.','꽃바구니는 예약을 받지 않습니다.'],
  ['가격','생화 꽃다발 1만 원·2만 원','생화 꽃다발을 3만 원에 판매합니다.','생화 꽃다발은 1만 원과 2만 원입니다.']
];

export function Findings({items}) {
  return items.map((i,n)=><div key={n} className={"bo-issue "+(i.severity==="block"?"stop":"")}>
    <b>{i.severity==="block"?"수정 필요":i.severity==="ai"?"AI 확인 제안":"확인 필요"} · {i.field}</b>
    <p>“{i.quote}”</p><p>{i.reason}</p><small>{i.suggestion}</small>
  </div>);
}
export default function ReviewHero({onStart}) {
  const [idx,setIdx]=useState(0);
  const [facts,setFacts]=useState(examples[0][1]);
  const [copy,setCopy]=useState(examples[0][2]);
  const [custom,setCustom]=useState(false);
  const select=i=>{setIdx(i);setCustom(false);setFacts(examples[i][1]);setCopy(examples[i][2]);};
  const ok=facts.trim()&&copy.trim();
  const flags=ok?scan(copy,{facts,branch:"",banned:""}):[];
  return <section className="bo bo-hero" id="landing-hero">
    <div className="bo-hero-wrap">
      <div className="bo-title">
        <div className="bo-overline"><span className="bo-dot"/>BRICLOG &nbsp; / &nbsp; 매장 운영</div>
        <h1>매장 정보는 바뀌었는데,<br/><em>안내글도 바뀌었나요?</em></h1>
        <p>지점별 기준과 고객에게 보일 문장을 나란히 확인하세요. 잘못된 가격과 결제 안내를 찾고, 수정부터 반영 확인까지 기록합니다.</p>
        <div className="bo-row"><button type="button" className="bo-btn main" onClick={onStart}>무료로 작업실 시작하기 <span>→</span></button>
        <a href="#public-brand-test" className="bo-link">콘텐츠 만들기</a></div>
      </div>
      <div className="bo-card bo-trial" id="ops-test">
        <div className="bo-row split"><h2>안내글 바로 점검</h2><span className="bo-muted">가입 없이 체험</span></div>
        <div className="bo-row">{examples.map(([k],i)=><button type="button" key={k} aria-pressed={!custom&&idx===i} className="bo-pill" onClick={()=>select(i)}>{k} 예시</button>)}
        <button className="bo-pill" type="button" aria-pressed={custom} onClick={()=>{setCustom(true);setFacts('');setCopy('')}}>직접 입력</button></div>
        <label>현재 매장 기준<input value={facts} maxLength={1500} placeholder="예) 꽃바구니 예약 중단, 카드 전용" onChange={e=>{setFacts(e.target.value);setCustom(true)}}/></label>
        <label>확인할 안내글<textarea rows={2} value={copy} maxLength={8000} placeholder="이전에 쓴 공지나 AI 초안을 붙여 넣으세요." onChange={e=>{setCopy(e.target.value);setCustom(true)}}/></label>
        <div aria-live="polite">{!ok?<div className="bo-info">기준과 안내글을 모두 입력하세요.</div>:flags.length?<Findings items={flags.slice(0,4)}/>:<p className="bo-info">✓ 기본 규칙에서 충돌이 발견되지 않았습니다. 원문과 한 번 더 대조하세요.</p>}
          {flags.length>4?<small>외 {flags.length-4}건 · 작업실에서 전체 문장을 검수하세요.</small>:null}
        </div>
        <div className="bo-row split">
          <small>기본 규칙 검사 · 입력 내용은 저장되지 않습니다.</small>
          {!custom&&<button type="button" className="bo-link" onClick={()=>setCopy(copy===examples[idx][2]?examples[idx][3]:examples[idx][2])}>{copy===examples[idx][2]?'수정안 재검수':'원문 보기'} ↗</button>}
        </div>
      </div>
    </div>
    <section className="bo-flow" id="create-with-briclog">{[
      ['지점별 기준 등록','가격, 결제 수단, 예약 조건과 근거를 지점별로 저장합니다.'],
      ['원고와 대조','기존 공지와 AI 초안을 붙여 넣고 충돌하는 문장을 찾습니다.'],
      ['수정 내역 확인','수정 승인과 반영 확인을 나눠 기록하고 담당자와 결과를 남깁니다.']
    ].map(([a,b],i)=><article key={a}><div className="bo-overline">0{i+1}</div><h2>{a}</h2><p>{b}</p></article>)}</section>
  </section>;
}
