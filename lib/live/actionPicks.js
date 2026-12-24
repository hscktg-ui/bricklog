import {hash} from '@/lib/live/http';
import {seoul} from '@/lib/live/core.mjs';
import {decisions} from '@/lib/live/actions.mjs';

const table='briclog_live_action_picks';
// Slots and page order can change between the dashboard and a single-branch report.
// Keep only the choice and a fingerprint. Reconstruct copy from current verified data.
const fingerprint=p=>hash(JSON.stringify([1,p.facts,p.options.map(o=>[o.code,o.target,o.source,o.priority])]));

export async function currentPicks(db,uid,batch){
  const basic=decisions(batch);
  if(batch.qa)return basic;
  try{
    const {data,error}=await db.from(table).select('slug,signature,code,picked_at')
      .eq('owner_id',uid).eq('goal',batch.goal).eq('day',batch.end)
      .in('slug',batch.plans.map(p=>p.slug));
    if(error||!data?.length)return basic;
    let matched=0;
    const items=batch.plans.map(p=>{
      const row=data.find(x=>x.slug===p.slug);
      const choice=row&&row.signature===fingerprint(p)&&p.options.find(o=>o.code===row.code);
      const time=Date.parse(row?.picked_at);
      const valid=choice&&Number.isFinite(time)&&seoul(time)===batch.end;
      if(valid)matched++;
      return valid?{slug:p.slug,title:p.title,...choice,pickedAt:row.picked_at}:basic.items.find(i=>i.slug===p.slug);
    });
    if(!matched)return basic;
    items.sort((a,b)=>a.priority-b.priority||a.title.localeCompare(b.title,'ko'));
    return {...basic,items,mode:matched===items.length?'saved':'mixed'};
  }catch{return basic}
}

export async function recordPicks(db,uid,batch,selection){
  const result=decisions(batch,selection);
  if(batch.qa||result.mode!=='ai')return result;
  try{
    const rows=batch.plans.map(p=>({
      owner_id:uid,slug:p.slug,goal:batch.goal,day:batch.end,
      signature:fingerprint(p),code:selection[p.slot],picked_at:batch.asOf
    }));
    const {error}=await db.from(table).upsert(rows,{onConflict:'owner_id,slug,goal'});
    return {...result,retained:!error};
  }catch{return {...result,retained:false}}
}
