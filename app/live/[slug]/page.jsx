import {cache} from 'react';
import {notFound} from 'next/navigation';
import {createServiceSupabase} from '@/lib/supabase/server';
import {ORDER,INDEX,LINKS,publicFields,publicProjection,slugOK,sourceOf} from '@/lib/live/core.mjs';
import LiveClient from '@/components/live/LiveClient';

export const dynamic='force-dynamic';
export const revalidate=0;
const read=cache(async slug=>{
  if(!slugOK(slug)||slug===INDEX)return null;
  const db=createServiceSupabase();
  if(!db)return {unavailable:true};
  const hub=slug==='grabgo';
  const q=db.from(LINKS).select(publicFields).eq('published',true);
  const {data,error}=await (hub?q.eq('brand','grabgo').in('slug',ORDER):q.eq('slug',slug));
  if(error)return {unavailable:true};
  if(!data?.length)return null;
  const items=data.map(x=>publicProjection(x));
  if(hub)return {links:items.sort((a,b)=>ORDER.indexOf(a.slug)-ORDER.indexOf(b.slug)),link:null};
  return {link:items[0],links:[]};
});
export async function generateMetadata({params,searchParams}){
  const {slug}=await params;
  const data=await read(slug);
  if(!data||data.unavailable)return {title:'안내 확인',robots:{index:false,follow:false}};
  const link=data.link;
  const title=link?.title||'그랩앤고플라워 · 매장별 안내';
  const description=(link?.summary||'운정·식사·삼송·일산호수공원 매장 위치와 이용 방법을 확인하세요.').slice(0,145);
  const url='https://briclog.ai/live/'+slug;
  const photo=(link||data.links[0]).image;
  const images=photo?.startsWith('https://grabandgoflower.com/')?[photo]:[];
  return {title:{absolute:title+' | 브릭로그'},description,alternates:{canonical:url},
    robots:{index:(await searchParams).qa!=='1'&&(!link||link.brand==='grabgo'),follow:false},
    openGraph:{type:'website',url,title,description,images},twitter:{card:'summary',title,description,images}};
}
export default async function Page({params,searchParams}){
  const {slug}=await params, q=await searchParams;
  const data=await read(slug);
  if(!data)notFound();
  if(data.unavailable)return <main id="landing-main" style={{padding:'3rem 8%',lineHeight:2}}><h1>지금은 안내를 불러올 수 없습니다.</h1><a href={'/live/'+slug+(q.qa==='1'?'?qa=1':'')}>잠시 후 다시 열기</a></main>;
  const source=sourceOf(q.src||q.utm_source),qa=q.qa==='1';
  const paramsOut=new URLSearchParams();
  if(source!=='direct')paramsOut.set('src',source);
  if(qa)paramsOut.set('qa','1');
  const links=data.links.map(l=>({...l,href:'/live/'+l.slug+(paramsOut.size?'?'+paramsOut.toString():'')}));
  return <LiveClient key={slug+String(qa)} slug={slug} link={data.link} links={links} qa={qa} source={source}/>;
}
