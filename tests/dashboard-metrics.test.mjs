import { test } from "node:test";
import assert from "node:assert/strict";

test("dashboard metrics: periods, growth and rates never invent numbers", async () => {
  const m = await import("../src/lib/dashboard-metrics.ts");
  const now = new Date("2026-12-19T12:00:00");
  const r7 = m.periodRange("7d", now);
  assert.equal(r7.days, 7);
  assert.ok(r7.previousEnd <= r7.start);
  const month = m.periodRange("month", now);
  assert.equal(new Date(month.start).getDate(), 1);
  assert.equal(m.delta(10, 0, true), null, "no growth when previous is 0");
  assert.equal(m.delta(10, null, true), null, "no growth without history");
  const d = m.delta(150, 100, true);
  assert.equal(Math.round(d.pct), 50);
  assert.equal(d.good, true);
  assert.equal(m.delta(150, 100, false).good, false, "higher cost is bad");
  assert.equal(m.rate(1, 0), null);
  assert.ok(m.isPeriod("90d") && !m.isPeriod("1y"));
});

test("dashboard: no random or fake statistics in widgets", async () => {
  const fs = await import("node:fs");
  for (const f of ["src/components/dashboard/widgets.tsx", "src/components/dashboard/charts.tsx", "src/app/(app)/dashboard/page.tsx"]) {
    assert.doesNotMatch(fs.readFileSync(f, "utf8"), /Math\.random/, f);
  }
});

test("dashboard: a layout saved before the redesign gets the new default order, keeps hidden choices", async () => {
  const d = await import("../src/lib/dashboard-layout.ts");
  const legacy = d.normalizeLayout({ order: ["agent", "overview", "todos", "channels", "planning"], hidden: ["todos"] });
  assert.deepEqual(legacy.order, d.DEFAULT_LAYOUT.order);
  assert.deepEqual([...legacy.hidden].sort(), ["agent", "todos"]);
  const moved = d.normalizeLayout({ order: ["planning", "agent", "overview", "todos", "channels"], hidden: [] });
  assert.equal(moved.order[0], "planning", "a reordered layout is the user's choice and stays");
});
