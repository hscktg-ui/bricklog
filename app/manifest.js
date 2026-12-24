import {
  BRAND_META_DESCRIPTION,
  BRAND_META_TITLE,
  BRAND_META_TITLE_KO,
  BRICLOG_SLOGAN,
} from "@/lib/brand/copy";
import { resolvePublicSiteUrl } from "@/lib/brand/seo";

export default function manifest() {
  const siteUrl = resolvePublicSiteUrl();
  return {
    name: BRAND_META_TITLE,
    short_name: BRAND_META_TITLE_KO,
    description: `${BRICLOG_SLOGAN} — ${BRAND_META_DESCRIPTION.slice(0, 120)}`,
    start_url: "/",
    display: "standalone",
    background_color: "#F7F8FA",
    theme_color: "#03C75A",
    lang: "ko",
    icons: [
      {
        src: "/favicon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/briclog-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/briclog-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/briclog-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    categories: ["business", "productivity", "marketing"],
    id: siteUrl,
  };
}
