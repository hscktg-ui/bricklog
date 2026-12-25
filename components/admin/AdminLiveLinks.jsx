"use client";

import {useEffect,useRef,useState,useCallback} from 'react';
import {fetchWithAuth} from '@/lib/api/clientAuth';
import {checkPublished} from '@/lib/admin/checkPublished.mjs';
import {channels} from '@/lib/live/weekly.mjs';
import ActionBoard from '@/components/live/ActionBoard';
import css from './AdminLiveLinks.module.css';

const num=n=>Number.isSafeInteger(n)?n.toLocaleString('ko-KR'):'—';
const when=date=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(date));
const ops='/?ops=1&live=1';
const labels=[['view','지점 조회'],['directions','지도 클릭'],['website','홈페이지 클릭'],['question_open','문의 열기'],['inquiry','문의 접수']];
const periods=[[1,'오늘'],[7,'7일'],[30,'30일']];
const parse=html=>new DOMParser().parseFromString(html,'text/html');
const clean=c=>c?.page==='최신 안내'&&c?.qr==='정상';

function Owned({links,busy,period,refresh}){
  const [checks,setChecks]=useState(null),[running,setRunning]=useState(false);
  const lock=useRef(false);
  const visible=links.filter(l=>l.published);
  async function check(){
    if(lock.current)return;
    lock.current=true;setRunning(true);setChecks(null);
    try{
      const current=await refresh();
      if(!current?.overview)return;
      const pending=current.overview.mine.filter(l=>l.published);
      const results=new Map();
      let index=0;
      const worker=async()=>{
        while(index<pending.length){
          const link=pending[index++];
          const status=await checkPublished(link,fetch,parse);
          results.set(link.slug,{...status,revision:link.updatedAt});
        }
      };
      await Promise.all([worker(),worker()]);
      setChecks({results,at:new Date().toISOString()});
    }finally{lock.current=false;setRunning(false)}
  }
  const checked=l=>{
    const check=checks?.results.get(l.slug);
    return l.published&&check?.revision===l.updatedAt?check:null;
  };
  const n=visible.filter(l=>clean(checked(l))).length;
  return <div className={css.owned}>
    <div className={css.row}>
      <div><h3>내 작업실의 링크</h3><small>지점 이름을 누르면 해당 링크의 주간 분석과 문의가 열립니다.</small></div>
      {visible.length>0&&<button type="button" className={css.check} onClick={check} disabled={running||busy}>{running?'확인 중…':'공개 화면·QR 점검'}</button>}
    </div>
    <div role="status" aria-live="polite">
      {running?<p>로그인 없이 공개 화면의 수정 시각과 QR 파일을 확인하고 있습니다.</p>:checks&&<p className={n===visible.length?css.pass:css.warn}>
        {when(checks.at)} 점검 · 최신 안내와 QR 모두 확인 {n}/{visible.length}곳
        {n<visible.length?' · 아래 지점별 결과를 확인하세요.':''}
      </p>}
    </div>
    {links.map(link=>{
      const event=link.periods[period],result=checked(link);
      return <div className={css.branch} key={link.slug}>
        <div>
          <a href={ops+'&link='+encodeURIComponent(link.slug)} className={css.title}>{link.title} ↗</a>
          <small>{link.published?'공개':'비공개'} · {when(link.updatedAt)} 수정{link.expired?' · 공지 기한 종료':''}</small>
        </div>
        <div className={css.detail}>
          <span>조회 <b>{num(event.view)}</b></span><span>지도 <b>{num(event.directions)}</b></span>
          <span>문의 <b>{num(event.inquiry)}</b></span>
          <span className={link.waiting?css.needs:''}>미답변 <b>{num(link.waiting)}</b></span>
        </div>
        <div>{link.published&&<a href={'/live/'+link.slug+'?qa=1'} target="_blank" rel="noopener noreferrer" className={css.link}>미리보기 ↗</a>}
          {result&&<small className={clean(result)?css.ok:css.needs}>{result.page} · QR {result.qr}</small>}
        </div>
      </div>;
    })}
  </div>;
}

export default function AdminLiveLinks({filters,onFilters}){
  const [result,setResult]=useState(null);
  const [period,setPeriod]=useState(7);
  const [failed,setFailed]=useState(false),[busy,setBusy]=useState(true);
  const seq=useRef(0);
  const refresh=useCallback(async()=>{
    const id=++seq.current;
    setBusy(true);
    try{
      const data=await fetchWithAuth('/api/admin/live-links',{cache:'no-store',timeoutMs:18000});
      if(id!==seq.current)return;
      if(!data?.ok||!data?.overview)throw Error();
      setResult(data);setFailed(false);return data;
    }catch{
      if(id===seq.current){setFailed(true);setResult(null)}
    }finally{if(id===seq.current)setBusy(false)}
  },[]);
  useEffect(()=>{
    refresh();
    const update=()=>{if(document.visibilityState==='visible')refresh()};
    const timer=setInterval(update,60000);
    document.addEventListener('visibilitychange',update);
    return ()=>{seq.current++;clearInterval(timer);document.removeEventListener('visibilitychange',update)};
  },[refresh]);
  const data=result?.overview;
  const span=data?.periods[period];
  return <section aria-label="고객 링크 운영 현황" className={css.card} aria-busy={busy}>
    <div className={css.row}>
      <div>
        <h2>고객 링크 현황</h2>
        {data&&<small>전체 서비스 · {when(data.asOf)} 기준 · 한국시간 · 1분마다 갱신</small>}
      </div>
      <div className={css.buttons}>
        <div className={css.toggle} role="group" aria-label="고객 링크 집계 기간">
          {periods.map(([n,name])=><button type="button" key={n} aria-pressed={n===period} onClick={()=>setPeriod(n)}>{name}</button>)}
        </div>
        <button type="button" onClick={refresh} disabled={busy}>{busy?'조회 중…':'새로고침'}</button>
      </div>
    </div>
    {failed&&<p className={css.warn} role="alert">고객 링크 집계에 실패했습니다. 새로고침으로 다시 확인하세요.</p>}
    {data&&<>
      <div className={css.summary}>
        <div><span>공개 링크</span><b>{num(data.published)}<small> / {num(data.registered)}</small></b><small>공개 계정 {num(data.publishers)}개</small></div>
        <div><span>지점 조회</span><b>{num(span.events.view)}</b><small>조회된 링크 {num(span.active)}개</small></div>
        <div><span>지도 클릭</span><b>{num(span.events.directions)}</b><small>홈페이지 클릭 {num(span.events.website)}건</small></div>
        <div><span>문의 접수</span><b>{num(span.events.inquiry)}</b><small>문의 열기 {num(span.events.question_open)}건</small></div>
        <div><span>미답변 · 30일</span><b className={data.waiting?css.needs:''}>{num(data.waiting)}</b><small>24시간 이상 {num(data.older)}건</small></div>
      </div>
      <div className={css.priority}>
        <div><strong>{data.waiting?'최근 30일 문의 중 '+num(data.waiting)+'건이 답변을 기다립니다.':
          !data.published?'아직 공개된 고객 링크가 없습니다.':
          data.expired?'공지 기한이 끝난 링크 '+num(data.expired)+'개를 확인하세요.':
          !span.events.view?'선택한 기간에 고객의 지점 조회가 없습니다.':'지점과 유입 경로별로 고객 반응을 확인하세요.'}</strong>
          <small>{data.waiting?'미답변은 각 계정의 작업실에서 처리합니다.':data.published&&!span.events.view?'채널을 골라 고객용 주소를 복사하세요. 미리보기와 테스트는 고객 집계에서 제외합니다.':'공개 상태와 미답변은 기간을 바꿔도 현재 기준으로 표시합니다.'}</small>
        </div>
        <a className={css.action} href={ops}>내 고객 링크 열기 →</a>
      </div>
      <div>
        <small>{span.from} ~ {data.today} · 통합 페이지 조회 {num(span.hubViews)}회는 별도 집계합니다. 지도 클릭은 실제 방문 여부를 보여주지 않습니다.</small>
        <details><summary>유입 경로와 테스트 기록</summary>
          <div className={css.table} role="region" aria-label="경로별 활동" tabIndex={0}>
            <table><thead><tr><th>유입 경로</th>{labels.map(([k,label])=><th key={k}>{label}</th>)}</tr></thead>
              <tbody>{[...span.bySource.map(r=>[channels[r.source],r]),['고객 합계',span.events],['테스트 · 제외',span.test]].map(([name,row])=>
                <tr key={name}><th scope="row">{name}</th>{labels.map(([k])=><td key={k}>{num(row[k])}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <small>통합 페이지 테스트 조회 {span.testHubViews}회 · 경로는 공유 주소 기준입니다. 조회와 클릭은 지점·탭·행동별로 하루 한 번씩 기록합니다.</small>
        </details>
      </div>
      <ActionBoard key={data.today} links={data.mine} admin filters={filters} onFilters={onFilters}/>
      {data.mine.length>0&&<Owned links={data.mine} period={period} busy={busy} refresh={refresh}/>}
      <small>등록 계정 {data.accounts}개 · 기한이 종료된 공개 공지 {data.expired}개{result.version?' · 배포 버전 '+result.version:''}</small>
    </>}
  </section>;
}
