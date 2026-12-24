// Local illustrative data only; this function never fetches or stores a customer URL.
export function parseDemoLink(raw) {
  if (typeof raw !== "string" || raw.length > 2048 || /[\u0000-\u001f\u007f]/u.test(raw) || !/^https?:\/\//i.test(raw.trim())) return null;
  try {
    const parsed = new URL(raw.trim());
    const host = parsed.hostname.toLowerCase();
    if (!["https:", "http:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.port ||
      !/^[a-z0-9.-]+$/.test(host) || !host.includes(".") || !host.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
      /^\d+(?:\.\d+){3}$/.test(host) || /(?:^|\.)(?:localhost|local|internal|lan|home|onion|invalid|test)$/i.test(host)) return null;
    return { host, path: parsed.pathname, safeUrl: parsed.origin + parsed.pathname };
  } catch { return null; }
}

export function makeLinkScenario(rawUrl) {
  const parsed = parseDemoLink(rawUrl);
  if (!parsed) return null;
  // Only public-shaped host and path affect examples. Query and fragment never participate.
  const seedText = parsed.host + parsed.path;
  let seed = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    seed ^= seedText.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const stable = seed >>> 0;
  const views = 18 + (stable % 53);
  const clicks = 1 + ((stable >>> 7) % Math.max(2, Math.floor(views / 5)));
  const targetViews = Math.ceil(views * 1.2);
  const targetClicks = clicks + Math.max(1, Math.ceil(clicks * 0.2));
  const action = clicks / views < 0.08
    ? "링크 첫 화면에 가격과 문의 방법을 함께 배치하기"
    : "문의 버튼을 첫 화면에서 바로 찾을 수 있게 정리하기";
  return { host: parsed.host, views, clicks, targetViews, targetClicks, action };
}
