import {LINKS, EVENTS,seoul} from './core.mjs';

export async function pages(query) {
  const all=[];
  for(let from=0;;from+=500){
    const {data,error}=await query().range(from,from+499);
    if(error||!data)throw Error('stats read');
    all.push(...data);
    if(data.length<500)return all;
  }
}
export async function readCounts(db,slugs,now,days=30) {
  return pages(()=>db.from('briclog_live_counts').select('*').in('slug',slugs).gte('day',seoul(now-(days-1)*86400000)).order('slug').order('day').order('source').order('qa'));
}
export async function forAnalysis(db,uid,scope,qa){
  let query=db.from(LINKS).select('slug,title,published').eq('owner_id',uid);
  if(scope)query=query.eq('slug',scope);
  const {data:links,error}=await query.order('slug');
  if(error)throw Error('read links');
  if(!links?.length)return null;
  const slugs=links.map(l=>l.slug);
  const now=Date.now();
  const [counts,questions]=await Promise.all([
    readCounts(db,slugs,now,14),
    pages(()=>db.from(EVENTS).select('slug,topic,created_at,answered_at,qa').in('slug',slugs).eq('kind','inquiry').eq('qa',qa)
      .gte('created_at',seoul(now-13*86400000)+'T00:00:00+09:00').order('created_at').order('id'))
  ]);
  return {links,counts,questions,now,qa,scope};
}
