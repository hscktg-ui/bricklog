// Aggregate rows only. This module never reads, writes or transmits a file.
const HEADER = "날짜,지점코드,결제건수,매출액";
const code = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const iso = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_CSV_BYTES = 1024 * 1024;

function catalog(report) {
  const stores = new Map();
  for (const {slug, title, daily} of report.stores) {
    if (!code.test(slug) || slug.length < 3 || slug.length > 48 || stores.has(slug))
      throw Error("지점 정보를 다시 불러와 주세요.");
    const days = new Map();
    for (const item of daily) {
      if (!iso.test(item.day) || item.day < report.start || item.day > report.end || days.has(item.day))
        throw Error("분석 기간을 다시 확인해 주세요.");
      days.set(item.day, item);
    }
    stores.set(slug, {slug, title, days, sales:new Map()});
  }
  return stores;
}

export function salesTemplate(report) {
  const lines = [HEADER];
  for (const {slug, days} of catalog(report).values()) {
    for (const day of [...days.keys()].sort()) lines.push([day, slug, "", ""].join(","));
  }
  return "\uFEFF"+lines.join("\r\n")+"\r\n";
}

// Only four simple cells are accepted. No comments, embedded records or extra fields.
const cells = /^("[^"]*"|[^",]*),("[^"]*"|[^",]*),("[^"]*"|[^",]*),("[^"]*"|[^",]*)$/;
function split(line) {
  return line.match(cells)?.slice(1).map(v=>v.startsWith('"')?v.slice(1,-1):v);
}
function rowError(line, message) {
  throw Error(line+"행을 확인하세요. "+message);
}
function integer(value, line) {
  if (value==="") return null;
  if (!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)$/.test(value))
    rowError(line, "결제 건수와 원 단위 매출액은 0 이상의 정수로 입력하세요.");
  const n=Number(value.replaceAll(",",""));
  if (!Number.isSafeInteger(n)) rowError(line, "숫자가 너무 큽니다.");
  return n;
}

export function compareSales(report, csv) {
  const stores = catalog(report);
  const lines = csv.replace(/^\uFEFF/,"").split(/\r\n|\n|\r/);
  if (split(lines[0])?.join(",")!==HEADER)
    throw Error("양식의 네 열과 순서를 유지하고 UTF-8 CSV로 저장해 주세요.");
  let incomplete=0;
  for(let i=1;i<lines.length;i++){
    if(!lines[i].trim()) continue;
    const row=split(lines[i]);
    if(!row) rowError(i+1,"양식의 네 열만 사용하세요.");
    const [day,slug,payments,revenue]=row;
    const shop=stores.get(slug);
    if(!shop) rowError(i+1,"양식에 있는 지점코드를 입력하세요.");
    if(!shop.days.has(day)) rowError(i+1,"분석 기간 안의 날짜를 YYYY-MM-DD로 입력하세요.");
    if(shop.sales.has(day)) rowError(i+1,"같은 지점과 날짜는 한 번만 입력하세요.");
    const count=integer(payments,i+1), amount=integer(revenue,i+1);
    if(count===null || amount===null) {
      if(count!==amount) incomplete++;
      shop.sales.set(day,null);
    } else shop.sales.set(day,{count,amount});
  }
  const results=[];
  for (const {slug,title,days,sales} of stores.values()){
    const totals={view:0,inquiry:0,count:0,amount:0};
    const dates=[];
    for (const day of [...days.keys()].sort()){
      const saved=sales.get(day);
      if(!saved) continue;
      dates.push(day);
      const {view,inquiry}=days.get(day);
      totals.view+=view;
      totals.inquiry+=inquiry;
      totals.count+=saved.count;
      totals.amount+=saved.amount;
    }
    if(!Object.values(totals).every(n=>Number.isSafeInteger(n)&&n>=0))
      throw Error("합계를 확인할 수 없습니다. 지점별 숫자를 확인하세요.");
    if(dates.length) results.push({slug,title,dates,...totals});
  }
  if(!results.length) throw Error("결제 건수와 매출액을 모두 채운 날짜가 없습니다. 결제가 없던 날은 두 칸에 각각 0을 입력하세요.");
  return {results,incomplete};
}

export function decodeSales(report, buffer) {
  if(buffer.byteLength>MAX_CSV_BYTES) throw Error("1MB 이하의 CSV 파일을 선택하세요.");
  let text;
  try { text=new TextDecoder("utf-8",{fatal:true}).decode(buffer); }
  catch { throw Error("파일을 UTF-8 CSV로 다시 저장해 주세요."); }
  return compareSales(report,text);
}
