// Input is pasted by the operator. Never save briefs in URLs or browser storage.
export function parseBriefs(text) {
  const lines=String(text).trim().split(/\r?\n/).filter(line=>line.trim());
  if (!lines.length || lines.length>30) throw Error("한 번에 1~30행을 입력하세요.");
  const seen=new Set();
  return lines.map((line,i)=>{
    const a=line.split(/\t|[|]/u).map(s=>s.trim());
    if((a.length!==4 && (a.length!==5 || a[4].length<12)) || a.some((v,j)=>!v||v.length>[80,48,60,160,300][j]||/[<>\u0000-\u001f]/u.test(v)))
      throw Error((i+1)+"행의 상호, 지역, 업종, 주제를 확인하세요.");
    const key=a.slice(0,4).join("|").normalize("NFKC").replace(/\s/g,"").toLowerCase();
    if(seen.has(key))throw Error((i+1)+"행에 같은 요청이 있습니다.");
    seen.add(key);
    const [brandName,region,industry,topic,reference]=a;
    return {brandName,region,industry,topic,...(reference?{reference}:{})};
  });
}

export function deliveryLabel(pack) {
  const m=pack?._meta||{};
  if(pack?.isPreview||m.isPreview||pack?.localGuidePreview||m.deliveryPreview||m.deliveryGrade==="draft"||
      /preview|fallback|local_|rescue|mock|template/.test(m.generationMode||"")) return "미리보기·대체 원고";
  if(m.outputWithheld||m.softPass||m.passOutput===false||m.publishReady===false)return "검토 필요";
  if(m.publishReady===true && m.contentQualityDelivered===true && m.llmGenerated===true) return "서버 발행 가능 표시";
  return "발행 판정 확인 필요";
}

export function summarizeInput(src) {
  return Object.fromEntries(["brandName","region","industry","topic","mainKeyword","v4Speaker","contentPersona","contentPersonaSubtype","blogLengthTier","v2PreWriteVerified","researchFacts","researchEnabled","knowledgeExpansionReady"].filter(key=>src[key]!=null).map(key=>[key,src[key]]));
}
