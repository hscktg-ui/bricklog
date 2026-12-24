// Isolate the store article. The desktop and mobile menus, photo counter,
// nearby-store cards and footer all repeat other shops' names and addresses.
export function extractStoreArticle(plain,branch) {
  const lines=plain.replace(/\r/g,'').split('\n').map(x=>x.trim()).filter(Boolean);
  const info=lines.indexOf('매장 정보');
  if(info<0)return '';
  const start=lines.slice(0,info).findLastIndex(line=>line===branch||
    (line.includes('GRAB & GO FLOWER')&&line.endsWith(branch)));
  const finish=lines.findIndex((line,i)=>i>info&&/^가까운 매장(?:\s*매장별 안내)?$/.test(line));
  if(start<0||finish<0)return '';
  const article=lines.slice(start,finish).filter(l=>!/^Esc로 닫기/.test(l))
    .map(l=>l.replace(/\d{2}\s*\/\s*\d{2}$/,'').replace(/([^ ])지번 경기도/g,'$1\n지번 경기도'))
    .filter(Boolean).join('\n');
  return article.includes('결제')&&article.includes('이용 방법')?article:'';
}
