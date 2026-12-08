import { test } from "node:test";
import assert from "node:assert/strict";
import { duplicateDraft, removeDrafts, renameDraft } from "../src/lib/studio.ts";

const ws = () => ({
  posts: [
    { id: "p1", status: "draft", caption: "a", hashtags: "", prompt: "", date: "", createdAt: "2026-01-01", variant: 0 },
    { id: "p2", status: "scheduled", caption: "b", hashtags: "", prompt: "", date: "2026-12-20T10:00", createdAt: "2026-01-01", variant: 0 },
    { id: "p3", status: "published", caption: "c", hashtags: "", prompt: "", date: "", createdAt: "2026-01-01", variant: 0, instagram: { mediaId: "x", publishedAt: "2026-01-02" } },
  ],
  email: { settings: {}, campaigns: [{ id: "e1", status: "draft", title: "Mail", subject: "S", date: "", createdAt: "2026-01-01" }] },
  copies: [{ id: "c1", status: "ready", title: "Tekst", body: "", createdAt: "2026-01-01" }],
});

test("only drafts are removed", () => {
  const out = removeDrafts(ws(), [
    { channel: "instagram", id: "p1" },
    { channel: "instagram", id: "p2" },
    { channel: "instagram", id: "p3" },
    { channel: "email", id: "e1" },
    { channel: "copy", id: "c1" },
  ]);
  assert.deepEqual(out.posts.map((p) => p.id), ["p2", "p3"]);
  assert.equal(out.email.campaigns.length, 0);
  assert.equal(out.copies.length, 1);
});

test("rename and duplicate", () => {
  const r = renameDraft(ws(), { channel: "instagram", id: "p1" }, "  Nieuwe naam ", "now");
  assert.equal(r.posts[0].title, "Nieuwe naam");
  const d = duplicateDraft(ws(), { channel: "instagram", id: "p3" }, "new", "now");
  assert.equal(d.posts[0].id, "new");
  assert.equal(d.posts[0].status, "draft");
  assert.equal(d.posts[0].instagram, undefined);
  assert.equal(d.posts[0].date, "");
});
