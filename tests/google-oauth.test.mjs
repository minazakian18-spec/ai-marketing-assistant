import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// Google OAuth verification: every scope Mafix requests is explained on both
// privacy pages, no restricted Gmail scopes, minimal "Koppel Google" scopes,
// offline access with consent only when needed, and invalid_grant means reconnect.
const read = (f) => fs.readFileSync(f, "utf8");
const requested = new Set();
// inbox.ts only checks gmail.readonly for a reading feature that is switched
// off (GMAIL_READING = false) and never requests it.
for (const f of fs.readdirSync("src/lib/server").filter((f) => f.endsWith(".ts") && f !== "inbox.ts")) {
  for (const m of read("src/lib/server/" + f).matchAll(/https:\/\/www\.googleapis\.com\/auth\/([a-z.]+)/g)) requested.add(m[1]);
}

test("every requested Google scope is on the Dutch and English privacy page", () => {
  assert.ok(requested.size >= 6, [...requested].join(","));
  const nl = read("src/app/(marketing)/privacy/page.tsx");
  const en = read("src/app/(marketing)/en/privacy/page.tsx");
  for (const s of requested) {
    assert.ok(nl.includes("<code>" + s + "</code>"), "NL privacy mist " + s);
    assert.ok(en.includes('["' + s + '"'), "EN privacy mist " + s);
  }
  for (const page of [nl, en]) assert.match(page, /Google API Services User Data Policy<\/a>, including the Limited Use requirements/);
});

test("no restricted Gmail scopes; Koppel Google asks only what it uses", () => {
  assert.match(read("src/lib/server/inbox.ts"), /export const GMAIL_READING = false;/);
  for (const s of requested) assert.ok(!/^gmail\.(readonly|modify|compose|insert|metadata|settings)|^drive/.test(s), "restricted scope " + s);
  const acct = read("src/lib/server/google-account.ts");
  const scopes = acct.slice(acct.indexOf("export const GOOGLE_SCOPES"), acct.indexOf("];", acct.indexOf("export const GOOGLE_SCOPES")));
  assert.doesNotMatch(scopes, /"profile"/);
  assert.match(acct, /access_type: "offline"/);
  assert.match(acct, /prompt: first \? "consent" : "select_account"/);
});

test("refresh: invalid_grant means reconnect, other failures never disconnect", () => {
  for (const f of ["gmail-credentials.ts", "calendar-credentials.ts", "google-business.ts", "search-console.ts"]) {
    assert.match(read("src/lib/server/" + f), /invalid_grant/, f);
  }
  assert.match(read("src/lib/server/gmail-credentials.ts"), /Network\/configuration\/rate-limit failures do not revoke consent/);
});
