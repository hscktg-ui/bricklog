"use client";
import { useState } from "react";
import { paragraphIssues } from "@/lib/operations/paragraphReview.mjs";

export default function ColumnPicker({store,busy,index,onPick}) {
  const [catalog,setCatalog]=useState(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(false);
  const [id,select]=useState("");
  const name=String(store.name || "").trim(), location=String(store.branch || "").trim();
  const label=!location||name.replace(/\s/g,"").includes(location.replace(/\s/g,""))?name:name+" "+location;
  const article=catalog?.editorialColumn(id,label);
  const draft=article ? {title:article.title,text:catalog.columnCopy(article)} : null;
  const matches=paragraphIssues(draft,store,index);
  async function load(){
    setError(false);setLoading(true);
    try {
      setCatalog(await import("@/lib/editorial/column.mjs"));
    } catch { setError(true); }
    finally { setLoading(false); }
  }
  if (!catalog) return <div className="bo-row">
    <button type="button" className="bo-btn" disabled={loading||busy} onClick={load}>{loading?"불러오는 중…":"주제별 블로그 원고 불러오기"}</button>
    {error&&<small role="alert">목록을 불러오지 못했습니다. 다시 시도해 주세요.</small>}
  </div>;
  return <div className="bo-tip">
    <label>주제별 블로그 원고
      <select value={id} onChange={e=>select(e.target.value)}>
        <option value="">가구 · 설계 · 인쇄 주제 선택</option>
        {catalog.columnChoices(label).map(item=><option key={item.key} value={item.key}>{item.label}</option>)}
      </select>
    </label>
    {article&&<><p><strong>{article.title}</strong></p><p>{article.sections[0].body.split("\n")[0]}</p></>}
    {id&&!draft&&<small role="alert">등록한 상호와 지점명을 확인해 주세요.</small>}
    {matches.length>0&&<p role="alert">{matches[0].reason} 다른 주제를 선택해 주세요.</p>}
    <small>일반 정보 글입니다. 지점의 재고·가격·영업 조건은 포함하지 않습니다. 검수창에 넣어도 자동으로 저장되거나 게시되지 않습니다.</small>
    <div className="bo-row">
      <button className="bo-btn" type="button" onClick={()=>{select("");setCatalog(null);}}>닫기</button>
      <button className="bo-btn main" type="button" disabled={busy||!draft||matches.length>0||draft.title.length>120} onClick={()=>onPick(draft)}>검수창에 넣기</button>
    </div>
  </div>;
}
