import { auditText, rulesFromText } from './audit.mjs';
import { STORES, storeBySlug } from './stores.mjs';
const flat = s=>String(s||'').replace(/[\s·]/g,'');
export function scan(text,store,all=[],live=false) {
  const official=storeBySlug(store.slug);
  const facts=rulesFromText(store.facts);
  const rules={...facts,branch:store.branch||facts.branch,branchAliases:Boolean(official),
    branches:all.filter(s=>s.id!==store.id).map(s=>s.branch).filter(Boolean),
    banned:(store.banned||'').split(/[,\n]/).map(x=>x.trim()).filter(Boolean)};
  if(official)rules.priceScope='꽃다발';
  const findings=auditText(text,rules);
  const rest=all.concat(official?STORES:[]);
  const foreign=rest.find(r=>r.address&&r.address!==store.address&&r.address.length>=6&&flat(text).includes(flat(r.address)));
  if(foreign)findings.unshift({severity:'block',field:'주소',quote:foreign.address,reason:'다른 지점의 주소가 있습니다.',suggestion:store.address||'대상 지점의 정확한 주소를 확인하세요.'});
  if(live){
    const missing = [];
    if(!flat(text).includes(flat(store.branch)))missing.push('지점명');
    if(store.address&&!flat(text).includes(flat(store.address)))missing.push('주소');
    const observed=rulesFromText(text);
    if(facts.payment==='card'&&observed.payment!=='card')missing.push('카드 전용');
    if(facts.hours==='24h'){
      if(observed.hours!=='24h')missing.push('24시간');
      // Some store pages split the label and the hours across separate rows.
      const slot = text.match(/(?:^|\n)\s*(?:영업|영업시간|운영시간)[ \t]*[:：]?[ \t]*\r?\n[ \t]*([^\r\n]+)/u)?.[1]?.trim();
      if(slot && !/24\s*시간|24h|00:00\s*[-–~]\s*24:00|0시부터\s*24시/i.test(slot)){
        if(/(?:오전|오후)?\s*\d{1,2}(?:시|:\d{2})\s*(?:부터|[-–~])\s*(?:오전|오후)?\s*\d{1,2}(?:시|:\d{2})/u.test(slot))
          findings.push({severity:'block',field:'영업시간',quote:slot,reason:'공식 영업시간이 24시간 기준과 충돌합니다.',suggestion:'매장 운영시간과 상담 시간을 구분해 확인하세요.'});
        else missing.push('영업시간 항목');
      }
    }
    if(facts.prices.some(p=>!observed.prices.includes(p)))missing.push('판매가');
    if(facts.reservation==='off'&&(observed.reservation!=='off'||
      (facts.reservationScope&&facts.reservationScope!==observed.reservationScope)))missing.push((facts.reservationScope||'')+' 예약 중단');
    if(facts.displayBouquets&&!observed.displayBouquets)missing.push('진열 꽃다발 사전 주문·픽업 예약·보관 제한');
    if(missing.length)findings.push({severity:'check',field:'공식 안내',quote:missing.join(' · '),reason:'페이지에서 기준을 모두 확인하지 못했습니다.',suggestion:'원문과 최신 기준을 대조하세요.'});
  }
  return findings;
}
export const auditState=(issues)=>issues.some(i=>i.severity==='block')?'충돌':issues.length?'확인 필요':'충돌 없음';
export const recordStatus=(d,store,all)=>{
  if(d.kind==='live'&&(store.unavailable||!d.text?.trim()))return '확인 실패';
  const issues=scan(d.text,store,all,d.kind==='live');
  if(issues.length)return auditState(issues);
  if(d.kind==='live')return '원문 일치';
  return d.verified?'반영 확인':d.approved?'재확인 대기':'승인 대기';
};
export function reviewedStore(store,source,all) {
  if(source.error||!source.text?.trim())return {...store,unavailable:source.error||'원문을 확인하지 못했습니다.',checked:source.at};
  const doc={id:'web-'+store.slug,title:'공식 홈페이지',kind:'live',text:source.text,url:source.url,at:source.at};
  const prior=store.docs.find(d=>d.id===doc.id);
  const reparse=prior&&!prior.sectionOnly;
  doc.sectionOnly=true;
  const diff=prior&&!reparse&&prior.text!==doc.text;
  const event={at:doc.at,what:reparse?'메뉴 제외 후 본문 재검수':diff?'홈페이지 변경 감지':'홈페이지 조회',note:auditState(scan(doc.text,store,all,true)),url:doc.url,...(diff?{before:prior.text,after:doc.text}:{})};
  return {...store,checked:doc.at,unavailable:'',docs:[doc,...store.docs.filter(d=>d.id!==doc.id)],changes:[event,...store.changes].slice(0,100)};
}
export function revisedStore(old,edit,at) {
  const {name,branch,address,url,facts,basis,banned}=edit;
  const updated={...old,name,branch,address,url,facts,basis,banned,updated:at};
  const before=['name','branch','address','url','facts','basis','banned'].filter(k=>old[k]!==edit[k]);
  if(!before.length)return old;
  updated.docs=old.docs.map(d=>({...d,approved:null,verified:null,ai:[]}));
  updated.changes=[{at,what:'지점 기준 변경 · 기존 승인 재검토',note:basis,before:before.map(k=>old[k]).join(' / '),after:before.map(k=>edit[k]).join(' / ')},...old.changes].slice(0,100);
  return updated;
}
