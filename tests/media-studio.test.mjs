import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import fs from "node:fs";
import { serverLoader } from "./helpers/server-loader.mjs";
import { mediaDb, SETTINGS_ROW } from "./helpers/media-db.mjs";
import { creditsFor, chargeFor, creditLevel, settingsError, videoEstimate, voiceEstimate, DEFAULT_MEDIA_SETTINGS } from "../src/lib/media-pricing.ts";
import { videoInputError, VIDEO_MODELS } from "../src/lib/media-models.ts";

// Video and Voice Studio with every provider mocked: no network, no costs.
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const WS = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const ctx = { workspaceId: WS, userId: "33333333-3333-4333-8333-333333333333" };
const S = { ...DEFAULT_MEDIA_SETTINGS, enabled: true, dailyCreditLimit: 0, globalMonthlyBudgetUsd: 1000, maxActiveJobs: 20 };

function setup({ settings = {}, hfConfigured = true, noSettings = false } = {}) {
  const tables = { media_settings: noSettings ? [] : [{ ...SETTINGS_ROW, ...settings }] };
  const db = mediaDb(tables);
  const access = { HttpError };
  const realHf = serverLoader({ "./access": access })("src/lib/server/higgsfield.ts");
  const realEl = serverLoader({ "./access": access })("src/lib/server/elevenlabs.ts");
  const hf = { estimates: [0.35], status: { status: "queued" }, submits: [], cancels: [], deletes: [], cancelOk: true, submitResult: null, submitThrows: false, uploads: 0 };
  const el = { result: null, calls: 0 };
  const lib = { stored: [], storeError: null, readError: null };
  const mocks = {
    "./supabase": { adminClient: () => db, appUrl: () => "http://localhost:3000" },
    "./access": access,
    "./plan": { workspacePlan: async () => ({ state: "paid", planId: "starter", period: { start: new Date(Date.UTC(2026, 11, 1)), end: new Date(Date.UTC(2027, 0, 1)) } }) },
    "./higgsfield": {
      ...realHf,
      higgsfieldConfigured: () => hfConfigured,
      estimateUsd: async () => ({ usd: hf.estimates.length > 1 ? hf.estimates.shift() : hf.estimates[0] }),
      submitVideo: async (path, body, key) => {
        hf.submits.push({ path, body, key });
        if (hf.submitThrows) throw new Error("network down");
        return hf.submitResult || { ok: true, requestId: "req-" + hf.submits.length };
      },
      videoStatus: async () => hf.status,
      cancelVideo: async (id) => (hf.cancels.push(id), hf.cancelOk),
      deleteRequest: async (id) => (hf.deletes.push(id), true),
      uploadReference: async () => (hf.uploads++, "https://cdn.example.com/ref-" + hf.uploads),
    },
    "./elevenlabs": {
      ...realEl,
      elevenConfigured: () => true,
      synthesize: async () => (el.calls++, el.result || { ok: true, data: Buffer.alloc(2048, 1) }),
    },
    "./media-download": { downloadMedia: async () => ({ data: Buffer.alloc(4096, 2), mime: "video/mp4" }) },
    "./library": {
      previewUrl: async (_ws, id) => "https://signed.example.com/" + id,
      readLibraryFile: async (_ws, id, accept) => {
        if (lib.readError) throw lib.readError;
        return { data: Buffer.alloc(100), mime: accept[0], name: id };
      },
      storeGenerated: async (c, bytes, o) => {
        if (lib.storeError) throw lib.storeError;
        const id = crypto.randomUUID();
        lib.stored.push({ id, workspace: c.workspaceId, kind: o.kind, size: bytes.length });
        return id;
      },
    },
  };
  const load = serverLoader(mocks);
  const jobs = load("src/lib/server/media-jobs.ts");
  const credits = load("src/lib/server/media-credits.ts");
  const balance = (ws = WS) => tables.media_credit_accounts.find((a) => a.workspace_id === ws)?.balance;
  const jobRow = (id) => tables.media_jobs.find((j) => j.id === id);
  return { tables, db, jobs, credits, hf, el, lib, balance, jobRow, mocks };
}
const video = (o = {}) => ({ model: "kling-2.5-turbo-t2v", prompt: "Een barista schenkt koffie in de ochtendzon", duration: 5, ...o });
const voice = (o = {}) => ({ text: "Welkom bij ons restaurant. ".repeat(40).slice(0, 1000), voiceId: "JBFqnCBsd6RMkjVDRZzb", model: "eleven_multilingual_v2", language: "nl", ...o });
const rejects = async (p, status, re) => {
  await assert.rejects(p, (e) => {
    assert.equal(e.status, status, e.message);
    if (re) assert.match(e.message, re);
    return true;
  });
};

test("pricing: credits from provider price, margin and exchange rate; never final", () => {
  assert.equal(creditsFor(0.35, S), Math.ceil((0.35 * 0.93 * 1.25) / 0.05)); // 9
  assert.equal(creditsFor(0, S), 0);
  assert.equal(creditsFor(0.0001, S), 1);
  const e = videoEstimate(video(), 0.35, S);
  assert.deepEqual([e.credits, e.reserveCredits, e.basis, e.final, e.currency], [9, 9, "provider_estimate", false, "USD"]);
  const ceil = videoEstimate(video(), null, S);
  assert.equal(ceil.basis, "ceiling");
  assert.equal(ceil.maxUsd, 5 * S.unknownUsdPerSecond);
  assert.equal(videoEstimate({ model: "seedance-2.0-t2v", prompt: "Een rustige zee", duration: 5, resolution: "720p", aspectRatio: "9:16", audio: true }, null, S), null, "unknown price + provider-validated settings: no start");
  const v = voiceEstimate("eleven_multilingual_v2", 1000, S);
  assert.deepEqual([v.usd, v.credits, v.basis], [0.08, 2, "price_table"]);
  assert.equal(voiceEstimate("eleven_flash_v2_5", 1000, S).usd, 0.04);
  assert.equal(chargeFor(5, 9, S), 9, "never more than reserved");
  assert.equal(chargeFor(0.1, 9, S), 3);
  assert.equal(chargeFor(null, 9, S), 9);
  assert.deepEqual([creditLevel(150, 150), creditLevel(30, 150), creditLevel(0, 150)], ["ok", "warn", "empty"]);
  assert.equal(settingsError(DEFAULT_MEDIA_SETTINGS), null);
  assert.match(settingsError({ ...DEFAULT_MEDIA_SETTINGS, safetyMargin: 0.5 }), /marge/i);
  assert.match(settingsError({ ...DEFAULT_MEDIA_SETTINGS, planCredits: { starter: -1, growth: 1, autopilot: 1 } }), /plan/i);
});

test("models: only documented settings pass", () => {
  assert.equal(videoInputError(video()), null);
  assert.match(videoInputError(video({ duration: 7 })), /5 of 10/);
  assert.match(videoInputError(video({ aspectRatio: "9:16" })), /formaat/);
  assert.match(videoInputError(video({ audio: true })), /geluid/);
  assert.match(videoInputError({ model: "kling-2.5-turbo-i2v", prompt: "Laat de taart draaien", duration: 5 }), /foto/);
  assert.match(videoInputError({ model: "genjutsu-motion-transfer", prompt: "", resolution: "720p", imageFileIds: Array(9).fill(WS), videoFileId: WS }), /1 tot 8/);
  assert.match(videoInputError({ model: "made-up-model", prompt: "x x x" }), /ondersteund/);
  assert.ok(VIDEO_MODELS.every((m) => m.provider === "higgsfield" && m.path.split("/").length >= 3));
});

test("video: estimate, reserve, start, complete, store in the library, settle", async () => {
  const t = setup();
  const job = await t.jobs.startVideo(ctx, video(), "click-0000001");
  assert.equal(t.hf.submits.length, 1);
  assert.match(t.hf.submits[0].key, /^[a-f0-9]{64}$/, "provider key is scoped to the workspace");
  assert.deepEqual(t.hf.submits[0].body, { prompt: video().prompt, duration: 5 });
  assert.equal(job.provider_request_id, "req-1");
  assert.equal(t.balance(), 141, "150 granted, 9 reserved");
  t.hf.status = { status: "in_progress" };
  t.jobRow(job.id).next_poll_at = null;
  assert.equal((await t.jobs.readJob(WS, job.id)).status, "processing");
  t.hf.status = { status: "completed", videoUrl: "https://cdn.example.com/out.mp4" };
  t.jobRow(job.id).next_poll_at = null;
  const done = await t.jobs.readJob(WS, job.id);
  assert.equal(done.status, "completed");
  assert.equal(done.chargedCredits, 9);
  assert.match(done.url, /^https:\/\/signed\.example\.com\//);
  assert.equal(t.lib.stored.length, 1);
  assert.equal(t.lib.stored[0].kind, "video");
  assert.equal(t.balance(), 141);
  assert.deepEqual(t.tables.media_credit_ledger.map((l) => l.kind), ["grant", "reserve"]);
  // Settled once: another check changes nothing.
  t.jobRow(job.id).next_poll_at = null;
  await t.jobs.advanceVideo(t.jobRow(job.id));
  assert.equal(t.lib.stored.length, 1);
  assert.equal(t.balance(), 141);
  assert.equal(done.settings.request, undefined, "provider request is not exposed");
  assert.equal("providerRequestId" in done, false);
});

test("video: an unknown or increased price blocks submission before reserve", async () => {
  const t = setup();
  t.hf.estimates = [null, 0.35];
  await rejects(t.jobs.startVideo(ctx, video(), "click-0000002"), 503, /prijs/);
  await rejects(t.jobs.startVideo(ctx, video(), "click-0000004", undefined, 8), 409, /gestegen/);
  assert.equal(t.hf.submits.length, 0);
  assert.equal(t.balance(), 150);
});

test("video: a model only the provider can validate does not start without a price", async () => {
  const t = setup();
  t.hf.estimates = [null];
  await rejects(t.jobs.startVideo(ctx, { model: "seedance-2.0-t2v", prompt: "Een rustige zee bij zonsondergang", duration: 5, resolution: "720p", aspectRatio: "9:16", audio: false }, "click-0000003"), 503, /prijs/);
  assert.equal(t.hf.submits.length, 0);
  assert.equal(t.balance(), 150);
  assert.equal(t.tables.media_jobs[0].status, "failed");
});

test("credits: not enough credits refuses before the provider is called", async () => {
  const t = setup({ settings: { plan_credits: { starter: 5, growth: 400, autopilot: 1000 } } });
  await rejects(t.jobs.startVideo(ctx, video(), "click-0000004"), 402, /credits zijn op/);
  assert.equal(t.hf.submits.length, 0);
  assert.equal(t.balance(), 5);
  assert.equal(t.tables.media_jobs[0].status, "failed");
  assert.equal(t.tables.media_jobs[0].charged_credits, 0);
});

test("credits: the same click (idempotency key) never starts or reserves twice", async () => {
  const t = setup();
  const [a, b] = await Promise.all([t.jobs.startVideo(ctx, video(), "click-0000005"), t.jobs.startVideo(ctx, video(), "click-0000005")]);
  const c = await t.jobs.startVideo(ctx, video(), "click-0000005");
  assert.equal(a.id, b.id);
  assert.equal(a.id, c.id);
  assert.equal(t.hf.submits.length, 1);
  assert.equal(t.tables.media_credit_ledger.filter((l) => l.kind === "reserve").length, 1);
  assert.equal(t.balance(), 141);
});

test("credits: parallel requests never spend the same credits or go below zero", async () => {
  const t = setup({ settings: { plan_credits: { starter: 30, growth: 400, autopilot: 1000 } } });
  const results = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => t.jobs.startVideo(ctx, video(), "click-par-" + i)));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 3);
  assert.ok(results.filter((r) => r.status === "rejected").every((r) => r.reason.status === 402));
  assert.equal(t.balance(), 3);
  assert.equal(t.hf.submits.length, 3);
  assert.ok(t.tables.media_credit_ledger.every((l) => l.balance_after >= 0));
});

test("credits: daily limit, global budget and concurrent jobs", async () => {
  let t = setup({ settings: { daily_credit_limit: 10 } });
  await t.jobs.startVideo(ctx, video(), "click-day-01");
  await rejects(t.jobs.startVideo(ctx, video(), "click-day-02"), 429, /daglimiet/);
  t = setup({ settings: { global_monthly_budget_usd: 0.5 } });
  await t.jobs.startVideo(ctx, video(), "click-glob-1");
  await rejects(t.jobs.startVideo(ctx, video(), "click-glob-2"), 503, /maandbudget/);
  assert.equal(t.balance(), 141, "refused request costs nothing");
  t = setup({ settings: { max_active_jobs: 1 } });
  await t.jobs.startVideo(ctx, video(), "click-act-01");
  await rejects(t.jobs.startVideo(ctx, video(), "click-act-02"), 429, /tegelijk/);
});

test("failures: explicit refusal refunds, ambiguous submission retains the reservation", async () => {
  let t = setup();
  t.hf.submitResult = { ok: false, status: 422, message: "De videoprovider weigert deze instellingen." };
  await rejects(t.jobs.startVideo(ctx, video(), "click-fail-1"), 422, /teruggezet/);
  assert.equal(t.balance(), 150);
  assert.deepEqual(t.tables.media_credit_ledger.map((l) => l.kind), ["grant", "reserve", "refund"]);

  t = setup();
  const job = await t.jobs.startVideo(ctx, video(), "click-fail-2");
  t.hf.status = { status: "nsfw" };
  t.jobRow(job.id).next_poll_at = null;
  const blocked = await t.jobs.readJob(WS, job.id);
  assert.equal(blocked.status, "failed");
  assert.match(blocked.error, /inhoudsfilter/);
  assert.equal(t.balance(), 150);

  t = setup();
  t.hf.submitThrows = true;
  const ambiguous = await t.jobs.startVideo(ctx, video(), "click-fail-3");
  assert.equal(ambiguous.status, "processing");
  assert.equal((await t.jobs.startVideo(ctx, video(), "click-fail-3")).id, ambiguous.id);
  assert.equal(t.hf.submits.length, 1);
  const stuck = t.tables.media_jobs[0];
  assert.equal(stuck.reserved_credits, 9);
  assert.equal(t.balance(), 141);
  stuck.created_at = new Date(Date.now() - 21 * 60_000).toISOString();
  stuck.next_poll_at = null;
  await t.jobs.advanceDueJobs();
  assert.equal(stuck.status, "processing");
  assert.match(stuck.error, /niet bevestigd/);
  assert.equal(t.balance(), 141);
});

test("timeouts: an unconfirmed terminal state retains exposure and schedules recovery", async () => {
  const t = setup();
  const job = await t.jobs.startVideo(ctx, video(), "click-time-1");
  t.hf.status = { status: "in_progress" };
  Object.assign(t.jobRow(job.id), { created_at: new Date(Date.now() - 7 * 3600_000).toISOString(), next_poll_at: null });
  await t.jobs.advanceVideo(t.jobRow(job.id));
  assert.equal(t.jobRow(job.id).status, "processing");
  assert.deepEqual(t.hf.cancels, []);
  assert.equal(t.balance(), 141);
  assert.ok(Date.parse(t.jobRow(job.id).next_poll_at) > Date.now());
});

test("cancel: only before the provider starts; credits go back", async () => {
  const t = setup();
  const job = await t.jobs.startVideo(ctx, video(), "click-cncl-1");
  t.hf.cancelOk = false;
  await rejects(t.jobs.cancelJob(ctx, job.id), 409, /niet meer worden gestopt/);
  assert.equal(t.balance(), 141);
  t.hf.cancelOk = true;
  const c = await t.jobs.cancelJob(ctx, job.id);
  assert.equal(c.status, "cancelled");
  assert.equal(t.balance(), 150);
  await rejects(t.jobs.cancelJob(ctx, job.id), 409);
});

test("uploads: a rejected reference file fails the job without reserving", async () => {
  const t = setup();
  t.lib.readError = new HttpError(415, "Dit bestandstype kan hier niet worden gebruikt.");
  await rejects(t.jobs.startVideo(ctx, { model: "genjutsu-motion-transfer", prompt: "", resolution: "720p", imageFileIds: [WS], videoFileId: OTHER }, "click-upl-01"), 415);
  assert.equal(t.tables.media_credit_ledger.filter((l) => l.kind === "reserve").length, 0);
  assert.equal(t.tables.media_jobs[0].status, "failed");
  assert.equal(t.hf.submits.length, 0);
  // Unknown fields from the browser never reach the provider.
  const clean = t.jobs.cleanVideoInput({ ...video(), request: { evil: 1 }, webhook: "https://evil.example", imageFileIds: "x" });
  assert.deepEqual(Object.keys(clean).sort(), ["duration", "model", "prompt"]);
});

test("tenant isolation: another workspace cannot read, cancel or list a job", async () => {
  const t = setup();
  const job = await t.jobs.startVideo(ctx, video(), "click-iso-01");
  await rejects(t.jobs.readJob(OTHER, job.id), 404);
  await rejects(t.jobs.cancelJob({ workspaceId: OTHER, userId: ctx.userId }, job.id), 404);
  assert.deepEqual(await t.jobs.listJobs(OTHER), []);
  assert.equal((await t.jobs.listJobs(WS)).length, 1);
  assert.equal(t.balance(OTHER), undefined);
});

test("not set up: missing key, switched off or migration missing gives a clear 503", async () => {
  await rejects(setup({ hfConfigured: false }).jobs.startVideo(ctx, video(), "click-key-01"), 503, /sleutel/);
  await rejects(setup({ settings: { enabled: false } }).jobs.startVideo(ctx, video(), "click-off-01"), 503, /staan nog uit/);
  const t = setup({ noSettings: true });
  await rejects(t.jobs.startVideo(ctx, video(), "click-mig-01"), 503, /database-update/);
  assert.equal(t.tables.media_jobs.length, 0);
  const status = await t.credits.creditStatus(WS);
  assert.equal(status.ready, false);
});

test("voice: text to speech is charged by characters and stored as MP3", async () => {
  const t = setup();
  const job = await t.jobs.createVoice(ctx, voice(), "voice-000001");
  assert.equal(job.status, "completed");
  assert.equal(job.charged_credits, 2);
  assert.equal(t.balance(), 148);
  assert.equal(t.lib.stored[0].kind, "audio");
  const again = await t.jobs.createVoice(ctx, voice(), "voice-000001");
  assert.equal(again.id, job.id);
  assert.equal(t.el.calls, 1, "duplicate click: one provider call");
  await rejects(t.jobs.createVoice(ctx, voice({ text: "x".repeat(5001) }), "voice-000002"), 400, /5\.000/);
  await rejects(t.jobs.createVoice(ctx, voice({ voiceId: "../../etc" }), "voice-000003"), 400, /stem/);
});

test("voice: provider failure and storage failure refund; the real cost stays visible to admins", async () => {
  let t = setup();
  t.el.result = { ok: false, status: 402, message: "Het tegoed van Mafix bij de stemprovider is op." };
  await rejects(t.jobs.createVoice(ctx, voice(), "voice-fail-1"), 503, /teruggezet/);
  assert.equal(t.balance(), 150);
  t = setup();
  t.lib.storeError = new HttpError(413, "Er is niet genoeg opslag beschikbaar in je Bibliotheek.");
  await rejects(t.jobs.createVoice(ctx, voice(), "voice-fail-2"), 413);
  const row = t.tables.media_jobs[0];
  assert.deepEqual([row.status, row.charged_credits, Number(row.actual_usd)], ["failed", 0, 0.08]);
  assert.equal(t.balance(), 150);
});

test("grant: monthly credits once per period; unused credits expire; admin adjustments never go negative", async () => {
  const t = setup();
  const s = await t.credits.mediaSettings();
  await t.credits.ensureGrant(WS, s);
  await t.credits.ensureGrant(WS, s);
  assert.equal(t.tables.media_credit_ledger.filter((l) => l.kind === "grant").length, 1);
  await t.db.rpc("media_grant", { p_workspace: WS, p_period: "2027-01-01", p_amount: 150 });
  assert.deepEqual(t.tables.media_credit_ledger.map((l) => l.kind), ["grant", "expire", "grant"]);
  await rejects(t.credits.adjustCredits({ workspaceId: WS, amount: -1000, note: "test", actor: ctx.userId }), 400, /onder nul/);
  assert.equal(await t.credits.adjustCredits({ workspaceId: WS, amount: 25, note: "Goodwill", actor: ctx.userId }), 175);
  const st = await t.credits.creditStatus(WS);
  assert.equal(st.ready, true);
});

function signed(secret, body, { id = "msg_" + randomBytes(4).toString("hex"), ts = Math.floor(Date.now() / 1000) } = {}) {
  const sig = createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`${id}.${ts}.${body}`).digest("base64");
  return { id, timestamp: String(ts), signature: "v1," + sig };
}

test("webhooks: Standard Webhooks signature, freshness and tampering", () => {
  const { verifyWebhook } = serverLoader({ "./access": { HttpError } })("src/lib/server/higgsfield.ts");
  const secret = "whsec_" + randomBytes(24).toString("base64");
  const body = JSON.stringify({ request_id: "req-1", status: "completed" });
  const h = signed(secret, body);
  assert.equal(verifyWebhook(body, h, secret), true);
  assert.equal(verifyWebhook(body, { ...h, signature: "v1,bad v1," + h.signature.slice(3) }, secret), true, "one of several signatures");
  assert.equal(verifyWebhook(body + " ", h, secret), false, "tampered body");
  assert.equal(verifyWebhook(body, h, "whsec_" + randomBytes(24).toString("base64")), false, "other secret");
  assert.equal(verifyWebhook(body, signed(secret, body, { ts: Math.floor(Date.now() / 1000) - 600 }), secret), false, "too old");
  assert.equal(verifyWebhook(body, { ...h, signature: null }, secret), false);
});

test("webhooks: route verifies, processes once and checks the status API", async () => {
  const t = setup();
  const secret = "whsec_" + randomBytes(24).toString("base64");
  process.env.HF_WEBHOOK_SECRET = secret;
  const queue = [];
  const route = serverLoader({
    ...t.mocks,
    "next/server": { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) }, after: (fn) => queue.push(fn) },
    "@/lib/server/supabase": t.mocks["./supabase"],
    "@/lib/server/higgsfield": serverLoader({ "./access": { HttpError } })("src/lib/server/higgsfield.ts"),
    "@/lib/server/media-jobs": t.jobs,
  })("src/app/api/media/webhooks/higgsfield/route.ts");
  const job = await t.jobs.startVideo(ctx, video(), "click-hook-1");
  t.hf.status = { status: "completed", videoUrl: "https://cdn.example.com/out.mp4" };
  const body = JSON.stringify({ request_id: "req-1", status: "completed", payload: { video: { url: "https://attacker.example/x.mp4" } } });
  const h = signed(secret, body);
  const req = (headers) => new Request("https://mafix.test/api/media/webhooks/higgsfield", { method: "POST", body, headers: { "webhook-id": headers.id, "webhook-timestamp": headers.timestamp, "webhook-signature": headers.signature || "" } });
  assert.equal((await route.POST(req({ ...h, signature: "v1,AAAA" }))).status, 401);
  assert.equal((await route.POST(req(h))).status, 200);
  await Promise.all(queue.map((fn) => fn()));
  assert.equal(t.jobRow(job.id).status, "queued", "webhook does not clear a poll slot held by another worker");
  t.jobRow(job.id).next_poll_at = null;
  await t.jobs.advanceDueJobs();
  assert.equal(t.jobRow(job.id).status, "completed");
  const dup = await route.POST(req(h));
  assert.equal(dup.body.duplicate, true);
  assert.equal(t.lib.stored.length, 1);
  delete process.env.HF_WEBHOOK_SECRET;
});

test("downloads: only public https provider URLs", async () => {
  const { checkMediaUrl, downloadMedia } = serverLoader({ "./access": { HttpError } })("src/lib/server/media-download.ts");
  assert.throws(() => checkMediaUrl("http://cdn.example.com/v.mp4"), /onveilig/);
  assert.throws(() => checkMediaUrl("https://user:pw@cdn.example.com/v.mp4"), /onveilig/);
  assert.throws(() => checkMediaUrl("https://cdn.example.com:8443/v.mp4"), /onveilig/);
  assert.throws(() => checkMediaUrl("not a url"), /ongeldig/);
  assert.equal(checkMediaUrl("https://cdn.example.com/v.mp4").hostname, "cdn.example.com");
  for (const url of ["https://127.0.0.1/v.mp4", "https://169.254.169.254/latest", "https://[::1]/v.mp4", "https://10.0.0.5/v.mp4", "https://localhost/v.mp4"])
    await assert.rejects(downloadMedia(url, { maxBytes: 1000, accept: /^video\// }), /niet bereikbaar/, url);
});

test("security: provider keys stay on the server and the studio never sees provider details", async () => {
  const fs = await import("node:fs");
  const client = ["src/lib/media-models.ts", "src/lib/media-pricing.ts"].map((f) => fs.readFileSync(f, "utf8")).join("\n");
  assert.doesNotMatch(client, /process\.env/);
  for (const f of ["src/lib/server/higgsfield.ts", "src/lib/server/elevenlabs.ts", "src/lib/server/media-jobs.ts", "src/lib/server/media-credits.ts"]) assert.match(fs.readFileSync(f, "utf8"), /^import "server-only";/, f);
  const sql = fs.readFileSync("supabase/migrations/20261211090000_media_credits.sql", "utf8");
  for (const fn of ["media_grant", "media_reserve", "media_settle", "media_adjust"]) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn}\\(`), fn);
    assert.match(sql, new RegExp(`grant execute on function public\\.${fn}\\([^)]*\\) to service_role;`), fn);
  }
  assert.match(sql, /balance integer not null default 0 check \(balance >= 0\)/);
  assert.match(sql, /for update/);
  assert.match(sql, /pg_advisory_xact_lock/);
  assert.match(sql, /unique \(workspace_id, idempotency_key\)/);
});

test("admin overview: costs per provider, model and customer from registered jobs only", () => {
  const { overview, monthlyRevenue } = serverLoader({ "./supabase": {}, "./access": { HttpError }, "./media-credits": {} })("src/lib/server/media-admin.ts");
  const now = new Date("2026-12-15T12:00:00Z");
  const job = (o) => ({ id: crypto.randomUUID(), workspace_id: WS, kind: "video", provider: "higgsfield", model: "kling-2.5-turbo-t2v", status: "completed", reserved_credits: 9, charged_credits: 9, actual_usd: 0.35, estimate_usd: 0.35, max_usd: 0.35, error: null, created_at: "2026-12-14T10:00:00Z", ...o });
  const jobs = [
    job(),
    job({ provider: "elevenlabs", kind: "voice", model: "eleven_multilingual_v2", charged_credits: 2, actual_usd: 0.08 }),
    job({ status: "failed", charged_credits: 0, actual_usd: 0, error: "Provider error" }),
    job({ status: "processing", charged_credits: null, actual_usd: null, created_at: "2026-12-15T11:00:00Z" }),
    job({ workspace_id: OTHER, actual_usd: 20, charged_credits: 400 }),
  ];
  const r = overview({
    jobs,
    workspaces: [{ id: WS, name: "Bakkerij" }, { id: OTHER, name: "Café" }],
    subs: [{ workspace_id: WS, plan: "starter", status: "active", billing_interval: "month", current_period_end: "2027-01-01" }],
    textCostMicroUsd: new Map([[WS, 120000]]),
    settings: S,
    now,
  });
  assert.equal(r.totals.revenueEur, 59);
  assert.equal(r.totals.mediaUsd, 20.43);
  assert.equal(r.totals.failed, 1);
  assert.deepEqual(r.open, { count: 1, credits: 9, maxUsd: 0.35, oldest: "2026-12-15T11:00:00Z" });
  assert.deepEqual(r.providers.find((p) => p.provider === "elevenlabs"), { provider: "elevenlabs", usd: 0.08, jobs: 1 });
  const cafe = r.customers.find((c) => c.name === "Café");
  assert.ok(cafe.warnings.some((w) => /zonder betaald abonnement/.test(w)));
  const bakery = r.customers.find((c) => c.name === "Bakkerij");
  assert.equal(bakery.revenueEur, 59);
  assert.equal(bakery.contributionEur, Math.round((59 - (0.43 + 0.12) * S.eurPerUsd) * 100) / 100);
  assert.equal(r.days.length, 30);
  assert.equal(monthlyRevenue({ id: WS, name: "x" }, { workspace_id: WS, plan: "growth", status: "active", billing_interval: "year", current_period_end: null }), Math.round(99 * 0.9 * 100) / 100);
  assert.equal(monthlyRevenue({ id: WS, name: "x" }, { workspace_id: WS, plan: "growth", status: "canceled", billing_interval: "month", current_period_end: null }), 0);
});

test("merge: FFmpeg runs with fixed arguments, no shell, the video length decides", () => {
  const { mergeArgs, mergeAvailable } = serverLoader({ "./access": { HttpError } })("src/lib/server/media-merge.ts");
  const args = mergeArgs("/tmp/a/video.mp4", "/tmp/a/voice.mp3", "/tmp/a/out.mp4", { keepOriginal: false, voiceVolume: 5 });
  assert.ok(args.includes("-shortest"));
  assert.ok(args.includes("[1:a]volume=2.00,apad[a]"), "volume capped at 2");
  assert.deepEqual(args.slice(-1), ["/tmp/a/out.mp4"]);
  assert.match(mergeArgs("v", "a", "o", { keepOriginal: true, voiceVolume: 1 }).join(" "), /amix=inputs=2:duration=first/);
  const src = fs.readFileSync("src/lib/server/media-merge.ts", "utf8");
  assert.doesNotMatch(src, /shell:\s*true|exec\(/);
  delete process.env.FFMPEG_PATH;
  assert.equal(mergeAvailable(), false);
});

test("Video Studio: Cinema Studio 4.0 sends only documented camera values; other models refuse them", () => {
  const access = { HttpError: class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } } };
  const hf = serverLoader({ "./access": access })("src/lib/server/higgsfield.ts");
  const ok = { model: "cinema-studio-4", prompt: "Een barista schenkt koffie", duration: 5, resolution: "720p", aspectRatio: "9:16", audio: false, cameraMovement: "dolly-in", cameraLens: "anamorphic", pacing: "calm" };
  assert.equal(videoInputError(ok), null);
  assert.deepEqual(hf.providerBody(ok, {}), { prompt: "Een barista schenkt koffie", duration: 5, resolution: "720p", aspect_ratio: "9:16", generate_audio: false, camera_movement: "dolly-in", camera_lens: "anamorphic", pacing: "calm" });
  // Left out = the model chooses; nothing invented.
  const { cameraMovement, cameraLens, pacing, ...plain } = ok;
  assert.ok(!("camera_movement" in hf.providerBody(plain, {})));
  assert.match(videoInputError({ ...ok, cameraMovement: "auto" }), /camerabeweging/);
  assert.match(videoInputError({ ...ok, resolution: "1080p" }), /480p, 720p/);
  assert.match(videoInputError({ model: "kling-2.5-turbo-t2v", prompt: "Een zaak", duration: 5, cameraMovement: "dolly-in" }), /camerabeweging/);
  assert.equal(VIDEO_MODELS.find((m) => m.id === "cinema-studio-4").validatedByEstimate, true, "price and settings checked by Higgsfield first");
});

test("Video Studio: ElevenLabs stays off unless MEDIA_VOICE=on; voice tabs only when the server offers voice", () => {
  const access = { HttpError: class HttpError extends Error {} };
  const saved = { ...process.env };
  try {
    process.env.ELEVENLABS_API_KEY = "fixture-key";
    delete process.env.MEDIA_VOICE;
    assert.equal(serverLoader({ "./access": access })("src/lib/server/elevenlabs.ts").elevenConfigured(), false);
    process.env.MEDIA_VOICE = "on";
    assert.equal(serverLoader({ "./access": access })("src/lib/server/elevenlabs.ts").elevenConfigured(), true);
  } finally {
    process.env = saved;
  }
  const ui = fs.readFileSync("src/components/media/media-studio.tsx", "utf8");
  assert.match(ui, /title="Video Studio"/);
  assert.match(ui, /Powered by Higgsfield/);
  assert.match(ui, /voiceOn \|\| \(k !== "voice" && k !== "combine"\)/);
  const video = fs.readFileSync("src/components/media/video-studio.tsx", "utf8");
  for (const w of ["AI Video Generator", "Image to Video", "AI Video Editor", "AI Commercials", "Cinema Studio", "Social Media Reels"]) assert.ok(video.includes(w), w);
  assert.match(video, /<ConfirmDialog/, "explicit confirmation before a paid generation");
  assert.match(video, /binnenkort/);
});

test("navigation: Video Studio is niet meer bereikbaar via menu of Content Studio", async () => {
  const icon = () => null;
  const path = await import("node:path");
  const nav = serverLoader({ "lucide-react": new Proxy({}, { get: () => icon }), [path.resolve("src/components/mavi.ts")]: { Mavi: icon } })("src/lib/navigation.ts");
  assert.ok(!nav.navigationGroups.flatMap((g) => g.items).some((i) => i.href === "/media"), "no separate sidebar item");
  assert.equal(nav.isActive("/studio", "/mediabibliotheek"), false);
  assert.doesNotMatch(fs.readFileSync("src/app/(app)/studio/page.tsx", "utf8"), /href="\/media"/);
  assert.match(fs.readFileSync("src/app/(app)/media/page.tsx", "utf8"), /redirect\("\/studio"\)/);
});
