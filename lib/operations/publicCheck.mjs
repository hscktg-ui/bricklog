import { auditText, rulesFromText } from './audit.mjs';
import { scan } from './workspace.mjs';

export const examples = [
  ['카페', '아메리카노 4,500원', '아메리카노는 4,000원입니다.', '아메리카노는 4,500원입니다.'],
  ['수업', '수업료는 1회 5만 원입니다.', '개인 수업료는 1회 6만 원입니다.', '개인 수업료는 1회 5만 원입니다.'],
  ['쇼핑몰', '배송 불가. 방문 수령만 가능합니다.', '전국 배송 가능합니다.', '배송은 불가합니다. 방문 수령만 가능합니다.'],
  ['미용실', '당일 예약 불가', '당일 예약 가능합니다.', '당일 예약은 받지 않습니다.'],
  ['모임', '회비 2만 원. 카드 결제만 가능.', '모임 회비는 2만 원입니다. 현금 결제도 가능합니다.', '모임 회비는 2만 원입니다. 카드 결제만 가능합니다.']
];

// Report only comparisons the local rules can actually make. In particular,
// an empty result for an unrelated date, address or free-form phrase is not a pass.
function fields(r) {
  return [r.prices.length && '가격', (r.payment==='card'||r.permittedPayments?.length)&&'결제',
    r.reservation!=='unknown'&&'예약', r.delivery!=='unknown'&&'배송',
    (r.hours==='24h'||r.hoursRange)&&'영업시간'].filter(Boolean);
}

// Only warn about explicit identifiers present in both fields. A missing
// address or a short name on its own is never proof of a wrong location.
function locationWarnings(facts, text) {
  const key = value => value.normalize("NFKC").replace(/\s+/g,"").toLowerCase();
  const branch = value => value.trim().match(/^(?:매장명?|지점명)?\s*[:：]?\s*([가-힣A-Za-z0-9&-]{1,18}(?:[ \t]+[가-힣A-Za-z0-9&-]{1,18}){0,4}?(?:점|스퀘어))(?=\s|[.,|:：]|$|에서|입니다|은|는)/u)?.[1];
  const street = value => value.match(/[가-힣A-Za-z0-9·]{2,24}(?:로|길)\s+\d{1,5}(?:-\d{1,5})?(?:번길)?(?![0-9-]|\s*(?:원|만|천|억|개월|시간|시|분|명|개|회|일|건|%|₩))/u)?.[0];
  const issues=[];
  // A leading standalone business label may omit the word "branch". Only
  // compare such headings if the identical policy follows on both sides.
  const heading = value => value.trim().match(/^([가-힣A-Za-z0-9& -]{3,40}?)(?:[.\n]\s*|\s+(?=(?:상담 |당일 |방문 )?(?:예약|배송|결제|운영시간|영업시간)))([\s\S]+)$/u);
  const a=heading(facts), b=heading(text);
  if(a && b && key(a[1])!==key(b[1]) && key(a[2])===key(b[2]) &&
     !(branch(facts) && branch(text)) && !street(facts) && !street(text) &&
     !/영업|운영|예약|결제|가능|불가|배송|가격|시간|원$|합니다|입니다/u.test(a[1]+" "+b[1]) &&
     /예약|결제|배송|영업시간|운영시간/u.test(a[2])) {
    issues.push({field:"지점",severity:"check",quote:b[1],
      reason:"첫 줄의 표기가 기준 ‘"+a[1]+"’과 다릅니다.",
      suggestion:"같은 업체의 안내인지 상호와 지점명을 확인하세요."});
  }
  for (const [field, extract] of Object.entries({"지점":branch,"주소":street})) {
    const left=extract(facts), right=extract(text);
    if (!left || !right || key(left)===key(right)) continue;
    if (field==="지점" && /^(?:지점|매장|장점|단점|주의점|시점|요점|차이점|할인점|백화점|음식점)$/.test(key(right))) continue;
    issues.push({field,severity:"check",quote:right,
      reason:"기준에 적힌 ‘"+left+"’과 표기가 다릅니다.",
      suggestion:"같은 매장인지 확인한 뒤 지점명과 주소를 맞춰 주세요."});
  }
  return issues;
}

export function checkPublicText(facts, text) {
  if(!facts.trim()||!text.trim()) return {type:'empty'};
  const ambiguous=auditText(facts).filter(i=>i.severity==='block');
  if(ambiguous.length) return {type:'ambiguous',fields:[...new Set(ambiguous.map(i=>i.field))]};
  const issues=scan(text,{facts,branch:'',banned:''});
  for(const warning of locationWarnings(facts,text)) {
    if(!issues.some(item=>item.field===warning.field)) issues.push(warning);
  }
  if(issues.length)return {type:'issues',issues};
  const a=rulesFromText(facts),b=rulesFromText(text);
  const inText=fields(b);
  const comparable=fields(a).filter(key=>inText.includes(key)).filter(key=>{
    if(key==='예약')return a.reservation===b.reservation && a.reservationScope===b.reservationScope && !!a.sameDayBooking===!!b.sameDayBooking;
    if(key==='배송')return a.delivery===b.delivery && !!a.sameDayDelivery===!!b.sameDayDelivery;
    if(key==='가격') {
      if(!b.prices.every(value=>a.prices.includes(value))) return false;
      if(!a.itemPrices?.length && !b.itemPrices?.length) return true;
      return Boolean(a.itemPrices?.length && b.itemPrices?.length &&
        b.itemPrices.every(item=>a.itemPrices.some(known=>known.subject===item.subject &&
          item.prices.every(price=>known.prices.includes(price)))));
    }
    if(key==='결제')return a.payment==='card' ? b.payment==='card' : b.permittedPayments?.every(i=>a.permittedPayments.includes(i));
    return a.hours===b.hours && a.hoursRange===b.hoursRange;
  });
  if(!comparable.length)return {type:'unknown'};
  return {type:'compared',fields:comparable,unmatched:fields(a).filter(x=>!comparable.includes(x))};
}
