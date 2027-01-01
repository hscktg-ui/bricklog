import assert from "node:assert/strict";
import { test } from "node:test";
import { qualityWindow, sampleWindow } from "../lib/admin/dashboardWindows.js";

const now = Date.parse("2027-01-01T18:43:00+09:00");
const sample = (created_at, brand_name, topic) => ({ created_at, brand_name, topic });

test("KST 30-date rankings, totals and daily charts use the same records", () => {
  const rows = [
    sample("2026-12-02T14:59:59.999Z", "과거", "제외"),
    sample("2026-12-02T15:00:00Z", "꽃집", "연말"),
    sample("2026-12-25T23:59:59+09:00", "꽃집", "연말"),
    sample("2026-12-26T00:00:00+09:00", "카페", "연말"),
    sample("2026-12-31T15:00:00Z", "카페", "신년"),
    sample("2027-01-01T18:43:00+09:00", "카페", "신년"),
    sample("2027-01-01T18:43:01+09:00", "미래", "제외"),
    sample("invalid", "오류", "제외"),
  ];
  const s = sampleWindow(rows, now);
  assert.deepEqual([s.runsToday, s.runs7d, s.runs30d], [2, 3, 5]);
  assert.equal(s.runsPerDay30.length, 30);
  assert.equal(s.runsPerDay7.length, 7);
  assert.equal(s.runsPerDay30[0].date, "2026-12-03");
  assert.equal(s.runsPerDay7[0].date, "2026-12-26");
  assert.equal(s.runsPerDay30.at(-1).date, "2027-01-01");
  assert.equal(s.runsPerDay30.reduce((n, d) => n + d.count, 0), s.runs30d);
  assert.deepEqual(s.topBrands, [{ label: "카페", count: 3 }, { label: "꽃집", count: 2 }]);
  assert.deepEqual(s.topTopics, [{ label: "연말", count: 3 }, { label: "신년", count: 2 }]);
  assert.equal(rows.length, 8);
});

test("older successes never populate an empty 30-day window", () => {
  const s = sampleWindow([sample("2026-11-01T00:00:00Z", "과거", "제외")], now);
  assert.deepEqual([s.runs30d, s.topBrands, s.topTopics], [0, [], []]);
});

test("stale readiness and channel scores retain their measurement date only", () => {
  const stale = { total: 99, passRate: 98, freshness: { at: "2026-08-01T15:00:00Z", stale: true } };
  const q = qualityWindow(stale, now);
  assert.equal(q.current, null);
  assert.match(q.label, /2026.*8.*2.*KST.*재검사/);
});

test("no timestamp, no freshness decision, or future date never implies current", () => {
  for (const freshness of [null, { stale: false }, { at: "bad", stale: false },
    { at: "2027-01-02T00:00:00Z", stale: false }, { at: "2026-12-31T22:00:00Z" }]) {
    assert.equal(qualityWindow({ freshness }, now).current, null);
  }
  assert.equal(qualityWindow(null, now).current, null);
});

test("recent dated quality records preserve real zero values", () => {
  const record = { total: 0, passRate: 0, freshness: { at: "2026-12-31T15:00:00Z", stale: false } };
  const q = qualityWindow(record, now);
  assert.equal(q.current, record);
  assert.match(q.label, /2027.*KST/);
});
