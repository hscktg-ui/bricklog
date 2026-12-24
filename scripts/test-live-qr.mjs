// node scripts/test-live-qr.mjs — no server, image files or dependencies.
import assert from "node:assert/strict";
import { GET } from "../app/api/live/qr/route.js";
import { liveQrUrl, liveQrSvg, isLiveQrSlug } from "../lib/live/qr.mjs";

const request = query => GET(new Request("https://example.org/api/live/qr?" + query));

// Read the payload back from SVG runs, independently of its title/metadata.
function decode(svg) {
  assert.match(svg, /viewBox="0 0 45 45"/);
  const grid = Array.from({length:37}, () => Array(37).fill(false));
  const path = svg.match(/<path fill="black" d="([^"]+)"/)?.[1];
  assert.ok(path);
  for (const run of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) {
    const x = Number(run[1])-4, y = Number(run[2])-4, length = Number(run[3]);
    assert.ok(x>=0 && x+length<=37 && y>=0 && y<37, "Four-module margin");
    grid[y].fill(true,x,x+length);
  }
  let format = 0;
  for(let i=0;i<15;i++)
    if (i<8 ? grid[8][36-i] : grid[22+i][8]) format |= 1<<i;
  const mask = [0x77c4,0x72f3,0x7daa,0x789d,0x662f,0x6318,0x6c41,0x6976].indexOf(format);
  assert.notEqual(mask,-1,"format bits for QR level L");
  const bits = [];
  for (const right of [36,34,32,30,28,26,24,22,20,18,16,14,12,10,8,5,3,1]) {
    for (let row=0;row<37;row++) {
      const y=((right+1)&2) ? row : 36-row;
      for (const x of [right,right-1]) {
        if (x===6 || y===6 || (x<9 && (y<9 || y>=29)) || (x>=29 && y<9) ||
          (x>=28 && x<=32 && y>=28 && y<=32)) continue;
        const a=x+y,b=x*y;
        const invert = [a%2===0,y%2===0,x%3===0,a%3===0,(Math.trunc(y/2)+Math.trunc(x/3))%2===0,
          b%6===0, (b%3)%2===b%2, (b%3)%2===a%2][mask];
        bits.push(Number(grid[y][x] !== invert));
      }
    }
  }
  assert.equal(bits.length,1079);
  const take=n=>bits.splice(0,n).reduce((acc,v)=>acc*2+v,0);
  assert.equal(take(4),4);
  const bytes=Array.from({length:take(8)},()=>take(8));
  assert.equal(take(4),0);
  return new TextDecoder().decode(Uint8Array.from(bytes));
}

const slugs=["grabgo-unjeong","grabgo-siksa","grabgo-samsong","grabgo-ilsan","grabgo",
  "123","a".repeat(48),"a"+"-1".repeat(23)+"b"];
for(const slug of slugs) {
  const response=await request("slug="+slug+"&url=https%3A%2F%2Fexample.org");
  assert.equal(response.status,200);
  assert.match(response.headers.get("content-type"),/^image\/svg\+xml/);
  assert.match(response.headers.get("content-disposition"),/^inline;/);
  const svg=await response.text();
  assert.equal(decode(svg),"https://briclog.ai/live/"+slug+"?src=qr");
  assert.equal(svg,liveQrSvg(slug));
  const file=await request("slug="+slug+"&download=1");
  assert.equal(file.headers.get("content-disposition"),'attachment; filename="briclog-'+slug+'.svg"');
  assert.equal(await file.text(),svg);
}
for(const slug of ["","ab","a".repeat(49),"a--b","-abc","abc-","a_b","ABC","a/b","a.b","한글","abc\n","<svg>"]) {
  assert.equal(isLiveQrSlug(slug),false);
  assert.throws(()=>liveQrUrl(slug),RangeError);
  assert.equal((await request("slug="+encodeURIComponent(slug))).status,400);
}
for (const query of ["", "slug=abc&slug=def"])
  assert.equal((await request(query)).status,400);
console.log("PASS ·",slugs.length,"SVG round trips, download, origin and slug guards");
