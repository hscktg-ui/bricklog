import {liveQrSvg} from '../live/qr.mjs';
import {slugOK,INDEX} from '../live/core.mjs';

export async function checkPublished(link,fetcher,parse){
  if(!link.published||!slugOK(link.slug)||link.slug===INDEX)return null;
  const get=async (path,type)=>{
    const response=await fetcher(path,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(9500)});
    if(!response.ok||!response.headers.get('content-type')?.toLowerCase().startsWith(type))throw Error('Invalid response');
    return response.text();
  };
  const slug=link.slug;
  const [page,qr]=await Promise.allSettled([
    get('/live/'+slug+'?qa=1','text/html').then(html=>{
      const doc=parse(html);
      const stamp=doc.querySelector('main article time[datetime]:last-of-type');
      const times=Array.from(doc.querySelectorAll('main article time[datetime]'));
      const published=times.at(-1)||stamp;
      const address=doc.querySelector('link[rel="canonical"]')?.getAttribute('href');
      if(!doc.querySelector('main article h1')||address!=='https://briclog.ai/live/'+slug||!published)return '확인 필요';
      return Date.parse(published.getAttribute('datetime'))===Date.parse(link.updatedAt)?'최신 안내':'수정 시각 다름';
    }),
    get('/api/live/qr?slug='+slug,'image/svg+xml').then(svg=>svg.trim()===liveQrSvg(slug).trim()?'정상':'파일 확인 필요'),
  ]);
  return {page:page.status==='fulfilled'?page.value:'응답 확인 필요',qr:qr.status==='fulfilled'?qr.value:'응답 확인 필요'};
}
