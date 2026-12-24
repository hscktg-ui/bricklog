"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import s from "./LivePublic.module.css";

const topics = ["가격", "이용 방법", "위치", "입고·일정", "기타 안내"];
const officialName = "그랩앤고플라워";
const paths = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7-7-7 7 7 7",
  open: "M6 18 18 6M7 6h11v11",
  map: "M20 10C20 16 12 22 12 22S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  chat: "M8 10h8m-8 4h4M7 20l-4 2V8a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v7a5 5 0 0 1-5 5H7Z",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2",
  refresh: "M20 11a8 8 0 1 0-2 7M20 5v6h-6",
  chevron: "m6 9 6 6 6-6",
};
function Icon({ name, size = 18 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

const fmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone:"Asia/Seoul", year:"numeric", month:"long", day:"numeric", hour:"numeric", minute:"2-digit",
});
function Stamp({ value }) {
  return value && Number.isFinite(Date.parse(value)) ? <time dateTime={value}>{fmt.format(new Date(value))}</time> : null;
}

// Render a time-limited message only after the browser has checked the deadline.
// Recheck when returning from a map app or restoring a suspended tab.
function useCurrent(until) {
  const end = Date.parse(until);
  const getState = () => !until || (Number.isFinite(end) && end > Date.now());
  return useSyncExternalStore((notify) => {
    if (!until || !Number.isFinite(end)) return () => {};
    let timer;
    const schedule = (wake) => {
      clearTimeout(timer);
      if (wake) notify();
      if (getState()) timer = setTimeout(() => schedule(true), Math.min(2147483647, end - Date.now() + 50));
    };
    schedule(false);
    window.addEventListener("pageshow", schedule);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, getState, () => !until);
}

function Notice({ item, small = false }) {
  const current = useCurrent(item.fresh_until);
  if (!current) {
    return <p className={s.stale}><Icon name="clock" size={15}/>현재 정보 확인 필요</p>;
  }
  if (!item.notice) return null;
  return <div className={s.notice}>
    <b>{item.fresh_until ? "매장 소식" : "이용 안내"}</b>
    <p>{item.notice}</p>
    {!small && item.fresh_until && <small><Stamp value={item.fresh_until}/>까지 · 한국 시간</small>}
  </div>;
}

function Photo({ item, priority }) {
  const [failed, setFailed] = useState(false);
  const current = useCurrent(/^data:/i.test(item.image) ? item.fresh_until : null);
  if (!current || !item.image || failed) return null;
  return <div className={s.photo}>
    {/* Vetted image URLs and data images can come from different domains. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={item.image} alt={item.title + " 매장 사진"} loading={priority ? "eager" : "lazy"}
      onError={() => setFailed(true)} referrerPolicy="no-referrer" />
  </div>;
}

function Summary({ text }) {
  if (!text) return null;
  return <p className={s.summary}>{text.split(/(24시간|(?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?\s*만|\d{4,})\s*원)/g)
    .map((part, i) => i % 2 ? <strong key={i}>{part}</strong> : part)}</p>;
}

function StoreList({ links }) {
  const shared = links.length && links.every(x => x.summary === links[0].summary) ? links[0].summary : "";
  return <>
    <div className={s.intro}>
      <span className={s.kicker}>{officialName}</span>
      <h1>어느 매장에 들르세요?</h1>
      {shared && <Summary text={shared}/>}
      <p className={s.sub}>지점을 선택해 위치와 이용 안내를 확인하세요. 사진은 매장 예시이며 실시간 재고와 다를 수 있어요.</p>
    </div>
    <div className={s.grid}>
      {links.map((item, i) => <a key={item.slug} className={s.tile} href={item.href || "/live/" + encodeURIComponent(item.slug)}>
        <Photo item={item} priority={i === 0}/>
        <div className={s.tileBody}>
          <div className={s.row}>
            <h2>{item.title.replace(/^그랩앤고플라워\s*/, "") || item.title}</h2>
            <span className={s.circle}><Icon name="arrow" size={19}/></span>
          </div>
          {item.address && <p className={s.address}>{item.address}</p>}
          {!shared && <Summary text={item.summary}/>}
          <Notice item={item} small/>
        </div>
      </a>)}
    </div>
    {!links.length && <p role="status">지금은 표시할 수 있는 매장이 없습니다.</p>}
  </>;
}

function Questions({ track, ask, receipt, checkReply, busy, error }) {
  const [expanded, setExpanded] = useState(false);
  const [topic, setTopic] = useState("");
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const sentOpen = useRef(false);
  const lock = useRef(false);
  const pending = Boolean(busy || working);
  async function perform(action) {
    if (pending || lock.current) return;
    lock.current = true;
    setWorking(true);
    setProblem("");
    try {
      await action();
    } catch {
      setProblem("요청을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      lock.current = false;
      setWorking(false);
    }
  }
  function toggle() {
    if (!expanded && !sentOpen.current) {
      sentOpen.current = true;
      track("question_open");
    }
    setExpanded(!expanded);
  }
  return <section className={s.questions} aria-label="매장 안내 요청">
    {receipt ? <div className={s.receipt} aria-live="polite">
      <div className={s.row}>
        <h2>{receipt.topic} 안내 요청</h2>
        <span className={s.label}>{receipt.answer ? "답변 도착" : "답변 대기"}</span>
      </div>
      <small>접수 <Stamp value={receipt.created_at}/></small>
      {receipt.answer ? <div className={s.answer}>
        <p>{receipt.answer}</p>
        {receipt.answered_at && <small>매장 답변 · <Stamp value={receipt.answered_at}/></small>}
      </div> : <p>매장에 요청을 보냈어요. 답변이 등록되면 이곳에 표시됩니다.</p>}
      <p className={s.sub}>요청 후 30일 이내에 같은 브라우저에서 이 링크를 다시 열어 답변을 확인하세요. 쿠키를 지우면 확인할 수 없어요. 별도 알림은 보내지 않아요.</p>
      <button type="button" className={s.secondary} disabled={pending} onClick={() => perform(checkReply)}>
        <Icon name="refresh" size={16}/>{pending ? "확인 중…" : "답변 새로고침"}
      </button>
    </div> : null}
    {(!receipt || receipt.mayAsk) && <>
      <button type="button" className={s.disclosure} onClick={toggle} aria-expanded={expanded}
        aria-controls="live-questions" disabled={pending}>
        <Icon name="chat" size={21}/><span>더 궁금한 점이 있나요?</span><Icon name="chevron"/>
      </button>
      <div id="live-questions" hidden={!expanded}>
        <form className={s.form} onSubmit={(event) => {
          event.preventDefault();
          if ((!receipt || receipt.mayAsk) && topics.includes(topic)) perform(() => ask(topic));
        }}>
          <fieldset disabled={pending}>
            <legend>어떤 정보를 더 알려 드릴까요?</legend>
            <div className={s.topics}>
              {topics.map(t => <label key={t}>
                <input type="radio" name="topic" required value={t} checked={topic === t} onChange={() => setTopic(t)}/>
                <span>{t}</span>
              </label>)}
            </div>
          </fieldset>
          {receipt?.mayAsk && <p className={s.sub}>새로 요청하면 이 브라우저에는 새 문의의 답변만 표시돼요.</p>}
          <p className={s.sub}>선택한 항목을 매장에 익명으로 보내 안내 보완을 요청해요. 주문이나 예약은 접수되지 않아요.</p>
          <p className={s.sub}>쿠키로 요청을 기억해요. 30일 이내에 같은 브라우저에서 이 링크를 다시 열어 답변을 확인하세요. 별도 알림은 없어요.</p>
          <button className={s.primary} disabled={!topic || pending} type="submit">
            {pending ? "보내는 중…" : "매장에 안내 요청하기"}<Icon name="arrow"/>
          </button>
        </form>
      </div>
    </>}
    {(error || problem) && <p className={s.error} role="alert">{error || problem}</p>}
  </section>;
}

const noopSubscribe = () => () => {};
function AllStores({ qa }) {
  const suffix = useSyncExternalStore(noopSubscribe, () => {
    const query = new URLSearchParams(window.location.search);
    const out = new URLSearchParams();
    const src = query.get("src") || query.get("utm_source");
    if (["naver","kakao","instagram","qr","blog","other"].includes(src)) out.set("src", src);
    if (qa) out.set("qa", query.get("qa") || "1");
    return out.size ? "?" + out.toString() : "";
  }, () => qa ? "?qa=1" : "");
  return <a className={s.back} href={"/live/grabgo" + suffix}><Icon name="back" size={16}/>전체 매장</a>;
}

export default function LivePublic({ link, links = [], track, ask, receipt, checkReply, busy, error, qa }) {
  const official = link?.brand === "grabgo";
  return <main className={s.page}>
    <div className={s.wrap}>
      <header className={s.header}>
        <a className={s.logo} href="/?landing=1"><span aria-hidden="true"/>BRICLOG</a>
        {qa && <span className={s.qa}>테스트 · 통계 제외</span>}
        {official && <AllStores qa={qa}/>}
      </header>
      {!link ? <>
        {error && <p role="alert" className={s.error}>{error}</p>}
        <StoreList links={links || []}/>
      </> : <article className={s.hero} key={link.slug}>
        <Photo item={link} priority/>
        <div className={s.body}>
          <div>
            <span className={s.kicker}>{official ? officialName : "매장 안내"}</span>
            <h1>{official ? link.title.replace(/^그랩앤고플라워\s*/, "") || link.title : link.title}</h1>
            {link.address && <p className={s.address}><Icon name="map" size={17}/>{link.address}</p>}
          </div>
          <Summary text={link.summary}/>
          <Notice item={link}/>
          {official && <p className={s.sub}>매장 사진은 예시입니다. 실시간 재고는 표시되지 않으며 꽃 종류와 수량은 방문 시점에 따라 달라요.</p>}
          {(link.map_url || link.website) && <div className={s.actions}>
            {link.map_url && <a href={link.map_url} target="_blank" rel="noopener noreferrer" className={s.primary} onClick={() => track("directions")}>
              <Icon name="map"/>{official ? "네이버 지도·길찾기" : "길찾기"}
            </a>}
            {link.website && <a href={link.website} target="_blank" rel="noopener noreferrer" className={link.map_url ? s.secondary : s.primary} onClick={() => track("website")}>
              홈페이지<Icon name="open" size={16}/>
            </a>}
          </div>}
          <Questions {...{ track, ask, receipt, checkReply, busy, error }}/>
          {link.updated_at && <small>안내 수정 · <Stamp value={link.updated_at}/> (한국 시간)</small>}
        </div>
      </article>}
      <p className={s.sub} style={{marginTop:20,textAlign:"center"}}>조회와 버튼 클릭은 탭별로 하루 한 번 익명으로 집계해요.</p>
    </div>
  </main>;
}
