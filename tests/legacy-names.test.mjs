import test from "node:test";
import assert from "node:assert/strict";
import { cookieMoves, storageKeyFor, moveStorage } from "../src/lib/legacy-names.ts";

test("old Mavix cookies move to the Mafix names, newer values win", () => {
  const moves = cookieMoves(["mavix-theme", "mavix-workspace", "mafix-workspace", "mavix_oauth_google", "sb-x-auth-token"]);
  assert.deepEqual(moves.map((m) => [m.from, m.to]), [["mavix-theme", "mafix-theme"], ["mavix_oauth_google", "mafix_oauth_google"]]);
  assert.equal(moves.find((m) => m.to === "mafix_oauth_google").httpOnly, true);
  assert.deepEqual(cookieMoves(["mafix-theme", "other"]), []);
});

test("old storage keys move once and keep newer values", () => {
  assert.equal(storageKeyFor("mavix.calendar.hidden.v1.mavix"), "mafix.calendar.hidden.v1.mafix");
  assert.equal(storageKeyFor("mavix-agent-handoff"), "mafix-agent-handoff");
  assert.equal(storageKeyFor("marketing-ai.workspace.v1"), null);
  const data = new Map([["mavix.dashboard.layout.v1", "old"], ["mavix.library.view", "grid"], ["mafix.library.view", "list"], ["marketing-ai.workspace.v1", "{}"]]);
  const storage = { get length() { return data.size; }, key: (i) => [...data.keys()][i] ?? null, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
  moveStorage(storage);
  assert.deepEqual(Object.fromEntries(data), { "marketing-ai.workspace.v1": "{}", "mafix.library.view": "list", "mafix.dashboard.layout.v1": "old" });
});

test("the proxy moves cookies and the provider moves storage before reading", async () => {
  const fs = await import("node:fs");
  assert.match(fs.readFileSync("src/proxy.ts", "utf8"), /cookieMoves\(request\.cookies/);
  assert.match(fs.readFileSync("src/components/workspace-provider.tsx", "utf8"), /^moveBrowserStorage\(\);/m);
});

test("robots.txt rules for the old crawler name MavixBot still apply", async () => {
  const { parseRobots, robotsAllowed } = await import("../src/lib/seo/robots.ts");
  const r = parseRobots("User-agent: *\nDisallow: /admin\n\nUser-agent: MavixBot\nDisallow: /private");
  assert.equal(robotsAllowed(r, "/admin"), true);
  assert.equal(robotsAllowed(r, "/private/x"), false);
});
