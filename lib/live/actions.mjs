import {INDEX, KEYS, seoul, slugOK} from './core.mjs';
import {buildWeekly, channels, goals} from './weekly.mjs';
import {measurementFor} from './actionMeasurement.mjs';

const DAY=86400000;
const routes=['naver','blog','instagram','kakao','qr'];
export function actionRequest(input){
  if(!input||Object.keys(input).length!==4||typeof input.ai!=='boolean'||typeof input.qa!=='boolean'||
     typeof input.goal!=='string'||!Object.hasOwn(goals,input.goal)||!Array.isArray(input.slugs))return false;
  const {slugs}=input;
  return slugs.length>0&&slugs.length<=8&&new Set(slugs).size===slugs.length&&
    slugs.every(slug=>slugOK(slug)&&slug!==INDEX);
}

// Never use a store's text, visitor information or a model-supplied number to build evidence.
const topics={
  '가격':['가격 문의에 앞서 선택지 보여주기','자주 고르는 두 가지의 이름과 확인한 가격을 나란히 적으세요. 추가 비용이 있다면 바로 옆에 적어 주세요.','가격이 보이는 첫 화면 점검하기','링크를 휴대폰으로 열어 가격과 단위가 첫 화면에 함께 보이는지 확인하고, 잘린 부분을 줄이세요.'],
  '이용 방법':['처음 온 고객의 이용 순서 적기','처음 이용하는 사람이 해야 할 일과 결제 방법을 실제 순서대로 두 줄에 적으세요.','이용 전 필요한 조건 먼저 알리기','고객이 이용 전에 꼭 알아야 하는 결제 수단이나 준비 사항 한 가지만 첫 문장으로 옮기세요.'],
  '위치':['매장 입구 찾는 법 덧붙이기','지도 목적지에서 실제 입구까지 걸어 보고, 마지막에 보이는 간판이나 출입구를 한 줄로 적으세요.','지도 도착 지점 확인하기','휴대폰으로 지도를 열어 핀 위치와 실제 입구를 대조하세요. 다른 층이나 출입구라면 층수와 방향을 적으세요.'],
  '입고·일정':['입고·일정 확인 시점 표시하기','확인한 일정만 공지에 적고 안내가 끝나는 시각을 설정하세요. 미정이면 다음 확인 시각만 알려 주세요.','입고·일정 문의에 확인 방법 안내하기','일정이 확정되면 어디서 확인할 수 있는지 공지 첫 줄에 적으세요. 확인 전에는 재고나 시간을 약속하지 마세요.'],
  '기타 안내':['이용 안내 한 줄 점검하기','새 고객이 첫 화면에서 바로 확인해야 할 조건 하나를 골라 제목 아래에 배치하세요.','문의 후 답변 확인 방법 보이기','문의한 기기에서 답변을 확인할 수 있도록 안내 문구와 문의 버튼의 위치를 함께 확인하세요.']
};
const placement={
  naver:'네이버의 매장 소개나 소식에서 링크를 넣을 수 있는 곳 한 군데에 이 지점 주소를 붙이세요.',
  blog:'이 지점을 소개한 블로그 글 한 편의 첫 안내 문단 아래에 주소를 넣으세요.',
  instagram:'인스타그램 스토리 한 장에 이 지점 전용 링크 스티커를 추가하세요.',
  kakao:'운영 중인 카카오 채널의 매장 안내에 이 지점 링크를 한 번만 넣으세요.',
  qr:'매장 입구에서 휴대폰으로 읽기 쉬운 높이에 이 지점 QR을 한 장 붙이세요.'
};
const invite={
  inquiry:'궁금한 점은 아래 링크에서 문의 항목을 선택해 주세요.',
  directions:'오시기 전에 아래 링크에서 매장 위치와 이용 안내를 확인해 주세요.',
  guide:'처음 이용하신다면 아래 링크에서 안내를 먼저 확인해 주세요.'
};
function candidates(store,link,pending,goal,now){
  const t=store.totals, prior=store.previous.totals, options=[];
  const nextWeek=seoul(now+7*DAY);
  function add(code,priority,signal,headline,evidence,detail,measure,baseline,followUp,extra={}){
    options.push({code,priority,signal,headline,evidence,detail,measure,baseline,followUp,
      target:'edit',source:'',when:'오늘',review:nextWeek,...extra});
  }
  // Pending replies are actionable for 30 days, independently of the 7-day activity panel.
  if(pending.length){
    const late=pending.filter(q=>now-Date.parse(q.created_at)>=DAY).length;
    add('reply',late?0:1,late?'24시간 이상 대기':'답변 대기','먼저 들어온 문의부터 답변하기',
      '최근 30일 미답변 '+pending.length+'건 · 24시간 이상 '+late+'건',
      '문의 목록에서 가장 오래 기다린 건을 열고 확인된 내용만 등록하세요. 답변에 연락처를 넣지 마세요.',
      '30일 미답변',pending.length,'답변 후 다시 불러와 남은 문의를 확인하세요.',
      {target:'inbox',review:seoul(now),when:'지금'});
    return options;
  }
  if(!store.published){
    add('private',2,'비공개','공개 여부 먼저 결정하기','현재 이 지점 링크는 비공개입니다.',
      '공개하려는 지점이면 최신 안내와 연결 주소를 확인하세요. 계속 비공개라면 공유를 보류하세요.',
      '최근 7일 조회',t.view,'공개한 경우에만 첫 조회와 문의를 확인하세요.');
    return options;
  }
  if(link.fresh_until&&Date.parse(link.fresh_until)<=now){
    add('renew',2,'공지 종료','종료된 공지 교체하기','공지 기한이 끝나 고객 화면에서 숨겨졌습니다.',
      '유효한 정보가 있으면 공지와 종료 시각을 함께 수정하세요. 지난 일정은 재사용하지 마세요.',
      '문의 접수',t.inquiry,'저장 후 고객 화면에 최신 안내가 보이는지 확인하세요.');
    return options;
  }
  const active=KEYS.some(k=>t[k]>0);
  const known=store.sources.filter(s=>routes.includes(s.source)&&KEYS.some(k=>s[k]>0));
  const best=known[0];
  const topic=store.topics[0];
  if(topic){
    for(const item of store.topics.filter(q=>q.count===topic.count)){
      const [title,body,alt,step]=topics[item.topic];
      const repeated=item.count>1;
      const old=store.previous.topics.find(r=>r.topic===item.topic)?.count||0;
      const evidence='‘'+item.topic+'’ 문의 '+item.count+'건 · 직전 7일 '+old+'건';
      const measure=item.topic+' 문의';
      const review='같은 주제의 문의와 전체 조회를 함께 비교하세요. 건수가 적으면 한 주 더 관찰하세요.';
      for(const [suffix,headline,detail] of [['a',title,body],['b',alt,step]]){
        add('topic_'+store.topics.indexOf(item)+'_'+suffix,repeated?3:5,repeated?'반복 문의':'문의 1건 · 확인 제안',
          headline,evidence,detail,measure,item.count,review);
      }
    }
    if(topic.count>=2||goal==='guide')return options;
  }
  if(t.question_open>0&&t.inquiry===0){
    add('open',4,'접수 확인 필요','문의 버튼부터 접수 안내까지 점검하기',
      '문의 열기 '+t.question_open+'건 · 접수 0건',
      '휴대폰 미리보기에서 문의 항목과 답변 확인 방법이 한눈에 보이는지 살펴보세요. 문의 방법을 한 문장으로 적어 보세요.',
      '문의 접수',0,'접수가 계속 없다면 문의 열기 수도 함께 확인하고 다음에는 안내 위치만 바꿔 보세요.');
  }
  if((t.directions||goal==='directions'&&t.view)&&link.map_url){
    add('map',5,'길찾기 점검','지도와 매장 입구 연결하기',
      '지도 클릭 '+t.directions+'건 · 직전 7일 '+prior.directions+'건',
      '지도에 표시된 위치를 직접 열어 보고 입구로 오는 마지막 길을 한 줄로 안내하세요.',
      '지도 클릭',t.directions,'위치 문의도 함께 보세요. 지도 클릭 수만으로 실제 방문 여부는 알 수 없어요.');
  }
  if(t.website){
    add('web',6,'홈페이지 연결','홈페이지에서 다음 단계 확인하기',
      '홈페이지 클릭 '+t.website+'건 · 문의 접수 '+t.inquiry+'건',
      '연결된 홈페이지를 휴대폰에서 열어 이 지점 안내가 맞는지 확인하세요. 이용이나 문의로 이어지는 경로를 한 줄로 적으세요.',
      '홈페이지 클릭',t.website,'클릭과 문의 접수를 따로 비교하세요. 홈페이지 구매 실적은 별도 확인이 필요합니다.');
  }
  // No attribution claims. A first placement is a measurement proposal, not a winning channel.
  const past=store.previous.sources.find(s=>routes.includes(s.source)&&s.view);
  const preferred=best?.source||(!active&&past?.source);
  const sources=preferred?[preferred]:goal==='directions'?['naver','qr','blog']:['blog','naver','instagram','qr'];
  for(const source of sources){
    const name=channels[source], offline=source==='qr';
    const row=store.sources.find(s=>s.source===source);
    const previous=store.previous.sources.find(s=>s.source===source);
    const recent=row?.view||0;
    const signal=!active?(past?'유입 재확인':'첫 반응 대기'):!best?'경로 구분 필요':'유입 경로 확인';
    const evidence=!active?'최근 7일 지점 반응 0건 · 직전 7일 조회 '+prior.view+'건':
      !best?'지점 조회 '+t.view+'건 · 채널을 구분할 기록이 없습니다.':
      name+' 조회 '+recent+'건 · 직전 7일 '+(previous?.view||0)+'건 · 문의 접수 '+(row?.inquiry||0)+'건';
    const focus=goal==='inquiry'?'문의 방법':goal==='guide'?'이용 안내':'위치 안내';
    const step=best?'같은 경로에서 '+focus+'만 한 줄 보강하세요. ':past?'기존 주소가 열리는지 먼저 확인하세요. ':'첫 반응을 확인하는 실험입니다. ';
    const title=!preferred?(offline?'매장 QR로 첫 조회 확인하기':name+'에 지점 링크 한 번 공유하기'):
      best?name+'에서 '+focus+' 보강하기':name+' 링크 노출 다시 확인하기';
    const metric=!best?'view':goal==='inquiry'?'inquiry':goal==='directions'&&link.map_url?'directions':'view';
    add('share_'+source,7,signal,title,evidence,step+placement[source],
      name+' '+({view:'조회',directions:'지도 클릭',inquiry:'문의 접수'})[metric],row?.[metric]||0,
      '같은 경로의 수치를 비교하세요. 반응이 없으면 링크가 보이는 위치만 바꿔 보세요.',
      {target:'share',source,metricKey:metric,...(!offline?{script:link.title+' · '+invite[goal]}:{})});
  }
  if(goal==='directions'&&t.view&&!link.map_url){
    add('add_map',4,'길찾기 설정','지도 목적지 등록하기','조회 '+t.view+'건 · 길찾기 주소 미등록',
      '매장에 방문할 수 있다면 실제 위치를 확인해 길찾기 링크를 넣으세요.',
      '지도 클릭',t.directions,'주소를 공개한 뒤 지도 클릭과 위치 문의를 비교하세요.');
  }
  return options.sort((a,b)=>a.priority-b.priority);
}

export function makePlans({links,counts,questions,qa,goal,now}){
  if(!Object.hasOwn(goals,goal)||!Number.isFinite(now))throw Error('context');
  for(const r of counts)if(r.qa===qa&&KEYS.some(k=>!Number.isSafeInteger(Number(r[k]??0))||Number(r[k])<0))throw Error('count');
  const history=questions.filter(q=>q.qa===qa&&Date.parse(q.created_at)<=now&&Date.parse(q.created_at)>=now-30*DAY);
  const report=buildWeekly({links,counts,questions:history,qa,now});
  const local=new Map(links.map(l=>[l.slug,l]));
  const plans=report.stores.map((store,i)=>{
    const pending=history.filter(q=>q.slug===store.slug&&!q.answered_at);
    const options=candidates(store,local.get(store.slug),pending,goal,now).map(option=>{
      const measurement=measurementFor(option,store,now);
      const {metricKey:internalMetric,...publicOption}=option;
      return {...publicOption,measurement};
    });
    const summary=r=>({totals:r.totals,sources:r.sources,topics:r.topics});
    return {slot:'s'+i,slug:store.slug,title:store.title,options,facts:{
      recent:summary(store),previous:summary(store.previous),waiting30:pending.length,
      choices:options.map(({code,headline,evidence,measure})=>({code,headline,evidence,measure}))
    }};
  });
  return {plans,start:report.start,end:report.end,asOf:report.asOf,goal,qa};
}

export function modelInput({plans,qa,goal}){
  const properties=Object.fromEntries(plans.map(({slot,options})=>[slot,{type:'string',enum:options.map(o=>o.code)}]));
  const schema={type:'object',properties,required:Object.keys(properties),additionalProperties:false};
  const input={test:qa,goal:goals[goal],stores:Object.fromEntries(plans.map(p=>[p.slot,p.facts]))};
  return {schema,input};
}

export function decisions(batch,selection){
  const {plans,qa,goal,asOf,start,end}=batch;
  const valid=selection&&typeof selection==='object'&&!Array.isArray(selection)&&Object.keys(selection).length===plans.length&&
    plans.every(p=>Object.hasOwn(selection,p.slot)&&p.options.some(o=>o.code===selection[p.slot]));
  const items=plans.map(({slug,title,slot,options})=>{
    const choice=valid?options.find(o=>o.code===selection[slot]):options[0];
    const item={slug,title,...choice};
    if(qa)delete item.script;
    return item;
  }).sort((a,b)=>a.priority-b.priority||a.title.localeCompare(b.title,'ko'));
  return {ok:true,qa,goal,asOf,start,end,mode:valid?'ai':selection===undefined?'basic':'fallback',items};
}
