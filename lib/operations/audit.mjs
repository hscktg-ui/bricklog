// Shared by server and client. Pure, local checks: an empty result only means
// that this rule set found no conflict, not that a source was verified.
const compact = s => String(s ?? "").normalize("NFKC").toLowerCase().replace(/[\s#_*~·ㆍ]+/gu, "");
const quotes = s => String(s ?? "").split(/(?:[\r\n!?。;|]+|\.(?!\d)|,(?!\d{3}\b)|(?<=지만|였으나|했으나|였는데|했는데)\s+)/u)
  .map(q => q.trim()).filter(Boolean);
const topic = /예약|배송|배달|택배|현금|계좌이체|무통장입금|nfc|간편결제|카카오페이|네이버페이|카드|영업시간|운영시간/gu;
const items = ["꽃바구니", "꽃다발", "화병", "화분", "케이크", "좌석", "단체", "상담", "방문", "클래스", "수업", "룸"];
const nonGoods = /배송비|배달비|택배비|주차비|수수료|예약금|할인액|쿠폰|적립금|이상구매|이상주문|환불금|상품권/u;
const previous = /(?:과거|예전|이전|기존|지난해|작년)(?:에는?|엔)|원래는|변경전/u;
const now = /오늘부터|이제부터|현재는?|지금은|이제는?|변경후|앞으로는?|→|->/u;
// A same-day restriction says nothing about another day.
const todayOnly = q => /(?:당일|오늘)(?:방문|수업|상담|시술|주문|네이버|전화)?(?:예약|배송|배달|택배)/u.test(compact(q));
const laterDay = q => /(?:다음날|내일|다음주|모레|익일|전날|하루전|\d+일(?:전|뒤|후|이내)|이틀(?:전|뒤|후)).{0,8}(?:예약|배송|배달|택배)/u.test(compact(q));
const suffix = /^(?:접수|서비스|지원|안내|결제|지불|주문|사용|이용|운영|수단|방식|제공|취급|일정|은|는|이|가(?!능)|도|을|를|만|더이상|일시|잠시|전면|현재|아직|당분간|지금|:|으로|로|진행){0,9}/u;
const no = /^(?:불가|중단|중지|종료|미지원|미제공|미운영|미취급|마감(?:됐|되었|입니다|했|$)|제외|불허|폐지|금지|거절|정지|받지않|하지않|하지못|가능하지않|해드리지않|해드릴수없|해드리지못|받을수없|할수없|하실수없|되지않|되지못|어렵|어려|못(?:해|합|받|하)|안(?:받|됩|돼|되|해|합|하|됨)|없(?:음|어|는|습|다|고|$)|대신|말고|x(?:$|[./()]))/u;
const unsure = /^(?:확인(?:중|필요)|미정|미확정|정해지지않|확정되지않|검토중|추후안내|준비중|예정|여부|가능여부|미상|문의필요|필요없|필요하지않|없이|없어도|없이는|하지않아도|안해도|하실필요|해야하나요|가능한가|가능할까|관련|정책|조건|주의|표현)/u;
const yes = /^(?:할수있|하실수있|가능|허용|개시|재개|시작|권장|권해|된|됩|돼|되|받|해|하|신청|중|주세|바랍|원하|문의|연락|추천|필수|예약|드립|보내|미리|환영|부탁|빠르게|차고|꽉|완료|유료|무료|오후|오전|마감될|있|열려|ok|o$)/u;
function scopeOf(pre, post) {
  return items.find(x => pre.slice(-16).includes(x) || post.startsWith(x)) || "";
}
function readClaims(text) {
  const out = [];
  for (const quote of quotes(text)) {
    const s = compact(quote);
    const matches = Array.from(s.matchAll(topic));
    const claim = (field, value, scope = "") => out.push({ field, value, scope, quote });
    for (let i=0; i<matches.length; i++) {
      const {index:at, 0:word} = matches[i];
      const pre=s.slice(Math.max(0,at-22),at), after=s.slice(at+word.length,at+word.length+38), next=matches[i+1];
      const adjacent=next ? next.index-at-word.length : after.length;
      const local=after.slice(0,Math.min(38,adjacent));
      // "예약·배송 불가" and "현금 및 계좌이체 불가" share one predicate.
      const tail=next && /^(?:결제)?(?:과|와|및|이나|나|또는|[/+&])?$/.test(local)
        ? after.slice(0,38).replace(/^(?:결제)?(?:(?:과|와|및|이나|나|또는|[/+&])?(?:예약|배송|배달|택배|현금|계좌이체|카드|nfc)){1,4}/u,"")
        : local;
      if (previous.test(pre) && !now.test(pre.split(previous).pop())) continue;
      if (/(?:했|됐|였|받았|이었|되었|가능하였|했었|가능했|받았었)(?:지만|으나|는데|다가|었지만)|했던|가능했어요|이었어요|변경전|→|->/.test(local)) continue;
      if (/(?:예시|금지어|잘못된표현|사용금지|잘못된안내)[:(]?$/.test(pre)) continue;
      const predicate = tail.replace(suffix, "")
        .replace(/^(?:네이버(?:플레이스)?|카카오톡?|전화|온라인|앱|매장|홈페이지|문자|톡)(?:에서도|에서|으로도|으로|로도|로|을통해|를통해)/u,"");
      if (unsure.test(predicate) || /(?:가능한가요|가능할까요|되나요|되겠죠|받나요|가능할지|하나요|해도되나요)/.test(local)) continue;
      const negative = no.test(predicate) || /(?:불가|중단|금지|미지원|중지|종료)[:(]?$/.test(pre)
        || /^(?:은|는|이|가|을|를|도)?(?:받고있지않|하지않|없습니다|받지않|안받|안됩니다|안돼요)/.test(tail);
      if (word==="카드") {
        if (/메시지$|메세지$|축하$|감사$|포토$/.test(pre)) continue;
        if (negative) claim("카드","off");
        else if (/^(?:(?:로|로만|결제|결제는|결제만|결제시|사용|지불|사용이|만|로결제|결제는카드|만으로|이용|지참)){0,4}(?:전용|만(?:결제|가능|받|사용|됩|돼|이용|지불|해주세요|$))/.test(local)
          || /^(?:로만|만으로|결제만|만받|만돼|만됩|만사용|전용|만가능|만결제)/.test(local)
          || /(?:오직|오로지)$/.test(pre)
          || /(?:결제는|결제수단은|결제방법은)$/.test(pre) && /^만/.test(local)) claim("카드","only");
      } else if (word==="배송" || word==="배달" || word==="택배" || word==="예약") {
        const booking=word==="예약";
        if (booking && (/^(?:금|자명|자정보|자확인|하실필요|없이|안해도|하지않아도)/.test(local) || /(?:무|비)$/.test(pre))) continue;
        if (!booking && /^(?:비|료|지|기사|업체|상태)/.test(local)) continue;
        const scope=scopeOf(pre,after);
        const field=booking?"예약":"배송";
        if (negative) claim(field,"off",scope);
        else if (booking && /^제(?:로|만|운영|입니다|예요|$)/u.test(local) &&
          !/^제(?:로|만)?(?:운영)?(?:하지않|안|중단|폐지|종료|아님|가아니|는아니)/u.test(local)) claim(field,"on",scope);
        else if (yes.test(predicate) || /(?:당일|익일|즉시|전국|무료|새벽|빠른|오늘|직접|온라인|네이버|사전|전화|미리|카톡|메시지로|문자로|온라인으로|지금|바로|톡으로|방문전)$/.test(pre)
          || /^(?:은|는|을|를|이|가)?(?:하세요|하시면|해주세요|해주세|원하|부탁|필수|권장|받|접수중|접수합|마감임박|빠르|한정|신청|안내드|일정을|가능|진행합|해드림|중입니다|운영합|문의|원할|선착순)/.test(tail)
          || /^(?:은|는|이|가)?(?:미리)?연락/.test(tail)
          || /#(?:예약|배송|배달|택배)/.test(quote) && !tail) claim(field,"on",scope);
      } else if (!negative && !/(?:영업시간|운영시간)/.test(word)) {
        if (word==="현금" && /^영수증/.test(after)) continue;
        if (/^(?:이나|나|과|도|으로|만|또는|결제|사용|가능|환영|받|지원|지불|사용가능|이용|할인|카드|[/+&])/.test(after) ||
          yes.test(predicate) || /(?:카드[/+&]|카드|카드나|카드또는|카드와|카드및|결제는|결제수단은|결제방법|결제수단|카드결제및|카드결제또는|카드결제나)$/.test(pre) || (word==="nfc" && !after)) claim("결제","other",word);
      }
    }
    if (!previous.test(s) || now.test(s)) {
      if (/(?:^|[^0-9])24시간(?:영업|운영|무인|연중|열려|이용|오픈|방문|꽃집|매장|구매|$)|(?:운영시간|영업시간)[:]?24시간|24시무인|24h(?:$|운영|영업)/.test(s)
        && !/24시간(?:영업|운영)?(?:이아니|은아니|아니|종료|중단|불가|하지않)/.test(s)) claim("영업시간","24h");
      if (/24시간(?:영업|운영)?(?:이아니|은아니|아니|종료|중단|불가|하지않)/.test(s)
        || (!/배송|배달|예약|문의|픽업|상담|방문추천|할인|특가|행사|고객센터|전화|콜센터|주차|이벤트/.test(s)
        && !/00:00[-–~]?24:00|0시부터24시|00:00부터24:00/.test(s)
        && (/(?:오전|오후)?\d{1,2}(?:시|:\d\d)(?:부터|[-–~])?(?:오전|오후)?\d{1,2}(?:시|:\d\d)(?:까지)?(?:만|영업|운영|오픈|문을|이용)/.test(s)
        || /(?:영업시간|운영시간|매장영업|오픈시간)[:은는]?(?:오전|오후)?\d{1,2}(?:시|:\d\d)/.test(s)
        || /(?:오전|오후)?\d{1,2}(?:시|:\d\d)(?:에|까지)?(?:문을닫|영업종료|폐점|마감합|영업합니다|오픈합)/.test(s)))) claim("영업시간","limited");
    }
  }
  return out;
}

const storeMap = { "일산호수공원가로수길점":"일산호수공원점", "일산호수공원점":"일산호수공원점", "호수공원점":"일산호수공원점", "운정점":"운정점", "일산식사점":"식사점", "식사동점":"식사점", "식사점":"식사점", "삼송점":"삼송점" };
function storeName(name) {
  const n=compact(name);
  const id=Object.keys(storeMap).find(s=>n.endsWith(s)||n===s.slice(0,-1));
  return id ? storeMap[id] : n;
}
function pricedItems(quote) {
  const n=quote.normalize("NFKC").replace(/(\d),(?=\d{3}\b)/g,"$1");
  const prices=[];
  let start=0, subject="";
  // Korean retail price forms, including "1만·2만원", "1.5만 원" and "1만 5천 원".
  for(const m of n.matchAll(/(?<![\d.])(?:(\d{1,7}(?:\.\d{1,2})?)\s*만(?:\s*(\d)\s*천|\s*(\d{3,4}))?|(\d{1,4})\s*천|(\d{2,9})(?=\s*(?:원|₩|[·/ㆍ]\s*\d[\d,]*\s*원)))\s*(?:원|₩|(?=[·/ㆍ]|[ \t]*,\s*\d+\s*만))|(?<![가-힣\d])만\s*원/gu)) {
    const val=m[1]?Number(m[1])*10000+Number(m[2]||0)*1000+Number(m[3]||0):m[4]?Number(m[4])*1000:m[5]?Number(m[5]):10000;
    // A discount or an add-on is not the base sale price.
    const end=m.index+m[0].length;
    const after=n.slice(end,end+20).trimStart();
    if (/^(?:할인(?!가)|적립|캐시백|쿠폰|환급|추가할인|이상|미만|할인쿠폰)/u.test(after)) continue;
    const prefix=n.slice(start,m.index);
    // A bare second amount after a separator belongs to the same product.
    // A new label starts a separate comparison even within one sentence.
    const continuation = /^(?:과|와|또는|혹은|및|에서|부터|중|그리고)?$/u.test(compact(prefix));
    if (!prices.length || (!continuation && /[가-힣A-Za-z]/u.test(prefix))) {
      subject=priceSubject(prefix);
    }
    if (val > 0) prices.push({value:val,subject});
    start=end;
  }
  return prices;
}
const money = (quote) => pricedItems(quote).map(item=>item.value);
// Compare only explicit opening-hour ranges with unambiguous clocks.
// Day-specific exceptions, lessons and the hours of other services are excluded.
function clockRange(quote) {
  const s=quote.normalize("NFKC").replace(/[\s_*]+/gu,"");
  if (!/^(?:매장|가게|매일)?(?:영업|운영)시간/.test(s) || /평일|주말|요일|공휴일|브레이크|상담|수업|배송|예약|변경전|예전|이벤트/.test(s)) return "";
  const m=s.match(/시간(?:은|이|:)?(?:매일)?(오전|오후)?(\d{1,2})(?::([0-5]\d)|시(?:([0-5]?\d)분)?)(?:부터|[~–—-])(오전|오후)?(\d{1,2})(?::([0-5]\d)|시(?:([0-5]?\d)분)?)(?:까지)?(?:입니다|예요|이에요|운영합니다|영업합니다)?$/u);
  if(!m)return "";
  const clock=(ampm,h,mm)=>{
    if (ampm && (h<1||h>12))return "";
    if (ampm)h=h%12+(ampm==="오후"?12:0);
    if(h>24||h===24&&mm)return "";
    return String(h).padStart(2,"0")+":"+String(mm).padStart(2,"0");
  };
  const from=clock(m[1],+m[2],+(m[3]||m[4]||0));
  const to=clock(m[5],+m[6],+(m[7]||m[8]||0));
  return from&&to&&from<to&&from+"-"+to!=="00:00-24:00" ? from+"~"+to : "";
}
// Keep model and size identifiers separate from the item category. A hint
// must be adjacent to its product. Never infer a model from a store name.
function variantSubject(prefix, product) {
  const normalized = prefix.normalize("NFKC").toLowerCase().replace(/[*_#]/gu, "");
  const index = normalized.lastIndexOf(product);
  if (index < 0) return product;
  const left = normalized.slice(0,index).trim().replace(/[([]/gu, " ").replace(/[)\]]/gu, "").trim();
  const right = normalized.slice(index+product.length).replace(/[()[\]]/gu," ")
    .replace(/(?:가격|판매가|금액)?(?:은|는|이|가)?\s*[:：]?\s*$/u,"").trim();
  const sizes = {ss:"슈퍼싱글", s:"싱글", d:"더블", q:"퀸", k:"킹", lk:"라지킹", sk:"슈퍼킹"};
  const qualifier = /(?:^|[\s,·\/])((?:[a-z]\d{0,4}|\d{1,4})\s*(?:형|타입|모델)|(?:모델|타입)\s*[a-z0-9][a-z0-9-]{0,11}|[a-z]{1,5}-?\d{2,6}[a-z]?|(?:슈퍼싱글|싱글|더블|퀸|킹|라지킹|슈퍼킹|ss|s|d|q|k|lk|sk)(?:\s*사이즈)?|[1-9]\s*인(?:용)?|[a-z])$/u;
  const labels = [];
  for (const token of [left, right]) {
    const found = token.match(qualifier);
    if (!found || (token === right && found[1] !== token)) continue;
    let part = compact(found[1]).replace(/사이즈$/u, "").replace(/^(모델|타입)(.+)$/u,"$2$1").replace(/(\d인)용$/u,"$1");
    if (/매트리스|프레임|침대/u.test(product)) part=sizes[part] || part;
    labels.push(part.toUpperCase());
  }
  return [...new Set(labels),product].join(" ");
}
// Keep common named prices separate. An unfamiliar item warrants checking,
// not blocking because another product has a different price.
function priceSubject(prefix) {
  const label=compact(prefix);
  const matches=label.match(/아메리카노|(?:카페)?라떼|카푸치노|에스프레소|디카페인|케이크|커트|컷트|염색|드라이|펌|교재비|재료비|수업료|수강료|강의료|레슨비|등록비|입회비|회비|매트리스|프레임|침대|소파|스툴|리플릿|명함|설계|감리|꽃다발|화병|꽃병|꽃바구니|화분/gu);
  if(matches) {
    const product = matches.at(-1).replace(/^카페라떼$/u,"라떼").replace(/^컷트$/u,"커트").replace(/^꽃병$/u,"화병");
    return /^(매트리스|프레임|침대|소파|스툴)$/u.test(product) ? variantSubject(prefix, product) : product;
  }
  // Use short, explicit labels for products outside the vocabulary.
  const simple=prefix.trim().replace(/^[·ㆍ/+:\s-]+/u,"").replace(/(?:가격|판매가|금액)?(?:은|는)?\s*[:：]?$/u,"").trim();
  return /^[가-힣A-Za-z][가-힣A-Za-z0-9_-]{0,17}$/u.test(simple) &&
    !/^(?:현재|오늘|가격|금액|총|판매가|기본|정가|변경|회당|각|개당|균일가|기준)$/u.test(simple) ? simple.toLowerCase() : "";
}
const unique = arr => [...new Set(arr)];
function priceTable(source) {
  const byName=new Map();
  for (const q of source) {
    if (nonGoods.test(compact(q))) continue;
    for (const {subject,value} of pricedItems(q)) {
      if (!subject) continue;
      if (!byName.has(subject)) byName.set(subject,new Set());
      byName.get(subject).add(value);
    }
  }
  // Preserve the existing single bouquet price list used by store policies.
  // A mixed catalogue must keep its bouquet and accessory prices separate.
  if (byName.size===1 && byName.has("꽃다발")) return [];
  return [...byName].map(([subject,prices])=>({subject,prices:[...prices]}));
}

// Consume the longest registered match first. A suffix of that match (for
// example, a city branch inside a department store branch) is not a new name.
function branchMentions(text, names) {
  const found=[];
  for (let i=0;i<text.length;) {
    const hit=names.find(name=>text.startsWith(name,i));
    if (!hit) { i++; continue; }
    found.push(hit);
    i+=hit.length;
  }
  return found;
}
export function rulesFromText(text) {
  const claims = readClaims(text);
  const state = field => {
    const values=unique(claims.filter(c=>c.field===field).map(c=>c.value));
    return values.length===1 ? values[0] : "unknown";
  };
  const booking=unique(claims.filter(c=>c.field==="예약").map(c=>c.scope));
  const branches=unique(quotes(text).flatMap(q=>Array.from(compact(q).matchAll(/일산호수공원가로수길점|일산호수공원점|호수공원점|운정점|일산식사점|식사동점|식사점|삼송점/g),m=>storeName(m[0]))));
  const source=quotes(text);
  const ranges=unique(source.map(clockRange).filter(Boolean));
  const itemPrices=priceTable(source);
  const onlyToday=field=>claims.some(c=>c.field===field&&c.value==="off") &&
    claims.filter(c=>c.field===field&&c.value==="off").every(c=>todayOnly(c.quote));
  const payments=unique(claims.filter(c=>c.field==="결제").map(c=>c.scope));
  return {
    ...(ranges.length===1&&state("영업시간")!=="24h"?{hoursRange:ranges[0]}:{}),
    ...(itemPrices.length?{itemPrices,priceSubjects:itemPrices.map(item=>item.subject)}:{}),
    ...(onlyToday("예약")?{sameDayBooking:true}:{}),
    ...(onlyToday("배송")?{sameDayDelivery:true}:{}),
    ...(source.some(q=>/진열(?:된)?꽃다발.{0,8}사전주문.{0,8}픽업예약.{0,8}보관(?:이|은|도)?불가/u.test(compact(q))) ? { displayBouquets:true } : {}),
    ...(payments.length ? { permittedPayments:payments } : {}),
    payment:state("카드")==="only" ? "card":"unknown",
    reservation:state("예약"), reservationScope:booking.length===1?booking[0]:"",
    delivery:state("배송"), hours:state("영업시간")==="24h"?"24h":"unknown",
    prices:unique(quotes(text).filter(q=>!nonGoods.test(compact(q))).flatMap(money)),
    branch:branches.length===1 ? branches[0] : "", banned:[],
  };
}

export function auditText(text, rules = {}) {
  const input=String(text??"");
  /** @type {Record<string, any>} */
  const facts=rules && typeof rules==="object" ? rules : {};
  const issues=[], seen=new Set();
  function flag(severity,field,quote,reason,suggestion) {
    const key=field+"|"+quote+"|"+severity;
    if (!quote || seen.has(key)) return;
    seen.add(key);
    issues.push({severity,field,quote,reason,suggestion});
  }
  const observations=readClaims(input);
  const cardOnly=observations.some(x=>x.field==="카드" && x.value==="only");
  const allDay=observations.some(x=>x.field==="영업시간"&&x.value==="24h");
  const off=new Map(), unrestrictedOff=new Map();
  for(const c of observations) if (c.value==="off") {
    if (!off.has(c.field)) off.set(c.field,new Set());
    off.get(c.field).add(c.scope);
    if(!todayOnly(c.quote)){
      if(!unrestrictedOff.has(c.field))unrestrictedOff.set(c.field,new Set());
      unrestrictedOff.get(c.field).add(c.scope);
    }
  }
  for(const {field,quote,value,scope} of observations) {
    if (field==="결제" || field==="카드" && value==="off") {
      if (facts.payment==="card" || cardOnly) {
        flag("block","결제",quote,facts.payment==="card"?"카드 전용 기준과 결제 안내가 충돌합니다.":"본문의 카드 전용 안내와 충돌합니다.",
          facts.payment==="card"?"결제는 카드만 가능합니다.":"가능한 결제 수단을 확인해 하나로 통일하세요.");
      } else if (facts.payment==="unknown" && field==="결제" && !facts.permittedPayments?.includes?.(scope)) flag("check","결제",quote,"결제 수단이 확인되지 않았습니다.","사용 가능한 결제 수단을 확인하세요.");
    } else if (field==="영업시간") {
      if (value==="limited" && (facts.hours==="24h"||allDay))
        flag("block",field,quote,"24시간 운영 안내와 충돌합니다.","매장 운영시간과 상담 시간을 구분해 확인하세요.");
      else if (facts.hoursRange && value==="24h") flag("block",field,quote,"등록된 영업시간과 24시간 안내가 다릅니다.","영업시간 "+facts.hoursRange+"과 대조하세요.");
      else if (facts.hours==="unknown" && value==="24h") flag("check",field,quote,"24시간 운영 근거가 없습니다.","실제 영업시간을 확인하세요.");
    } else if (field==="예약" || field==="배송") {
      const booking=field==="예약", policy=booking?facts.reservation:facts.delivery;
      const target=booking?compact(facts.reservationScope):"";
      const different=target&&scope&&target!==scope&&!compact(quote).includes(target);
      const prohibited=(laterDay(quote)?unrestrictedOff:off).get(field);
      const conflict=value==="on" && prohibited && (prohibited.has("")||prohibited.has(scope)||!scope);
      if (conflict)
        flag("block",field,quote,"본문에서 "+field+" 가능 여부가 서로 다릅니다.","상품과 기간별 "+field+" 조건을 확인해 통일하세요.");
      if (different) continue;
      if (policy==="off" && value==="on") {
        const dayBound=booking?facts.sameDayBooking:facts.sameDayDelivery;
        const label=(target?target+" ":"")+(dayBound?"당일 ":"")+field;
        if (dayBound && !todayOnly(quote)){
          if (!laterDay(quote)) flag("check",field,quote,"당일 "+field+" 제한과 구분되지 않습니다.","가능한 날짜를 명시하세요.");
        } else if (target && !scope && !compact(quote).includes(target))
          flag("check",field,quote,target+" 예약 중단 대상과 구분되지 않습니다.","예약 가능한 상품을 명시하세요.");
        else flag("block",field,quote,label+" 중단 기준과 충돌합니다.",
          label+(booking?"은 받지 않습니다.":"은 지원하지 않습니다."));
      } else if (policy==="on" && value==="off" && !(target && !scope))
        flag("block",field,quote,field+" 가능 기준과 충돌합니다.",field+" 가능 여부와 대상 상품을 확인하세요.");
      else if (policy==="unknown" && value==="on" && !conflict)
        flag("check",field,quote,field+" 가능 여부가 확인되지 않았습니다.","근거를 확인하기 전에는 "+field+" 권유를 빼세요.");
    }
  }
  const allowed=Array.isArray(facts.prices) ? unique(facts.prices.map(Number).filter(n=>n>0&&Number.isFinite(n))) : [];
  const branch=storeName(facts.branch);
  const aliases=facts.branchAliases===true || (facts.branchAliases===undefined && Object.values(storeMap).includes(branch));
  const names=unique([compact(facts.branch),...(aliases?Object.keys(storeMap):[]),...(Array.isArray(facts.branches)?facts.branches.map(compact):[])]).filter(Boolean).sort((a,b)=>b.length-a.length);
  const banned=Array.isArray(facts.banned)?facts.banned.map(compact).filter(Boolean):[];
  for (const quote of quotes(input)) {
    const s=compact(quote);
    if (facts.hoursRange) {
      const actual=clockRange(quote);
      if(actual && actual!==facts.hoursRange)
        flag("block","영업시간",quote,"등록된 영업시간과 다릅니다.","영업시간 "+facts.hoursRange+"과 대조하세요.");
    }
    if (branch) {
      const mentions=branchMentions(s,names);
      const wrong=mentions.find(n=>storeName(n)!==branch);
      if (wrong && !/(?:다른지점|인근지점|자매점|전지점|각지점|지점별|타지점)/.test(s)) {
        const cross=mentions.some(n=>storeName(n)===branch);
        flag(cross?"check":"block","지점",quote,"선택한 "+facts.branch+" 외에 "+wrong+" 표기가 있습니다.","대상 지점과 주소를 확인하세요.");
      }
    }
    if (facts.displayBouquets && !/꽃바구니|단체|관리법|보관법|보관방법|꽃병|오래보관|집에서/.test(s)) {
      const service = /(?:사전주문|픽업예약|보관|꽃다발(?:은|는|을)?(?:사전|미리)?예약)(.{0,28})/u.exec(s);
      if (service) {
        const rest=service[1].replace(suffix,"");
        if (!no.test(rest) && !unsure.test(rest) && yes.test(rest))
          flag("block","예약",quote,"진열 꽃다발 사전 주문·픽업 예약·보관 불가 기준과 충돌합니다.","진열된 꽃다발은 매장에서 직접 골라 결제해 주세요.");
      }
    }
    const bad=banned.find(x=>s.includes(x));
    if (bad) flag("block","금지 표현",quote,"제외할 표현 ‘"+bad+"’이 있습니다.","해당 표현을 삭제하고 다시 검수하세요.");
    if (!Array.isArray(facts.prices) || !/(?:원|₩|만[·/ㆍ])/.test(quote) || nonGoods.test(s) || /정가|기존가격|변경전|예전가격|원대|원이상|원미만/.test(s)) continue;
    const rows=pricedItems(quote);
    const amounts=values=>unique(values).map(n=>n.toLocaleString("ko-KR")+"원").join("·");
    const table=facts.itemPrices||[];
    for (const subject of unique(rows.map(item=>item.subject))) {
      const known=table.find(item=>item.subject===subject);
      // A bouquet-only reference does not establish a vase price.
      if (!known && !table.length && /^(?:화병|꽃병|꽃바구니|화분)$/u.test(subject)) continue;
      if (facts.priceScope && !known && subject && subject!==compact(facts.priceScope) && items.includes(subject)) continue;
      const actual=rows.filter(item=>item.subject===subject).map(item=>item.value);
      if (!known && table.length && (subject || table.length>1)) {
        flag("check","가격",quote,"상품과 기준 가격을 연결하기 어렵습니다.","상품별 이름과 금액을 함께 확인하세요.");
        continue;
      }
      const expected=known?.prices||allowed;
      const unknown=actual.filter(value=>!expected.includes(value));
      if (!unknown.length) continue;
      const reason=expected.length
        ? (known?subject+" ":"")+"기준은 "+amounts(expected)+"인데 안내글에는 "+amounts(unknown)+"이라고 적혀 있습니다."
        : "안내글에 적힌 "+amounts(unknown)+"의 기준 가격을 확인할 수 없습니다.";
      flag(expected.length?"block":"check","가격",quote,reason,
        expected.length?"같은 상품이라면 안내글의 금액을 수정하세요.":"상품별 판매가를 먼저 확인하세요.");
    }
  }
  return issues.sort((a,b)=>Number(a.severity==="check")-Number(b.severity==="check"));
}
