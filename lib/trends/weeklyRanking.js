// Rank observations for the most recent completed Monday–Sunday week in KST.
const DAY = 86_400_000;
const KST = 9 * 3_600_000;
const PAGE_SIZE = 500;
const MAX_PAGES = 20;
const SOURCES = new Set(["huggingface", "official", "news", "github", "youtube", "reddit", "producthunt"]);

export function completedKstWeek(now = new Date()) {
  const shifted = new Date(now.getTime() + KST);
  const day = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
  const end = day - ((shifted.getUTCDay() + 6) % 7) * DAY - KST;
  return {
    start: new Date(end - 7 * DAY).toISOString(),
    end: new Date(end).toISOString(),
  };
}

export function rankWeeklySignals(signals, items, week) {
  const tracked = new Map(items.map((item) => [item.id, item]));
  const start = Date.parse(week.start);
  const end = Date.parse(week.end);
  const byTool = new Map();
  let lastObserved = -Infinity;
  const sources = new Set();
  for (const row of signals) {
    const at = Date.parse(row.recorded_at);
    if (!tracked.has(row.trend_id) || !SOURCES.has(row.source) ||
      !(Number(row.value) > 0) || !(at >= start && at < end)) continue;
    if (!byTool.has(row.trend_id)) byTool.set(row.trend_id, new Set());
    byTool.get(row.trend_id).add(row.source + ":" + Math.floor((at + KST) / DAY));
    sources.add(row.source);
    lastObserved = Math.max(lastObserved, at);
  }
  const entries = Array.from(byTool, ([id, days]) => {
    const { slug, name, category, categoryLabel, description } = tracked.get(id);
    return { slug, name, category, categoryLabel, description, observationDays: days.size };
  }).sort((a, b) => b.observationDays - a.observationDays || a.slug.localeCompare(b.slug));
  for (let i = 0; i < entries.length; i++) {
    entries[i].rank = i > 0 && entries[i].observationDays === entries[i-1].observationDays
      ? entries[i-1].rank : i + 1;
  }
  return {
    ...week,
    status: entries.length ? "ready" : "empty",
    lastObservedAt: entries.length ? new Date(lastObserved).toISOString() : null,
    sources: Array.from(sources).sort(),
    entries,
  };
}

export async function loadWeeklyRanking(db, items, now = new Date()) {
  const week = completedKstWeek(now);
  const noData = rankWeeklySignals([], [], week);
  if (!db) return { ...noData, status: "unavailable" };
  const rows = [];
  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      const { data, error } = await db.from("trend_source_signals")
        .select("trend_id,source,value,recorded_at")
        .gte("recorded_at", week.start)
        .lt("recorded_at", week.end)
        .gt("value", 0)
        .order("recorded_at", { ascending: true })
        .order("id", { ascending: true })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
      if (error || !Array.isArray(data)) return { ...noData, status: "unavailable" };
      rows.push(...data);
      if (data.length < PAGE_SIZE) return { ...rankWeeklySignals(rows, items, week), computedAt: now.toISOString() };
    }
    // Never publish a rank derived from a truncated query.
    return { ...noData, status: "unavailable" };
  } catch {
    return { ...noData, status: "unavailable" };
  }
}

export function formatWeeklyDate(value, includeTime = false) {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}),
  }).format(date);
}

export function formatWeeklyPeriod(weekly) {
  if (!weekly?.start || !weekly?.end) return "직전 완료 주";
  const end = Date.parse(weekly.end);
  if (!Number.isFinite(end)) return "직전 완료 주";
  return formatWeeklyDate(weekly.start) + " ~ " + formatWeeklyDate(new Date(end - 1).toISOString());
}

export function getWeeklyTrendSummary(weekly, slug) {
  const ready = weekly?.status === "ready" && Array.isArray(weekly.entries);
  const entry = ready ? weekly.entries.find((item) => item.slug === slug) : null;
  const sharedRank = Boolean(entry && weekly.entries.some((item) => item.slug !== entry.slug && item.rank === entry.rank));
  return {
    entry,
    period: formatWeeklyPeriod(weekly),
    rankLabel: entry ? (sharedRank ? "공동 " : "") + entry.rank + "위" : null,
    observationLabel: entry ? "출처×일 " + entry.observationDays + "회" : null,
    unavailableLabel: ready || weekly?.status === "empty"
      ? "해당 주에 이 도구의 순위를 산정할 관측이 없었습니다."
      : "해당 주의 검증된 관측 순위를 아직 확인하지 못했습니다.",
  };
}
