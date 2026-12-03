// No SDK and no transport side effects. Accept only named user actions.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const platforms = ['ios', 'android', 'desktop', 'other'];
export const TOPICS = Object.freeze({
  buy_guide: '구매 방법', flower_care: '생화 관리·보관', event_notice: '행사 안내',
  visit_guide: '방문·체험 안내', other: '그 외 소재',
});

// Check both the live object and any stored structured snapshot. Guidance
// stays local: no hint impression, topic assignment or user action is inferred.
export function canMeasureCopy(content) {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return false;
  return [content, content._meta].every(x => !x ||
    !(x.preview || x.isPreview || x.deliveryPreview || x.localGuidePreview || x.sample || x.demoMode ||
      x.outputWithheld || x.placeholderWithheld || x.draftFallback || x.publishReady===false ||
      x.generationMode==='local_guide_preview'));
}
export function nextTopicHint(topic, sector) {
  if (topic==='other') return '그 외 소재는 재사용 여부를 자동 판정하지 않습니다.';
  const next = sector==='flower'
    ? (topic==='flower_care' ? 'buy_guide' : 'flower_care')
    : (topic==='visit_guide' ? 'buy_guide' : 'visit_guide');
  return '첫 복사 후 7일 안에 같은 브랜드로 새 글을 써보세요. 다음 소재로 ‘'+TOPICS[next]+'’를 추천합니다. 새 글을 복사하기 전에 소재를 선택하세요.';
}
export function isId(s) { return typeof s === 'string' && s.length === 36 && uuid.test(s); }
// A roster lookup label, never a credential or an event property. The operator
// matches it against one verified owner/brand pair in the private database.
export async function storeReference(uid, brand) {
  if (!isId(uid) || !isId(brand)) return null;
  const bytes=new TextEncoder().encode('briclog:pilot_2612:'+uid+':'+brand);
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  const hex=Array.from(digest.slice(0,6),b=>b.toString(16).padStart(2,'0')).join('');
  return hex.toUpperCase().match(/.{4}/g).join('-');
}
export function isAllowed(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return false;
  const shape = {
    allow: ['op','platform','agreement','self'],
    copy: ['op','platform','grant','item','brand','attempt','rev','channel','topic','result','self'],
    stop: ['op','grant','self'],
    qa: ['op','result']
  };
  if (typeof a.op !== 'string' || !Object.hasOwn(shape,a.op)
    || Object.keys(a).length !== shape[a.op].length || !shape[a.op].every(k=>Object.hasOwn(a,k))) return false;
  const result = ['ok','clipboard_denied','clipboard_unsupported','unexpected'];
  if (a.op==='qa') return result.includes(a.result);
  if (!isId(a.self)) return false;
  if (a.op==='stop') return isId(a.grant);
  if (!platforms.includes(a.platform)) return false;
  if (a.op==='allow') return a.agreement==='pilot_us_202612_r1';
  return [a.grant,a.brand,a.item,a.attempt].every(isId) &&
    ['blog','place','instagram'].includes(a.channel) &&
    typeof a.topic==='string' && Object.hasOwn(TOPICS,a.topic) &&
    result.includes(a.result) && typeof a.rev==='string' &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(a.rev) &&
    Number.isFinite(Date.parse(a.rev));
}

function v7(now) {
  const t=now.toString(16).padStart(12,'0');
  const seed=crypto.randomUUID();
  return t.slice(0,8)+'-'+t.slice(8)+'-7'+seed.slice(15);
}

export function buildBatch(a,row,now=Date.now()) {
  if (!isAllowed(a) || a.op==='stop' || !row || !isId(row.actor) || !isId(row.visit)) return [];
  const qa=a.op==='qa';
  if (qa ? row.sector!=='unknown' : !['flower','furniture','other'].includes(row.sector)) return [];
  if (!qa && (row.actor===a.self || row.visit===a.self)) return [];
  const common={app:'briclog',schema_version:'1',env:'prod',audience:qa?'qa':'pilot_2612',
    visit_key:row.visit,first_entry:qa?'other':'editor',source:qa?'unknown':'invited',
    platform:qa?'other':a.platform, sector:row.sector,release:'r003',$geoip_disable:true};
  const packet=(event,props)=>({event,uuid:v7(now),distinct_id:row.actor,timestamp:new Date(now).toISOString(),
      options:{process_person_profile:false,disable_skew_correction:true},properties:{...common,...props}});
  if (a.op==='allow') return isId(row.grant) ? [packet('bl_entered',{entry:'editor'})] : [];
  if (!isId(row.attempt)) return [];
  const k={attempt_key:row.attempt};
  if (qa) return [packet('bl_entered',{entry:'other'}),
      a.result==='ok' ? packet('bl_example_copied',{...k,guide:'other'})
        : packet('bl_step_failed',{...k,stage:'guide_copy',error_code:a.result})];
  if (![row.brand,row.draft].every(isId) || row.brand===a.brand || row.draft===a.item
      || row.topic!==a.topic) return [];
  const ids={...k,draft_key:row.draft};
  const work={...ids,channel:a.channel};
  return [packet('bl_copy_requested',work),
      a.result==='ok' ? packet('bl_store_copied',{...work,brand_key:row.brand,topic_code:row.topic,copy_method:'clipboard'})
        : packet('bl_step_failed',{...ids,stage:'store_copy',error_code:a.result})];
}

// Strictly sync comparison, local browser only. Never serialize content into a signal.
export function copiedChannel(text, allowed, fields) {
  if (typeof text!=='string' || !text.trim()) return null;
  const candidates=allowed.filter(ch=>{
    const f=fields[ch];
    return f && isId(f.id) && f.ready===true &&
      f.candidates.some(value=>typeof value==='string' && value.trim()===text.trim());
  });
  return candidates.length===1 ? candidates[0] : null;
}
