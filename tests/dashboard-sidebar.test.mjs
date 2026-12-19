import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { serverLoader } from "./helpers/server-loader.mjs";

// Dashboard greeting and the sidebar fold button (spec §4 and §5).

test("dashboard: 'Goedemorgen/-middag/-avond, {bedrijfsnaam}', then the first name, then a generic greeting; no hardcoded names", () => {
  const { dashboardGreeting, DASHBOARD_INTRO } = serverLoader({})("src/lib/dashboard-data.ts");
  assert.equal(dashboardGreeting("Bakkerij Zon", "Sam", 9), "Goedemorgen, Bakkerij Zon");
  assert.equal(dashboardGreeting("  ", "Sam", 14), "Goedemiddag, Sam");
  assert.equal(dashboardGreeting("", "", 20), "Goedenavond");
  assert.equal(dashboardGreeting(null, undefined, 3), "Goedenacht");
  assert.ok(DASHBOARD_INTRO.length < 90, "short subtitle");
  const page = fs.readFileSync("src/app/(app)/dashboard/page.tsx", "utf8");
  assert.match(page, /dashboardGreeting\(data\.profile\.name, data\.account\.firstName\)/, "follows the active workspace's profile");
});

test("sidebar: one fold/unfold button always left of the logo, also folded; keyboard, tooltip, state in a cookie", () => {
  const shell = fs.readFileSync("src/components/app-shell.tsx", "utf8");
  assert.match(shell, /className="sidebar-top"/);
  assert.match(shell, /className="sidebar-top">[\s\S]*?<button[^>]*className="sidebar-fold"[^>]*aria-controls="main-sidebar"[^>]*aria-expanded=\{!folded\}[\s\S]*?className="brand sidebar-head"/, "the toggle comes before the logo, always");
  assert.match(shell, /folded \? "Menu uitklappen · Ctrl\+B" : "Menu inklappen · Ctrl\+B"/);
  assert.match(shell, /PanelLeftOpen/);
  assert.match(shell, /localStorage\.setItem\("mafix\.sidebar\.collapsed"/);
  assert.match(shell, /e\.ctrlKey \|\| e\.metaKey/, "Ctrl+B and Cmd+B");
  assert.match(shell, /data-tip=/);
  assert.doesNotMatch(shell, /side-nav-collapse/, "the old bottom button is gone");
  assert.match(shell, /PanelLeftClose/);
  const layout = fs.readFileSync("src/app/(app)/layout.tsx", "utf8");
  assert.match(layout, /jar\.get\(SIDEBAR_COOKIE\)\?\.value === "collapsed"/, "the server renders the saved state");
  assert.match(layout, /initialCollapsed=\{sidebarCollapsed\}/);
  const icon = () => null;
  const nav = serverLoader({ "lucide-react": new Proxy({}, { get: () => icon }), [path.resolve("src/components/mavi.ts")]: { Mavi: icon } })("src/lib/navigation.ts");
  assert.equal(nav.SIDEBAR_COOKIE, "mafix-sidebar");
});
