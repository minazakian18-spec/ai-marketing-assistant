import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PAGE_HEADS } from "../src/lib/page-heads.ts";
import { pageData } from "../src/lib/page-data.ts";

// Het laadscherm toont dezelfde titel en ondertitel als de pagina zelf, zodat
// er niets verspringt. En vooraf ophalen gebruikt precies de adressen van de pagina.
const sources = (dir) => fs.readdirSync(dir, { withFileTypes: true, recursive: true }).filter((f) => f.isFile() && /\.tsx?$/.test(f.name)).map((f) => fs.readFileSync(path.join(f.parentPath, f.name), "utf8"));
const all = [...sources("src/app/(app)"), ...sources("src/components"), ...sources("src/lib").filter((s) => !s.includes("PAGE_HEADS: Record"))].join("\n");

for (const [href, head] of Object.entries(PAGE_HEADS))
  test("laadscherm van " + href + " heeft de tekst van de pagina", () => {
    if (href !== "/dashboard") assert.match(all, new RegExp(`title(=|: )(\\{[^}]*)?"${head.title}"`), head.title);
    if (head.subtitle) assert.ok(all.includes(head.subtitle), head.subtitle);
  });

test("vooraf ophalen vraagt alleen bestaande adressen die niets veranderen", () => {
  for (const href of [...Object.keys(PAGE_HEADS), "/agent"])
    for (const url of pageData(href)) {
      const p = url.split("?")[0];
      const parts = p.slice(1).split("/");
      let dir = "src/app";
      for (const part of parts) {
        const next = path.join(dir, part);
        dir = fs.existsSync(next) ? next : path.join(dir, fs.readdirSync(dir).find((d) => d.startsWith("[")) || "bestaat-niet");
      }
      const route = fs.readFileSync(path.join(dir, "route.ts"), "utf8");
      assert.match(route, /export (async function|const) GET|GET\s*[,}]/, url);
      assert.doesNotMatch(p, /^\/api\/inbox\/[^?]/, "een gesprek openen markeert het als gelezen");
    }
});
