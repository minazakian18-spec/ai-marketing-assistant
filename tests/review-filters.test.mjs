import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_QUERY, filterReviews, isSensitiveReview, reviewStats } from "../src/lib/reviews/google.ts";

const now = Date.parse("2026-12-08T12:00:00Z");
const r = (id, rating, comment, days, reply = null) => ({ id, provider: "google", location: "l", reviewer: { name: "Anna " + id, photoUrl: null, anonymous: false }, rating, comment, createTime: new Date(now - days * 86400000).toISOString(), updateTime: "", reply });
const all = [r("a", 1, "Koud eten", 2), r("b", 1, "", 3), r("c", 5, "Top!", 10, { comment: "Dank", updateTime: new Date(now - 9 * 86400000).toISOString() }), r("d", 1, "Slecht", 200), r("e", 4, "Prima", 40)];

test("combined: unanswered + with text + 1 star", () => {
  const out = filterReviews(all, { ...DEFAULT_QUERY, reply: "unanswered", text: "with", stars: 1 }, now);
  assert.deepEqual(out.map((x) => x.id), ["a", "d"]);
});
test("period, search and sort", () => {
  assert.deepEqual(filterReviews(all, { ...DEFAULT_QUERY, period: "30" }, now).map((x) => x.id), ["a", "b", "c"]);
  assert.deepEqual(filterReviews(all, { ...DEFAULT_QUERY, search: "prima" }, now).map((x) => x.id), ["e"]);
  assert.deepEqual(filterReviews(all, { ...DEFAULT_QUERY, sort: "highest" }, now)[0].id, "c");
  assert.equal(filterReviews(all, { ...DEFAULT_QUERY, sort: "oldest" }, now)[0].id, "d");
});
test("stats and sensitive", () => {
  const s = reviewStats(all, now);
  assert.equal(s.total, 5);
  assert.equal(s.unanswered, 4);
  assert.equal(s.unansweredWithText, 3);
  assert.equal(s.replyRate, 20);
  assert.equal(s.medianReplyHours, 24);
  assert.equal(isSensitiveReview({ comment: "Ik ga naar mijn advocaat" }), true);
  assert.equal(isSensitiveReview({ comment: "Lekker gegeten" }), false);
});
