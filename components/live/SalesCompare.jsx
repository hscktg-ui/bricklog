"use client";

import { useRef, useState } from "react";
import { decodeSales, MAX_CSV_BYTES, salesTemplate } from "../../lib/live/sales.mjs";
import s from "./SalesCompare.module.css";

const number=n=>n.toLocaleString("ko-KR");

function LocalComparison({report}) {
  const [comparison, setComparison]=useState(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const fileInput=useRef(null);

  function download(){
    setError("");
    try{
      const file=new Blob([salesTemplate(report)],{type:"text/csv;charset=utf-8"});
      const a=document.createElement("a");
      const url=URL.createObjectURL(file);
      a.href=url;
      a.download="BRICLOG-sales-"+report.start+"-"+report.end+".csv";
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),10000);
    }catch{setError("양식을 만들 수 없습니다. 주간 분석을 다시 불러와 주세요.");}
  }

  async function read(event){
    const file=event.target.files?.[0];
    event.target.value="";
    if (!file || busy) return;
    setComparison(null);
    setError("");
    if(!/\.csv$/i.test(file.name)||file.size>MAX_CSV_BYTES){
      setError("1MB 이하의 UTF-8 CSV 파일을 선택하세요.");
      return;
    }
    setBusy(true);
    let bytes;
    try { bytes=await file.arrayBuffer(); }
    catch { setError("파일을 읽을 수 없습니다. 다시 선택하세요.");setBusy(false);return; }
    try { setComparison(decodeSales(report,bytes)); }
    catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <details className={s.box+" ph-no-capture ph-mask"} data-private="true">
    <summary>매출 대조 · CSV로 확인</summary>
    <div className={s.body} aria-busy={busy}>
      <p>날짜와 지점코드가 채워진 양식에 일별 결제 건수와 매출액(원)을 입력해 주세요. 두 칸이 모두 채워진 날짜만 비교합니다. 0도 집계해요.</p>
      <div className={s.actions}>
        <button type="button" onClick={download}>양식 받기</button>
        <input hidden type="file" ref={fileInput} accept=".csv,text/csv" onChange={read} aria-label="일별 합계 CSV 파일"/>
        <button type="button" disabled={busy} className={s.pick} onClick={()=>fileInput.current?.click()}>{busy?"읽는 중…":"CSV 선택"}</button>
        {comparison&&<button type="button" onClick={()=>setComparison(null)}>결과 지우기</button>}
      </div>
      <small>고객 정보 없이 일별 합계만 담은 UTF-8 CSV를 사용하세요. 파일은 이 기기에서만 읽고 결과는 새로고침하면 사라져요.</small>
      {error&&<p className={s.error} role="alert">{error}</p>}
      {comparison&&<div className={s.results} aria-live="polite">
        <p>지점 {comparison.results.length}곳 · 같은 날짜의 기록만 합산했어요.{comparison.incomplete>0&&" 숫자 한 칸이 빈 "+comparison.incomplete+"개 행은 제외했어요."}</p>
        {comparison.results.map(row=><div className={s.shop} key={row.slug}>
          <strong>{row.title}</strong>
          <small>{row.dates.length}일 합계 · {row.dates.map(d=>d.slice(5).replace("-","/")).join(", ")}</small>
          <dl className={s.data}>
            <div><dt>링크 조회</dt><dd>{number(row.view)}회</dd></div>
            <div><dt>접수 문의</dt><dd>{number(row.inquiry)}건</dd></div>
            <div><dt>결제</dt><dd>{number(row.count)}건</dd></div>
            <div><dt>매출</dt><dd>{number(row.amount)}원</dd></div>
          </dl>
        </div>)}
        <small>매출은 입력한 지점의 하루 전체 금액입니다. 링크를 보고 구매한 금액은 구분할 수 없어요.</small>
      </div>}
    </div>
  </details>;
}

export default function SalesCompare({report}) {
  if(!report?.stores?.length) return null;
  const scope=JSON.stringify([report.start,report.end,report.stores.map(l=>[l.slug,l.title,l.daily])]);
  return <LocalComparison key={scope} report={report}/>;
}
