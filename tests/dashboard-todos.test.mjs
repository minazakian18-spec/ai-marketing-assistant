import test from "node:test";
import assert from "node:assert/strict";
import { buildTodos, integrationHref, todoProgress, todoSummary } from "../src/lib/dashboard-todos.ts";

const base = (over = {}) => ({
  brandScore: 40,
  review: { count: 0, href: "/social?tab=assist" },
  failed: { count: 0, href: "/calendar" },
  campaigns: 0,
  plannedThisWeek: 0,
  ...over,
});
const statuses = (map) => (p) => map[p] || "disconnected";

test("to-do's come only from real state: urgent first, then open, then done", () => {
  const todos = buildTodos(base({ failed: { count: 2, href: "/x" }, review: { count: 1, href: "/r" }, campaigns: 3, status: statuses({ gmail: "reconnect_required" }) }));
  const ids = todos.map((t) => t.id);
  assert.deepEqual(ids.slice(0, 2), ["failed", "reconnect-gmail"]);
  assert.ok(todos.find((t) => t.id === "failed").title.startsWith("2 geplande items"));
  assert.equal(todos.find((t) => t.id === "review").href, "/r");
  assert.equal(todos.find((t) => t.id === "email").done, true);
  const firstDone = todos.findIndex((t) => t.done);
  assert.ok(todos.slice(firstDone).every((t) => t.done), "done items are last");
});

test("connection steps wait until statuses are loaded and count selection as connected", () => {
  assert.ok(!buildTodos(base()).some((t) => t.id === "instagram" || t.id === "gbp"));
  const todos = buildTodos(base({ status: statuses({ instagram: "connected", google_business: "selection_required" }) }));
  assert.equal(todos.find((t) => t.id === "instagram").done, true);
  assert.equal(todos.find((t) => t.id === "gbp").done, true);
  assert.ok(todos.some((t) => t.id === "gbp-location" && t.urgent));
});

test("progress covers regular steps only, brand progress is clamped", () => {
  const todos = buildTodos(base({ brandScore: 140, plannedThisWeek: 2, failed: { count: 1, href: "/x" } }));
  assert.equal(todos.find((t) => t.id === "brand").progress, 100);
  assert.equal(todos.find((t) => t.id === "week").detail, "2 items staan ingepland voor de komende 7 dagen.");
  assert.deepEqual(todoProgress(todos), { done: 3, total: 4, urgent: 1 });
});

test("a temporary provider problem or quota asks for patience, not for a new connection", () => {
  const todos = buildTodos(base({ status: statuses({ gmail: "temporary", google_calendar: "quota", google_search_console: "expired", google_business: "permission_missing" }) }));
  const byId = (id) => todos.find((t) => t.id === id);
  assert.equal(byId("reconnect-gmail").title, "Gmail tijdelijk niet beschikbaar");
  assert.equal(byId("reconnect-gmail").cta, "Status bekijken");
  assert.match(byId("reconnect-google_calendar").detail, /limiet/i);
  assert.equal(byId("reconnect-google_search_console").cta, "Opnieuw verbinden");
  assert.match(byId("reconnect-google_search_console").detail, /verlopen/);
  assert.equal(byId("reconnect-google_business").cta, "Toestemming geven");
  for (const id of ["reconnect-gmail", "reconnect-google_calendar", "reconnect-google_search_console", "reconnect-google_business"]) assert.equal(byId(id).href, "/account/integraties?beheer=google");
});

test("a temporary Gmail issue opens the Google account card without asking for reconnection", () => {
  const todo = buildTodos(base({ status: statuses({ gmail: "connected" }), issue: (provider) => provider === "gmail" ? "quota" : null })).find((item) => item.id === "reconnect-gmail");
  assert.equal(todo.href, "/account/integraties?beheer=google");
  assert.equal(todo.cta, "Status bekijken");
});
