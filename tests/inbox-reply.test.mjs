import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { serverLoader } from "./helpers/server-loader.mjs";
import { needsReply, replyDeadline, windowState } from "../src/lib/inbox/shared.ts";

const { demoThreads, demoText, FILL_IN } = serverLoader({})("src/lib/inbox/demo.ts");
const HOUR = 3600_000, MIN = 60_000;
const now = Date.parse("2026-12-22T12:00:00.000Z");
const conv = (ago, over = {}) => ({ channel: "instagram", status: "open", lastDirection: "inbound", lastInboundAt: new Date(now - ago).toISOString(), ...over });

test("Te beantwoorden: customer wrote last and not handled, read or not", () => {
  assert.equal(needsReply(conv(HOUR)), true);
  assert.equal(needsReply(conv(HOUR, { status: "pending", unread: 0 })), true);
  assert.equal(needsReply(conv(HOUR, { channel: "messenger" })), true);
  assert.equal(needsReply(conv(HOUR, { lastDirection: "outbound" })), false);
  assert.equal(needsReply(conv(HOUR, { status: "resolved" })), false);
  assert.equal(needsReply(conv(HOUR, { channel: "gmail" })), false);
});

test("reply time: only shown under 6 hours, never more than there really is", () => {
  const label = (ago, over) => replyDeadline(conv(ago, over), now)?.label ?? null;
  assert.equal(label(5 * MIN), null);
  assert.equal(label(18 * HOUR), null, "exactly 6 hours left");
  assert.equal(label(18 * HOUR + 1), "nog 5 u");
  assert.equal(label(20.5 * HOUR), "nog 3 u");
  assert.equal(label(23 * HOUR), "nog 1 u");
  assert.equal(label(23 * HOUR + MIN), "nog 59 min");
  assert.equal(label(24 * HOUR - 1), "nog 1 min");
  assert.equal(label(24 * HOUR), "Venster gesloten");
  assert.equal(label(80 * HOUR, { channel: "messenger" }), "Venster gesloten");
  assert.equal(replyDeadline(conv(0, { lastInboundAt: null }), now).state, "closed");
  assert.match(replyDeadline(conv(20.5 * HOUR), now).title, /nog 3 uur antwoorden/);
});

test("reply time: not for answered, handled or e-mail conversations", () => {
  for (const over of [{ lastDirection: "outbound" }, { status: "resolved" }, { channel: "gmail" }])
    for (const ago of [20 * HOUR, 30 * HOUR]) assert.equal(replyDeadline(conv(ago, over), now), null);
});

// ------------------------------------------------------------- test mode data

test("demo: every channel has a conversation, no Gmail, own account names", () => {
  const threads = demoThreads(), list = threads.map((t) => t.conversation);
  assert.deepEqual([...new Set(list.map((c) => c.channel))].sort(), ["instagram", "messenger"]);
  assert.equal(list.find((c) => c.contact.name === "Mark Jansen").channel, "messenger");
  const peter = list.find((c) => c.contact.name === "Peter Smit");
  assert.equal(peter.channel, "instagram");
  assert.equal(peter.contact.handle, "@petersmit");
  for (const c of list) {
    assert.doesNotMatch(c.contact.handle, /^(facebook|instagram)$/i);
    if (c.channel === "instagram") assert.match(c.contact.handle, /^@[\w.]+$/);
  }
});

test("demo: one example with little time left, one with a closed window, and something to answer", () => {
  const list = demoThreads().map((t) => t.conversation);
  const states = list.map((c) => replyDeadline(c)?.state).filter(Boolean).sort();
  assert.deepEqual(states, ["closed", "soon"]);
  const closed = list.find((c) => replyDeadline(c)?.state === "closed");
  assert.equal(windowState(closed.channel, closed.lastInboundAt).open, false);
  assert.equal(list.filter(needsReply).length, 3);
});

test("demo: no texts that go out of date", () => {
  const months = /\b(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)\b|\b20\d\d\b/i;
  for (const t of demoThreads()) for (const m of t.messages) assert.doesNotMatch(m.body, months);
});

test("demo: a fixed example answer and summary for every conversation, without made-up facts", () => {
  for (const { conversation, messages } of demoThreads()) {
    const said = messages.map((m) => m.body).join(" ");
    for (const kind of ["reply", "summary"]) {
      const text = demoText(conversation.id, kind);
      assert.ok(text, conversation.id + " " + kind);
      assert.doesNotMatch(text, /\bAI\b/);
      // Every number in the text comes from the conversation (or the 24-hour rule).
      for (const n of text.match(/\d+(:\d+)?/g) || []) assert.ok(said.includes(n) || n === "24", `${conversation.id}: ${n}`);
    }
    // Whether something is possible is not for Mafix to say.
    if (needsReply(conversation)) assert.ok(demoText(conversation.id, "reply").includes(FILL_IN), conversation.id);
  }
  assert.match(demoText("demo-2", "reply"), /vegan kan: \[zelf invullen\]/);
  assert.equal(demoText("unknown", "reply"), null);
});

test("the Inbox layout follows its own width and gives the conversation 480 px", () => {
  const css = fs.readFileSync("src/app/inbox.css", "utf8");
  assert.match(css, /container-type: inline-size|container: \w+ \/ inline-size/);
  assert.match(css, /minmax\(480px, 1fr\)/);
  // Only the "Nieuwe e-mail" window (640) looks at the browser window; the
  // columns never do. The phone frame is in mobile-pages.css.
  const windowRules = [...css.matchAll(/@media \((?:min|max)-width: ?([\d.]+)px\)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(windowRules)].sort(), ["640"]);
});
