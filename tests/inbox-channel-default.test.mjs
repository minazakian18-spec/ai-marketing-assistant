import test from "node:test";
import assert from "node:assert/strict";
import { CHANNEL_ORDER, INBOX_VIEW_KEY, availableFolder, folderToRemember, listUrl, startFolder } from "../src/lib/inbox/channel-default.ts";

const ch = (states) => Object.entries(states).map(([channel, state]) => ({ channel, state }));
// One visit: what was saved, then the channels arrive.
const open = (saved, channels) => availableFolder(startFolder(saved), channels);
const both = ch({ instagram: "connected", messenger: "connected" });

test("a new user starts on Alle berichten, whatever is connected", () => {
  for (const c of [[], both, ch({ instagram: "connected" }), ch({ instagram: "reconnect", messenger: "not_connected" })])
    for (const saved of [null, undefined, ""]) assert.equal(open(saved, c), "all");
});

test("Alle berichten or the chosen channel is remembered", () => {
  for (const choice of ["all", "instagram", "messenger"]) assert.equal(open(folderToRemember(choice), both), choice);
});

test("Ongelezen and Te beantwoorden are not remembered: next time Alle berichten", () => {
  for (const choice of ["unread", "reply"]) {
    assert.equal(folderToRemember(choice), "all");
    // Also when such a value ends up in storage.
    assert.equal(open(choice, both), "all");
    // While it is open the filter stays open.
    assert.equal(availableFolder(choice, []), choice);
  }
});

test("a remembered channel that is no longer connected opens Alle berichten", () => {
  for (const state of ["not_connected", "reconsent", "reconnect", "selection", "error"])
    assert.equal(open("instagram", ch({ instagram: state, messenger: "connected" })), "all");
  assert.equal(open("messenger", []), "all");
});

test("old and unknown choices do not count", () => {
  // The channel-first Inbox always saved a channel under this key.
  assert.notEqual(INBOX_VIEW_KEY, "mafix.inbox.channel");
  for (const saved of ["gmail", "whatsapp", "alle", "constructor"]) assert.equal(open(saved, both), "all");
});

test("Gmail is not one of the channels", () => {
  assert.deepEqual(CHANNEL_ORDER, ["instagram", "messenger"]);
});

test("the address of a tab, over every channel or one", () => {
  assert.equal(listUrl("all", "newest"), "/api/inbox?filter=all&sort=newest");
  assert.equal(listUrl("reply", "oldest", "", null, "instagram"), "/api/inbox?filter=reply&sort=oldest&channel=instagram");
  assert.equal(listUrl("resolved", "newest", "vaas"), "/api/inbox?filter=resolved&sort=newest&q=vaas");
  // Everything of one channel is the same question either way.
  assert.equal(listUrl("messenger", "newest"), listUrl("all", "newest", "", null, "messenger"));
});
