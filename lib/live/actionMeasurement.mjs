import {seoul, sourceOf, TOPICS} from './core.mjs';

const DAY=86400000;
const fixedMetrics=Object.freeze({
  reply:'pending30', private:'view', renew:'inquiry', open:'inquiry',
  map:'directions',web:'website',add_map:'directions',
});
const keys=new Set(['view','question_open','directions','website','inquiry','topic','pending30']);

// The recommendation's evidence already comes from owner/slug/qa-scoped records.
// These metadata do not add new queries, model input, writes, or estimates.
export function measurementFor(option,store,now){
  const {code,baseline,measure,source,review}=option;
  if(!Number.isSafeInteger(baseline)||baseline<0||!Number.isFinite(now))
    throw Error('measurement');
  let key=fixedMetrics[code],topic=null,channel=null;
  if(code.startsWith('topic_')){
    const i=Number(code.split('_')[1]);
    topic=store.topics[i]?.topic;
    if(!TOPICS.includes(topic))throw Error('topic measurement');
    key='topic';
  }else if(code.startsWith('share_')){
    key=option.metricKey;
    if(!source||sourceOf(source)!==source)throw Error('channel measurement');
    channel=source;
  }
  if(!keys.has(key))throw Error('metric measurement');
  const recorded=key==='pending30'||key==='topic'||
    (channel?store.sources.some(r=>r.source===channel):store.sources.length>0);
  const asOf=new Date(now).toISOString();
  const waiting=key==='pending30';
  return {
    metricKey:key,label:measure,channel,topic,
    baselineValue:baseline,baselineState:recorded?'recorded':'no_record',
    periodKind:waiting?'rolling_30d_pending':'kst_7d',
    start:waiting?new Date(now-30*DAY).toISOString():store.start,
    end:waiting?asOf:store.end,asOf,
    reviewOn:review,
    // For a 7-day metric compare the next 7 calendar days through the same KST
    // clock time. Pending replies are an outstanding stock, not a weekly flow.
    nextStart:waiting?null:seoul(now+DAY),
    nextEnd:waiting?null:seoul(now+7*DAY),
    compareAsOf:waiting?null:new Date(now+7*DAY).toISOString(),
  };
}
