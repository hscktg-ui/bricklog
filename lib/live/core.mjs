export const INDEX='grabgo-index';
export const ORDER=['grabgo-unjeong','grabgo-siksa','grabgo-samsong','grabgo-ilsan'];
export const LINKS='briclog_live_links', EVENTS='briclog_live_events';
export const KEYS=['view','directions','website','question_open','inquiry'];
export const TOPICS=['가격','이용 방법','위치','입고·일정','기타 안내'];
export const slugOK=s=>typeof s==='string'&&s.length>=3&&s.length<=48&&/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s);
export const sourceOf=s=>['naver','instagram','kakao','qr','blog','direct'].includes(s)?s:s?'other':'direct';
export const seoul=(ms=Date.now())=>new Date(ms+32400000).toISOString().slice(0,10);
export const publicFields='slug,title,address,summary,notice,image,website,map_url,updated_at,fresh_until,brand';
export function publicProjection(row, now=Date.now()){
  const out=Object.fromEntries(publicFields.split(',').map(key=>[key,row[key]]));
  if(out.fresh_until&&!(Date.parse(out.fresh_until)>now)){
    out.notice='';
    if(out.image?.startsWith('data:')) out.image='';
  }
  return out;
}
export function safeURL(v) {
  if(!v)return true;
  try{
    const u=new URL(v);
    return /^https:\/\//i.test(v)&&!/[\u0000-\u0020\\]/.test(v)&&u.protocol==='https:'&&!u.username&&!u.password&&u.hostname.includes('.')&&!u.hostname.endsWith('.local')&&!/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname);
  }catch{return false}
}
export function readForm(b, previous) {
  if(typeof b.published!=='boolean'||!Number.isSafeInteger(b.version)||b.version!==(previous?.version||0))throw Error('변경된 내용이 있습니다. 새로 불러와 주세요.');
  if(!slugOK(b.slug)|| (previous?previous.slug!==b.slug:b.slug.startsWith('grabgo')))throw Error('공유 주소를 확인하세요. 한 번 등록한 주소는 바꿀 수 없습니다.');
  const out={published:b.published,version:b.version+1};
  for(const [k,n] of Object.entries({title:100,address:180,summary:800,notice:400,website:500,map_url:500,image:340000})){
    if(typeof b[k]!=='string'||b[k].length>n||b[k].includes('\u0000'))throw Error('입력값과 길이를 확인하세요.');
    out[k]=b[k].trim();
  }
  if(!out.title||!out.summary)throw Error('제목과 소개를 모두 입력하세요.');
  if(!safeURL(out.website)||!safeURL(out.map_url))throw Error('https로 시작하는 공개 링크를 입력하세요.');
  if(out.image&&out.image!==previous?.image){
    const m=out.image.match(/^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/);
    if(!m||m[2].length%4)throw Error('사진을 다시 선택하세요.');
    const buf=Buffer.from(m[2],'base64');
    if(buf.length<40||(m[1]==='jpeg' ? !(buf[0]===255&&buf[1]===216&&buf[2]===255) : !(buf.toString('ascii',0,4)==='RIFF'&&buf.toString('ascii',8,12)==='WEBP')))throw Error('사진을 다시 선택하세요.');
  }
  if(b.fresh_until!==null&&(typeof b.fresh_until!=='string'||b.fresh_until.length>40||!Number.isFinite(Date.parse(b.fresh_until))))throw Error('공지 종료 시각을 확인하세요.');
  out.fresh_until=b.fresh_until===null?null:new Date(b.fresh_until).toISOString();
  out.updated_at=new Date().toISOString();
  return out;
}

const blank=()=>Object.fromEntries(KEYS.map(k=>[k,0]));
const add=(target,row)=>KEYS.forEach(k=>{target[k]+=Number(row[k]||0)});
export function aggregate(rows,now=Date.now()){
  const days=Array.from({length:30},(_,i)=>seoul(now-i*86400000));
  const bySource=new Map(),qa_counts=blank();
  const stats={today:blank(),week:blank(),month:blank(),daily:days.slice(0,7).map(day=>({day,...blank()})),sources:[]};
  for(const r of rows){
    const index=days.indexOf(r.day);
    if(index===-1)continue;
    if(r.qa){add(qa_counts,r);continue}
    if(index===0)add(stats.today,r);
    if(index<7){add(stats.week,r);add(stats.daily[index],r)}
    add(stats.month,r);
    if(!bySource.has(r.source))bySource.set(r.source,{source:r.source,...blank()});
    add(bySource.get(r.source),r);
  }
  stats.sources=[...bySource.values()].sort((a,b)=>b.view-a.view);
  return {stats,qa_counts};
}
