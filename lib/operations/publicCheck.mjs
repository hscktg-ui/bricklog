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

export function checkPublicText(facts, text) {
  if(!facts.trim()||!text.trim()) return {type:'empty'};
  const ambiguous=auditText(facts).filter(i=>i.severity==='block');
  if(ambiguous.length) return {type:'ambiguous',fields:[...new Set(ambiguous.map(i=>i.field))]};
  const issues=scan(text,{facts,branch:'',banned:''});
  if(issues.length)return {type:'issues',issues};
  const a=rulesFromText(facts),b=rulesFromText(text);
  const inText=fields(b);
  const comparable=fields(a).filter(key=>inText.includes(key)).filter(key=>{
    if(key==='예약')return a.reservation===b.reservation && a.reservationScope===b.reservationScope && !!a.sameDayBooking===!!b.sameDayBooking;
    if(key==='배송')return a.delivery===b.delivery && !!a.sameDayDelivery===!!b.sameDayDelivery;
    if(key==='가격')return !a.priceSubjects?.length || !b.priceSubjects?.length || b.priceSubjects.every(i=>a.priceSubjects.includes(i));
    if(key==='결제')return a.payment==='card' ? b.payment==='card' : b.permittedPayments?.every(i=>a.permittedPayments.includes(i));
    return a.hours===b.hours && a.hoursRange===b.hoursRange;
  });
  if(!comparable.length)return {type:'unknown'};
  return {type:'compared',fields:comparable,unmatched:fields(a).filter(x=>!comparable.includes(x))};
}
