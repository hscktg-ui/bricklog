import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { BRICLOG_SLOGAN } from "@/lib/brand/copy";

export const OG_IMAGE_SIZE = { width: 1200, height: 630 };
export const OG_IMAGE_ALT = `브릭로그 BRICLOG — ${BRICLOG_SLOGAN} 고객 링크·QR·유입 분석`;

// One versioned brand asset; keep the legacy /og.png, /opengraph-image and
// /twitter-image consistent. No runtime font or network request.
export async function renderOgImage() {
  const bytes = await readFile(join(process.cwd(), "public", "og.png"));
  return new Response(bytes, { headers: { "Content-Type": "image/png" } });
}
