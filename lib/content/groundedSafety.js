// Local fallback copy has no witness. A store fact does not establish a visit.
const VISIT = /다녀왔(?!다면|을 때)|들렀(?!다(?:가|면)|을)|가보니|가봤|갔어요|방문했(?!다면|을)|방문해\s*보니|해\s*봤어요|누워\s*보니|들어가니|들어서니|들어가\s*보니|직접.{0,14}(?:보니|봤|들었|확인했|구입했|먹어|체험했|가서)|현장에서\s*들은|안내를\s*받았(?!다면|을)|상담\s*때.{0,30}(?:들었|봤|받았)|제가\s*느낀|더라고요/;
const OPINION = /(?:제가|저는|고객이|고객님이|고객들이|방문객이|손님이|방문객들이).{0,34}(?:좋았|만족|추천|느꼈|친절|말했|말씀|호평|평가|느낀)|친절했|추천했|만족했|완벽했|다녀온|느껴졌|솔직히|후기에서/;
const REVIEW = /후기|내돈내산|방문\s*리뷰|체험\s*리뷰|실제\s*경험/;
const INFERRED = /^(?:topic_extract|axis_context|region_hints|region_axis|brand_axis|entity_variant|inference|input_field|mock|synthetic|unknown|suggestion)$/i;
const INTERNAL = /[<>]|지역명은\s*자연스럽게|검색·조사용|지역\s*연관\s*검색|입력·표기\s*단서|운영\s*맥락|상담\s*맥락|지역\s*검색·방문|이번\s*글의\s*핵심\s*주제|체험·행사\s*조건|공식·매장\s*안내\s*기준|본문\s*노출\s*금지|원문\s*복사\s*금지|^\[object Object\]$/;
const text = x => typeof x === "string" ? x.trim() : "";
const unique = lines => [...new Set(lines.filter(Boolean))];
const split = x => (Array.isArray(x) ? x : [x]).flatMap(v => text(v).split(/\r?\n/).map(text)).filter(Boolean);

function otherBranch(brand, line) {
  if (!brand.endsWith("점")) return false;
  const branch = brand.split(/\s+/).at(-1);
  const candidates = line.match(/[가-힣A-Za-z0-9]+점(?=에서|에서도|은|는|과|이|을|에|의|도|[\s.·,)|]|$)/g) || [];
  return candidates.some(s => !/^(?:휴점|휴무점|지점|매장점|상점|가맹점|대리점|직영점|백화점|전문점|판매점|방문점|시점|장점|단점|중점|유의점|주의점|확인할점|차이점|공통점|개점|폐점|관점|지정점|음식점|편의점|가구점|서점|한계점|중간점|출발점|종점|시작점|입점|본점포)$/.test(s)
    && brand.replace(/\s/g,"") !== s && s !== branch);
}

function conflict(lines) {
  const states = new Map();
  function changed(key, value) {
    if (states.has(key) && states.get(key) !== value) return true;
    states.set(key, value);
    return false;
  }
  for (const clause of lines.flatMap(line => line.split(/[.!?\n,]/))) {
    const c = clause.replace(/\s/g, "");
    const closed = /휴무|휴점|휴관|영업하지않|운영하지않/.test(c);
    const open = /(?:정상)?(?:영업|운영)(?:합니다|중|$)|문을엽니다|오픈합니다/.test(c);
    for (const day of c.match(/[월화수목금토일]요일/g) || []) {
      if ((closed || open) && changed(day, closed ? "closed" : "open")) return true;
    }
    if (/카드(?:로)?만|카드(?:결제)?전용|카드결제만|현금(?:결제)?(?:은|이)?(?:불가|불가능|안|받지않)/.test(c)
      && changed("cash", false)) return true;
    if (/현금(?:결제)?(?:도|가|이)?가능|현금(?:도|을)?받습니다/.test(c) && changed("cash", true)) return true;
    const reservation = c.match(/예약(?:은|이|을)?(불가|받지않|안됩니다|가능|받습니다)/);
    const scope = c.match(/(?:꽃바구니|꽃다발|상담|단체|개인|당일|사전|온라인|전화|방문|주말|평일)(?=(?:은|는|만|의)?예약)/)?.[0] || "all";
    if (reservation && changed("booking:" + scope, /가능|받습니다/.test(reservation[1]))) return true;
  }
  return false;
}

export function groundedEvidence(input = {}) {
  const topic = text(input.topic) || text(input.mainKeyword);
  const brand = text(input.brandName);
  const direct = unique([input.placeOffer, input.placePeriod, input.placeKeyFacts, input.placeDetailHint].flatMap(split));
  const parsed = input.v2AxisParsed || input.v2Parsed || {};
  const r = input.research || input.v2Research || input.researchResult || input.v2AxisResearch || {};
  const rows = [input.researchFacts, parsed.facts, r.v2Axis?.researchFacts || r.researchFacts].filter(Array.isArray).flat();
  const lines = [], required = [...direct];
  let reason = "", rejected = false;
  for (const row of rows) {
    const source = text(row?.source);
    const fact = text(typeof row === "string" ? row : row?.fact || row?.text || row?.value);
    if (!fact || fact === topic || fact === brand || fact === brand + " 소개") continue;
    if (INFERRED.test(source) || INTERNAL.test(fact) || row?.verified === false ||
        VISIT.test(fact) || OPINION.test(fact)) {
      rejected = true;
      continue;
    }
    const supplied = /^(?:user_input|store_features|include_phrases|brand_description|owner_input)$/i.test(source);
    if (!supplied && !input.v2PreWriteVerified &&
        !row?.verified && !/^https?:\/\//i.test(text(row?.url || row?.sourceUrl || source))) {
      rejected = true;
      continue;
    }
    lines.push(...split(fact));
    if (supplied) required.push(...split(fact));
  }
  const all = unique([...direct, ...lines]);
  if (REVIEW.test(topic) || [topic, ...all].some(s => VISIT.test(s) || OPINION.test(s))) reason = "visit_evidence_required";
  else if ([topic, ...all].some(s => otherBranch(brand, s))) reason = "branch_mismatch";
  else if ((!all.length && rejected) || all.some(s => INTERNAL.test(s))) reason = "unsupported_evidence";
  else if (conflict(all)) reason = "conflicting_evidence";
  return { reason, lines: unique(lines), direct, required: unique(required) };
}

// A blocked pack contains no reusable text or stale success metadata.
export function withholdEvidence(reason, channel = "blog") {
  const empty = channel === "blog" ? {title:"", representativeTitle:"", sections:[]}
    : channel === "place" ? {title:"", shortNotice:"", detailBody:"", body:""}
    : {hook:"", body:"", lineBreakBody:"", ending:"", hashtags:[]};
  return { ...empty, _meta: {
    channel, evidenceBlocked:true, outputWithheld:true, researchFirstWithheld:true,
    researchFirstBlocked:true, withholdReason:reason, generationMode:"research_first_withheld",
    draftFallback:true, publishReady:false, passOutput:false, displayReady:false,
    firstDeliveryReady:false, humanEditorPass:false,
    userMessage:reason === "visit_evidence_required" ?
      "제공된 자료만으로 방문 후기를 작성할 수 없습니다. 확인된 사실을 바탕으로 안내문을 요청해 주세요." :
      "지점과 이용 조건을 확인해 주세요. 서로 다른 정보나 빠진 조건이 있어 원고를 보류했습니다.",
  }};
}

export function evidenceProblem(full, input, evidence = groundedEvidence(input)) {
  if (evidence.reason) return evidence.reason;
  // Monetary cost or elapsed time does not describe walking into a venue.
  // Preserve the visit detector for any other sentence or clause.
  const narrative = String(full || "").replace(/(?:시간|돈|비용|금액|비용과 시간|시간과 비용)(?:도|이|가|은|는)?\s*(?:더\s*|많이\s*)?들어가니까(?:요)?/gu, " ");
  if (VISIT.test(narrative) || OPINION.test(full)) return "visit_evidence_required";
  const normalized = s => s.replace(/\.(?!\d)|[·\s]/g, "");
  const body = normalized(full);
  if (evidence.required.some(s => !body.includes(normalized(s)))) return "required_fact_missing";
  return "";
}
