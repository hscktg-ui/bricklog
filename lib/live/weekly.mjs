import {INDEX, KEYS, TOPICS, seoul, sourceOf} from './core.mjs';

export const channels = {direct:'경로 미지정',naver:'네이버',instagram:'인스타그램',kakao:'카카오',qr:'QR',blog:'블로그',other:'기타'};
const empty=()=>Object.fromEntries(KEYS.map(key=>[key,0]));
function add(sum,row) {
  for(const key of KEYS){
    const value=Number(row[key]??0);
    if(Number.isSafeInteger(value)&&value>=0)sum[key]+=value;
  }
}
const byDay=dates=>dates.map(day=>({day,...empty()}));
function period(days){
  return {start:days[0],end:days.at(-1),totals:empty(),daily:byDay(days),sources:[],topics:[],unanswered:0,hub:0};
}
function append(target,row,offset){
  const source=sourceOf(row.source);
  let channel=target.sources.find(s=>s.source===source);
  if(!channel){channel={source,...empty()};target.sources.push(channel)}
  add(target.totals,row);
  add(target.daily[offset],row);
  add(channel,row);
}
function topic(target,question){
  let entry=target.topics.find(x=>x.topic===question.topic);
  if(!entry){entry={topic:question.topic,count:0,unanswered:0};target.topics.push(entry)}
  entry.count++;
  if(!question.answered_at){entry.unanswered++;target.unanswered++}
}
function sorted(period){
  period.sources.sort((a,b)=>b.inquiry-a.inquiry||b.directions-a.directions||b.view-a.view||a.source.localeCompare(b.source));
  period.topics.sort((a,b)=>b.count-a.count||b.unanswered-a.unanswered);
  return period;
}

// Compute both windows off a single server timestamp so midnight cannot split a report.
// A scope references one owned link. The collection is never treated as a store.
export function buildWeekly({links,counts,questions,now,qa=false,scope=''}){
  const dates=Array.from({length:14},(_,i)=>seoul(now-(13-i)*86400000));
  const prior=dates.slice(0,7),recent=dates.slice(7);
  const current=period(recent),previous=period(prior);
  const owned=new Map();
  let hasHub=false;
  for(const {slug,title,published} of links){
    if(slug===INDEX){hasHub=!scope;continue}
    if(!scope||scope===slug)owned.set(slug,{slug,title,published,...period(recent),previous:period(prior)});
  }
  for(const row of counts){
    if(row.qa!==qa)continue;
    const i=dates.indexOf(row.day);
    if(i===-1)continue;
    const target=i<7?previous:current;
    if(row.slug===INDEX&&hasHub){
      const n=Number(row.view);
      if(Number.isSafeInteger(n)&&n>0)target.hub+=n;
      continue;
    }
    const store=owned.get(row.slug);
    if(!store)continue;
    append(target,row,i%7);
    append(i<7?store.previous:store,row,i%7);
  }
  for(const q of questions){
    if(q.qa!==qa||!owned.has(q.slug)||!TOPICS.includes(q.topic))continue;
    const stamp=Date.parse(q.created_at);
    if(!Number.isFinite(stamp))continue;
    const i=dates.indexOf(seoul(stamp));
    if(i<0)continue;
    const store=owned.get(q.slug);
    topic(i<7?previous:current,q);
    topic(i<7?store.previous:store,q);
  }
  const stores=Array.from(owned.values(),row=>{sorted(row.previous);return sorted(row)});
  return {...sorted(current),previous:sorted(previous),stores,qa,scope,hasHub,
    active:KEYS.some(k=>current.totals[k]>0),asOf:new Date(now).toISOString()};
}

export const goals={inquiry:'문의 늘리기',directions:'찾아오는 길 안내',guide:'반복 문의 줄이기'};
const next={
  answer:['기다리는 문의에 답하기','미답변 건수를 확인하고, 문의한 사람이 같은 링크에서 볼 수 있도록 확인된 내용을 등록하세요.','미답변 건수','inbox'],
  topic:['자주 묻는 내용을 첫 화면에 적기','해당 항목의 조건을 첫 문장에 적고, 다음 주에도 같은 문의가 반복되는지 확인하세요.','같은 주제의 문의 건수','edit'],
  map:['찾아오는 길 점검하기','휴대폰에서 지도 목적지를 확인하고 입구나 가까운 표지 하나를 이용 안내에 적어 보세요.','지도 클릭과 위치 문의 건수','edit'],
  contact:['문의 방법을 한 줄로 알리기','링크를 공유할 때 “페이지 아래에서 문의할 항목을 고르면 같은 링크로 답변을 확인할 수 있어요”라고 알려 주세요.','문의 열기와 접수 건수','share'],
  source:['유입 경로를 구분해 공유하기','같은 링크라도 게시할 채널을 먼저 선택해 복사하세요. QR은 인쇄물에 따로 사용하세요.','경로별 조회와 문의 건수','share'],
  compare:['한 채널에서 안내 순서 바꾸기','기존 채널에서 한 가지 안내의 위치만 바꿔 보세요. 다음 주 같은 경로의 행동 건수를 비교하세요.','같은 경로의 조회·지도 클릭·문의 건수','share']
};

// Only eligible actions can be selected. Titles, notices, replies, slugs, sales and
// event-level records never enter the prompt. Numbers and Korean copy come from this module.
export function optionsFor(report){
  if(!report.active)return [];
  const result=[];
  const addOption=(code,evidence,slug='')=>{
    const [title,detail,measure,target]=next[code];
    result.push({code,evidence,slug,title,detail,measure,target});
  };
  if(report.unanswered){
    const store=report.stores.filter(s=>s.unanswered).sort((a,b)=>b.unanswered-a.unanswered)[0];
    if(store)addOption('answer','최근 7일 접수한 문의 중 이 지점에 남은 미답변 '+store.unanswered+'건',store.slug);
  }
  const repeated=report.stores.flatMap(s=>s.published?s.topics.map(t=>({...t,slug:s.slug})):[]).sort((a,b)=>b.count-a.count)[0];
  if(repeated?.count>=2)addOption('topic','한 지점에서 ‘'+repeated.topic+'’ 문의 '+repeated.count+'건',repeated.slug);
  const t=report.totals;
  const place=report.topics.find(x=>x.topic==='위치')?.count||0;
  if(t.directions||place)addOption('map','지도 클릭 '+t.directions+'건 · 위치 문의 '+place+'건');
  if(t.view||t.question_open)addOption('contact','조회 '+t.view+'건 · 문의 열기 '+t.question_open+'건 · 접수 '+t.inquiry+'건');
  const direct=report.sources.find(x=>x.source==='direct');
  if(direct||report.sources.length<2)addOption('source','기록된 경로 '+report.sources.length+'개 · 경로 미지정 조회 '+(direct?.view||0)+'건');
  if(report.sources.some(x=>x.source!=='direct'&&x.source!=='other'&&x.view>0)){
    const s=report.sources.find(x=>x.source!=='direct'&&x.source!=='other'&&x.view>0);
    addOption('compare',channels[s.source]+' 경로에서 조회 '+s.view+'건 · 지도 클릭 '+s.directions+'건 · 문의 '+s.inquiry+'건');
  }
  return result;
}
export function modelFacts(report,goal){
  if(!Object.hasOwn(goals,goal))throw Error('goal');
  const summarize=r=>({totals:r.totals,sources:r.sources,topics:r.topics,unanswered:r.unanswered});
  return {
    goal:goals[goal],test:report.qa,rollingSevenDays:summarize(report),priorSevenDays:summarize(report.previous),
    options:optionsFor(report).map(({code,title,evidence,measure})=>({code,title,evidence,measure})),
  };
}
export function resolveChoice(report,choice){
  const options=optionsFor(report);
  if(!choice||typeof choice.code!=='string'||Object.keys(choice).length!==1)return null;
  if(report.unanswered&&choice.code!=='answer')return null;
  return options.find(item=>item.code===choice.code)??null;
}
