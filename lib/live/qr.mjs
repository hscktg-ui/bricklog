// QR Model 2, version 5-L. One 108-byte data block plus 26 parity bytes.
// The 106-byte payload limit covers every permitted public link.
const SIZE = 37;
const QUIET = 4;
const DATA = 108;
const ECC = 26;

export function isLiveQrSlug(slug) {
  return typeof slug === "string" && slug.length >= 3 && slug.length <= 48 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

export function liveQrUrl(slug) {
  if (!isLiveQrSlug(slug)) throw new RangeError("Invalid live page slug");
  return "https://briclog.ai/live/" + slug + "?src=qr";
}

// Standard QR field polynomial x^8 + x^4 + x^3 + x^2 + 1.
function multiply(a, b) {
  let v = 0;
  for (; b; b >>>= 1) {
    if (b & 1) v ^= a;
    a = (a << 1) ^ ((a & 128) ? 0x11d : 0);
  }
  return v;
}

function codewords(url) {
  const bytes = new TextEncoder().encode(url);
  if (bytes.length > DATA - 2) throw new RangeError("QR link too long");
  const words = new Uint8Array(DATA + ECC);
  // 4-bit byte mode, 8-bit length, byte payload, 4-bit terminator.
  words[0] = 0x40 | (bytes.length >> 4);
  words[1] = bytes.length << 4;
  bytes.forEach((b, i) => {
    words[i + 1] |= b >> 4;
    words[i + 2] = b << 4;
  });
  for (let i = bytes.length + 2; i < DATA; i++)
    words[i] = (i - bytes.length) % 2 ? 0x11 : 0xec;

  const generator = new Uint8Array(ECC + 1);
  generator[0] = 1;
  for (let i = 0, root = 1; i < ECC; i++, root = multiply(root, 2))
    for (let j = i + 1; j > 0; j--)
      generator[j] ^= multiply(generator[j - 1], root);
  const rem = words.slice();
  for (let i = 0; i < DATA; i++) {
    const lead = rem[i];
    for (let j = 1; j <= ECC; j++) rem[i + j] ^= multiply(lead, generator[j]);
  }
  words.set(rem.subarray(DATA), DATA);
  return words;
}

const masks = [
  (x,y) => (x+y)%2,
  (x,y) => y%2,
  (x) => x%3,
  (x,y) => (x+y)%3,
  (x,y) => ((y>>1)+Math.floor(x/3))%2,
  (x,y) => (x*y)%2+(x*y)%3,
  (x,y) => ((x*y)%2+(x*y)%3)%2,
  (x,y) => ((x+y)%2+(x*y)%3)%2,
];

function matrix(words, mask) {
  const cells = Array.from({length: SIZE}, () => new Int8Array(SIZE).fill(-1));
  function square(cx, cy, radius) {
    for (let y = Math.max(0, cy-radius); y <= Math.min(SIZE-1, cy+radius); y++)
      for (let x = Math.max(0, cx-radius); x <= Math.min(SIZE-1, cx+radius); x++) {
        const d = Math.max(Math.abs(cx-x), Math.abs(cy-y));
        cells[y][x] = Number(radius === 4 ? d !== 2 && d !== 4 : d !== 1);
      }
  }
  square(3, 3, 4);
  square(SIZE-4, 3, 4);
  square(3, SIZE-4, 4);
  square(30, 30, 2);
  for (let i = 8; i < SIZE-8; i++) cells[i][6] = cells[6][i] = 1 - (i % 2);
  const descriptor = 8 | mask; // EC level L = 01.
  let check = descriptor << 10;
  for (let i = 14; i >= 10; i--) if ((check >> i) & 1) check ^= 0x537 << (i-10);
  const fmt = ((descriptor << 10) | check) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const bit = (fmt >> i) & 1;
    if (i < 8) {
      cells[i < 6 ? i : i+1][8] = bit;
      cells[8][SIZE-1-i] = bit;
    } else {
      cells[8][i === 8 ? 7 : 14-i] = bit;
      cells[SIZE-15+i][8] = bit;
    }
  }
  cells[SIZE-8][8] = 1;
  let cursor = 0, up = true;
  for (let right = SIZE-1; right > 0; right -= 2) {
    if (right === 6) right--;
    for (let i = 0; i < SIZE; i++) {
      const y = up ? SIZE-1-i : i;
      for (let x = right; x > right-2; x--) {
        if (cells[y][x] !== -1) continue;
        // The final seven unused modules are zero before masking.
        const bit = ((words[cursor >> 3] ?? 0) >> (7 - cursor%8)) & 1;
        cells[y][x] = bit ^ Number(masks[mask](x,y) === 0);
        cursor++;
      }
    }
    up = !up;
  }
  if (cursor !== words.length * 8 + 7) throw new Error("QR module count mismatch");
  return cells;
}

// Prefer short runs, few solid blocks, no finder-like lines and balanced ink.
function penalty(cells) {
  let score = 0, dark = 0;
  for (let r = 0; r < SIZE; r++) {
    for (const line of [cells[r], cells.map(row=>row[r])]) {
      let run = 1, last = -1, bits = 0;
      for (const cell of line) {
        run = cell === last ? run + 1 : 1;
        last = cell;
        if (run >= 5) score += run === 5 ? 3 : 1;
        bits = ((bits << 1) | cell) & 0x7ff;
        if (bits === 0x05d || bits === 0x5d0) score += 40;
      }
    }
    for (let c = 0; c < SIZE; c++) {
      const v = cells[r][c];
      dark += v;
      if (r && c && cells[r-1][c] === v && cells[r][c-1] === v &&
          cells[r-1][c-1] === v) score += 3;
    }
  }
  return score + 10 * Math.floor(Math.abs(20*dark/(SIZE*SIZE) - 10));
}

export function liveQrSvg(slug) {
  const words = codewords(liveQrUrl(slug));
  let cells, best = Infinity;
  for (let mask = 0; mask < masks.length; mask++) {
    const candidate = matrix(words, mask);
    const score = penalty(candidate);
    if (score < best) { cells = candidate; best = score; }
  }
  const edge = SIZE + 2 * QUIET;
  const runs = [];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE;) {
      if (!cells[y][x]) { x++; continue; }
      const start = x;
      while (x < SIZE && cells[y][x]) x++;
      runs.push(`M${start+QUIET} ${y+QUIET}h${x-start}v1h-${x-start}z`);
    }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900" viewBox="0 0 ${edge} ${edge}" shape-rendering="crispEdges"><title>BRICLOG · ${slug}</title><rect width="${edge}" height="${edge}" fill="white"/><path fill="black" d="${runs.join("")}"/></svg>`;
}
