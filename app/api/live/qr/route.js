import { isLiveQrSlug, liveQrSvg } from "../../../../lib/live/qr.mjs";

export function GET(request) {
  const params = new URL(request.url).searchParams;
  const slug = params.get("slug");
  if (params.getAll("slug").length !== 1 || !isLiveQrSlug(slug)) {
    return Response.json({ ok:false, userMessage:"공개 페이지 주소를 확인하세요." },
      { status:400, headers:{ "Cache-Control":"no-store" } });
  }
  const mode = params.get("download") === "1" ? "attachment" : "inline";
  return new Response(liveQrSvg(slug), { headers:{
    "Content-Type":"image/svg+xml; charset=utf-8",
    "Content-Disposition":mode + '; filename="briclog-' + slug + '.svg"',
    "Cache-Control":"public, max-age=3600, s-maxage=86400",
    "X-Content-Type-Options":"nosniff",
    "Content-Security-Policy":"default-src 'none'; sandbox",
  } });
}
