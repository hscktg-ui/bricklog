import { parseDemoLink } from "./linkScenario.mjs";

// Browser-only format check. No network, DNS resolution, storage or scoring.
// Never return the content of query strings or fragments.
export function inspectPublicLink(raw) {
  if (typeof raw !== "string" || raw.length > 2048 || /[\u0000-\u001f\u007f\\]/u.test(raw)) return null;
  const value = raw.trim();
  const explicit = /^https?:\/\//i.test(value);
  const bareDomain = /^(?:[a-z0-9-]+\.)+[a-z0-9-]+(?=[/?#]|$)/i.test(value);
  if (!explicit && !bareDomain) return null;
  const candidate = explicit ? value : "https://" + value;
  const safe = parseDemoLink(candidate);
  if (!safe) return null;
  const parsed = new URL(candidate);
  const hasExtra = parsed.href.includes("?") || parsed.href.includes("#");
  return {
    host: safe.host,
    safeUrl: safe.safeUrl,
    scheme: explicit ? parsed.protocol.slice(0, -1) : "unspecified",
    hasExtra,
    action: parsed.protocol === "http:" ? "check-https" : hasExtra ? "check-parameters" : "check-destination",
  };
}
