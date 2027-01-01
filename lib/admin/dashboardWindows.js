import { countByDay, dayKey, topCounts } from "./dashboardMetrics.js";

const DAY = 86_400_000;

// Only these sample metrics share the 30 calendar dates shown on the dashboard.
export function sampleWindow(rows, now = Date.now()) {
  const midnight = Date.parse(dayKey(new Date(now)) + "T00:00:00+09:00");
  const start = midnight - 29 * DAY;
  const dates = Array.from({ length: 30 }, (_, i) => dayKey(new Date(start + i * DAY)));
  const recent = rows.filter((row) => {
    const at = Date.parse(row.created_at);
    return at >= start && at <= now;
  });
  const runsPerDay30 = countByDay(dates, recent);
  const runsPerDay7 = runsPerDay30.slice(-7);
  const ranking = (field) => topCounts(recent, (row) => row[field], 8)
    .map(({ key, count }) => ({ label: key, count }));
  return {
    runsToday: runsPerDay7.at(-1).count,
    runs7d: runsPerDay7.reduce((n, point) => n + point.count, 0),
    runs30d: recent.length,
    runsPerDay7,
    runsPerDay30,
    topBrands: ranking("brand_name"),
    topTopics: ranking("topic"),
  };
}

// Use the freshness decision from the same snapshot as the quality tab.
export function qualityWindow(record, now = Date.now()) {
  const at = Date.parse(record?.freshness?.at);
  if (!Number.isFinite(at) || at > now) {
    return { current: null, label: "검사 시각 미확인" };
  }
  const date = new Date(at).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short",
  });
  const current = record.freshness.stale === false ? record : null;
  return { current, label: date + " KST" + (current ? "" : " · 재검사 필요") };
}
