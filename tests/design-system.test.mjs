import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const layout = readFileSync(new URL("../src/app/(app)/layout.tsx", import.meta.url), "utf8");
const theme = readFileSync(new URL("../src/app/app-theme.css", import.meta.url), "utf8");

test("design system: app-theme.css, then the Mafix theme layer, are the last stylesheets of the app layout", () => {
  const imports = [...layout.matchAll(/^import "(\.\.\/[^"]+\.css)";$/gm)].map((m) => m[1]);
  assert.ok(imports.length > 5);
  assert.deepEqual(imports.slice(-2), ["../app-theme.css", "../mafix-theme.css"]);
});

test("design system: every content status has its own meaning colour", () => {
  for (const status of ["draft", "approved", "scheduled", "published", "failed", "rejected", "blocked"]) {
    assert.match(theme, new RegExp(`data-status="${status}"`), status);
  }
  // Failed must never look like a draft again.
  const failed = theme.match(/\[data-status="failed"\][^{]*\{([^}]*)\}/)[1];
  assert.match(failed, /--app-danger/);
});

test("design system: surfaces carry no shadow; overlays do", () => {
  assert.match(theme, /--app-shadow: 0 0 0 0 transparent;/);
  assert.match(theme, /--app-shadow-overlay:/);
  assert.doesNotMatch(theme, /linear-gradient|radial-gradient/);
});
