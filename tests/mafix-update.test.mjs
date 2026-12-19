import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server.js";
import { serverLoader } from "./helpers/server-loader.mjs";
import { buildImagePrompt } from "../src/lib/image-prompt.ts";
import { DEFAULT_LAYOUT, normalizeLayout } from "../src/lib/dashboard-layout.ts";

test("eerste Google-login houdt de callback op dezelfde host", async () => {
  let redirectTo = "";
  const db = { auth: { signInWithOAuth: async ({ options }) => {
    redirectTo = options.redirectTo;
    return { data: { url: "https://accounts.google.test/start" }, error: null };
  } } };
  const { POST } = serverLoader({
    "@/lib/server/supabase": { authClient: async () => db, appUrl: () => "https://mafix.nl" },
    "@/lib/server/access": { sameOrigin: () => {}, failure: (e) => Response.json({ error: e.message }, { status: e.status || 500 }), HttpError: class extends Error {} },
    "@/lib/server/auth-limit": { authLimit: async () => {} },
    "@/lib/server/email": { sendTemplate: async () => {} },
  })("src/app/api/auth/[action]/route.ts");
  const response = await POST(new Request("https://mafix.nl/api/auth/google", { method: "POST", body: "{}" }), { params: Promise.resolve({ action: "google" }) });
  assert.equal(response.status, 200);
  assert.equal(redirectTo, "https://mafix.nl/auth/callback");
  assert.equal((await response.json()).redirect, "https://accounts.google.test/start");
  const { GET } = serverLoader({ "@/lib/server/supabase": { authClient: async () => ({ auth: { exchangeCodeForSession: async () => ({ error: null }) } }) } })("src/app/auth/callback/route.ts");
  assert.equal((await GET(new Request("https://mafix.nl/auth/callback?code=once"))).headers.get("location"), "https://mafix.nl/dashboard");
});

test("oud domein gaat naar mafix.nl, callback gaat direct naar codewisseling", async () => {
  const original = process.env.APP_URL;
  process.env.APP_URL = "https://mafix.nl";
  try {
    const { proxy } = serverLoader({})("src/proxy.ts");
    const old = await proxy(new NextRequest("https://mavix.webbo-solutions.nl/pricing?from=old", { headers: { host: "mavix.webbo-solutions.nl" } }));
    assert.equal(old.status, 308);
    assert.equal(old.headers.get("location"), "https://mafix.nl/pricing?from=old");
    const callback = await proxy(new NextRequest("https://mafix.nl/auth/callback?code=once", { headers: { host: "mafix.nl" } }));
    assert.equal(callback.status, 200);
  } finally {
    if (original === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = original;
  }
});

test("dashboardvoorkeur wordt per gebruiker opgeslagen en teruggelezen", async () => {
  const user = { id: "alice", user_metadata: {} };
  const db = { auth: { updateUser: async ({ data }) => { Object.assign(user.user_metadata, data); return { error: null }; } } };
  const { GET, PUT } = serverLoader({
    "@/lib/server/access": {
      identity: async () => ({ user, db }),
      limited: async () => {}, sameOrigin: () => {},
      failure: (e) => Response.json({ error: e.message }, { status: e.status || 500 }),
      HttpError: class extends Error {},
    },
  })("src/app/api/dashboard/preferences/route.ts");
  assert.equal((await (await GET()).json()).layout, null);
  const layout = { order: ["planning", ...DEFAULT_LAYOUT.order.filter((id) => id !== "planning")], hidden: ["agent"] };
  const response = await PUT(new Request("https://mafix.nl/api/dashboard/preferences", { method: "PUT", body: JSON.stringify({ layout }) }));
  assert.equal(response.status, 200);
  assert.deepEqual((await (await GET()).json()).layout, layout);
});

test("dashboardindeling repareert ongeldige of verouderde opgeslagen voorkeuren", () => {
  assert.deepEqual(normalizeLayout({ order: ["planning", "planning", "old"], hidden: ["agent", "old"] }), {
    order: ["planning", ...DEFAULT_LAYOUT.order.filter((id) => id !== "planning")],
    hidden: ["agent"],
  });
});

test("beeldprompt gebruikt alleen bewezen relevante productgegevens", () => {
  const base = { brief: "Maak een foto van de rode tas", mode: "generate", format: "square" };
  assert.match(buildImagePrompt({ ...base, productContext: "Rode tas: handgemaakt leer" }), /handgemaakt leer/);
  assert.doesNotMatch(buildImagePrompt(base), /Verified product details/);
});
