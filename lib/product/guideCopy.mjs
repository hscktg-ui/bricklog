// Information articles have no witness. Keep the author's paragraph boundaries,
// measurements and quotations. Never add sentences or replace deleted text.
const endings = [
  ["없습니다","없어요"],["있습니다","있어요"],["좋습니다","좋아요"],["같습니다","같아요"],
  ["쉽습니다","쉬워요"],["어렵습니다","어려워요"],["낫습니다","나아요"],["맞습니다","맞아요"],
  ["남습니다","남아요"],["많습니다","많아요"],["작습니다","작아요"],["깁니다","길어요"],
  ["넓습니다","넓어요"],["큽니다","커요"],["높습니다","높아요"],["낮습니다","낮아요"],
  ["가깝습니다","가까워요"],["불편합니다","불편해요"],["필요합니다","필요해요"],
  ["줄어듭니다","줄어들어요"],["늘어납니다","늘어나요"],["달라집니다","달라져요"],
  ["해집니다","해져요"],["워집니다","워져요"],["아닙니다","아니에요"],["됩니다","돼요"],
  ["보입니다","보여요"],["쓰입니다","쓰여요"],["놓입니다","놓여요"],["줄입니다","줄여요"],["붙입니다","붙여요"],["입니다","이죠"],["합니다","하죠"],["않습니다","않아요"],
];
function informal(s) {
  // Do not rewrite direct quotations or open ended fragments.
  if (/["“”‘’「」]/u.test(s)) return s;
  return s.replace(/([가-힣]+)(?=[.!。](?:\s|$))/gu, word=>{
    for(const [from,to] of endings) {
      if(!word.endsWith(from)) continue;
      const stem=word.slice(0,-from.length);
      if(from==="입니다" && stem && (stem.charCodeAt(stem.length-1)-44032)%28===0) return stem+"죠";
      if(from==="깁니다" && stem) return word;
      return stem+to;
    }
    // Regular polite endings, e.g. 바뀝니다 → 바뀌죠. Avoid irregular forms.
    if (/^(?:.*)(살핍|줄입|바뀝|바꿉|보입|놓입|나뉩|달립|보탭|늘립|올립|잡힙|생깁|적힙|열립|그립|옮깁|걸립|돌립|보냅|정해집|줍|둡|봅)니다$/u.test(word)) {
      return word.slice(0,-3)+String.fromCharCode(word.charCodeAt(word.length-3)-17)+"죠";
    }
    return word;
  });
}
export function editGuideCopy(pack) {
  const seen=new Set();
  let nouns=0, explanations=0;
  const polish=line=>{
    let s=informal(line.trim());
    if (!/["“”‘’「」]/.test(s)) {
      s=s.replace(/(해요|이에요|예요)(?=[.!。](?:\s|$))/gu,(_,e)=>{
        nouns++;
        return nouns===1 ? e : e==="해요"?"하죠":e==="이에요"?"이죠":"죠";
      });
      s=s.replace(/거든요(?=\.(?:\s|$))/gu,m=>(++explanations<=2?m:"죠"));
    }
    return s;
  };
  function body(value) {
    return String(value||"").split(/\n+/u).map(line=>line.split(/(?<=[.!?。])\s+/u)
      .map(polish).filter(s=>{
        if (!s) return false;
        const key=s.normalize("NFC").replace(/\s+/gu," ");
        if(key.length<18)return true;
        if(seen.has(key))return false;
        seen.add(key);
        return true;
      }).join(" ")).filter(Boolean).join("\n\n");
  }
  return {...pack,sections:pack.sections.map(sec=>({...sec,body:body(sec.body)})),conclusion:body(pack.conclusion)};
}
