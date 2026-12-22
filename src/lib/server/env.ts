import "server-only";
import { z } from "zod";
import { isSecretSupabaseKey } from "../supabase-config";

// Typed overview of the server configuration. Checked once at start-up
// (src/instrumentation.ts) and by the tests. Reports names and reasons only,
// never a value or a part of one. A missing optional group just leaves that
// feature off; every feature also checks its own variables when used, so
// nothing starts working half-configured.

const secret = (min = 16) => z.string().min(min, "te kort").refine((v) => !/^(changeme|secret|test|example|your[-_])/i.test(v), "is een voorbeeldwaarde");
const key32 = z.string().refine((v) => Buffer.from(v, "base64").length === 32, "moet 32 bytes in base64 zijn");
const https = z.string().refine((v) => { try { return new URL(v).protocol === "https:"; } catch { return false; } }, "moet een https-adres zijn");
const amount = z.string().refine((v) => Number.isFinite(Number(v)) && Number(v) >= 0, "moet een getal zijn");

const SCHEMA = {
  // Without these the app cannot serve signed-in users.
  APP_URL: { required: true, schema: https },
  NEXT_PUBLIC_SUPABASE_URL: { required: true, schema: https },
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: { required: true, schema: z.string().refine((v) => !isSecretSupabaseKey(v), "bevat een geheime sleutel; gebruik de publishable key") },
  SUPABASE_SERVICE_ROLE_KEY: { required: true, schema: secret(30) },
  OAUTH_ENCRYPTION_KEY: { required: true, schema: key32 },
  // Optional: feature by feature.
  OAUTH_ENCRYPTION_KEY_PREVIOUS: { required: false, schema: key32 },
  NEWSLETTER_HMAC_KEY: { required: false, schema: secret(32) },
  CRON_SECRET: { required: false, schema: secret(32) },
  OPENAI_API_KEY: { required: false, schema: secret(20) },
  GOOGLE_CLIENT_ID: { required: false, schema: z.string().min(10, "te kort") },
  GOOGLE_CLIENT_SECRET: { required: false, schema: secret() },
  META_CLIENT_SECRET: { required: false, schema: secret() },
  META_WEBHOOK_VERIFY_TOKEN: { required: false, schema: secret() },
  EMAIL_API_KEY: { required: false, schema: secret() },
  RESEND_WEBHOOK_SECRET: { required: false, schema: secret() },
  STRIPE_SECRET_KEY: { required: false, schema: secret(20) },
  STRIPE_WEBHOOK_SECRET: { required: false, schema: secret() },
  HF_WEBHOOK_SECRET: { required: false, schema: secret() },
  AI_GLOBAL_MONTHLY_BUDGET_USD: { required: false, schema: amount },
  AI_GLOBAL_DAILY_BUDGET_USD: { required: false, schema: amount },
  TRUSTED_PROXY_HOPS: { required: false, schema: z.string().regex(/^[0-5]$/, "moet 0 tot en met 5 zijn") },
} satisfies Record<string, { required: boolean; schema: z.ZodType }>;

/** Variables that may only exist on the server (used by the leak tests and the build scan). */
export const SERVER_ONLY_NAMES = ["SUPABASE_SERVICE_ROLE_KEY", "OAUTH_ENCRYPTION_KEY", "OAUTH_ENCRYPTION_KEY_PREVIOUS", "NEWSLETTER_HMAC_KEY", "CRON_SECRET", "OPENAI_API_KEY", "GOOGLE_CLIENT_SECRET", "GOOGLE_ADS_DEVELOPER_TOKEN", "META_CLIENT_SECRET", "META_WEBHOOK_VERIFY_TOKEN", "INSTAGRAM_APP_SECRET", "EMAIL_API_KEY", "RESEND_WEBHOOK_SECRET", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "HF_API_KEY_SECRET", "HF_WEBHOOK_SECRET", "ELEVENLABS_API_KEY", "TWILIO_AUTH_TOKEN", "PAGESPEED_API_KEY"] as const;

export type EnvProblem = { name: string; level: "error" | "warning"; reason: string };
export function envProblems(env: Record<string, string | undefined> = process.env): EnvProblem[] {
  const problems: EnvProblem[] = [];
  for (const [name, { required, schema }] of Object.entries(SCHEMA)) {
    const value = env[name];
    if (!value) {
      if (required) problems.push({ name, level: "error", reason: "ontbreekt" });
      continue;
    }
    const r = schema.safeParse(value);
    if (!r.success) problems.push({ name, level: required ? "error" : "warning", reason: r.error.issues[0].message });
  }
  // A public variable with the value of a server secret would end up in the browser bundle.
  const secrets = new Set(SERVER_ONLY_NAMES.map((n) => env[n]).filter((v): v is string => !!v && v.length >= 8));
  for (const [name, value] of Object.entries(env)) if (name.startsWith("NEXT_PUBLIC_") && value && (secrets.has(value) || /^(sk_live_|sk-|whsec_|GOCSPX-|sb_secret_)/.test(value))) problems.push({ name, level: "error", reason: "bevat een geheime waarde" });
  return problems;
}
/** Logged once at start-up; a leaking public variable stops the server. */
export function checkEnv() {
  if (process.env.NODE_ENV !== "production") return;
  const problems = envProblems();
  if (problems.length) console.error(JSON.stringify({ event: "env_check", problems }));
  if (problems.some((p) => p.name.startsWith("NEXT_PUBLIC_") && p.reason.startsWith("bevat een geheime"))) throw new Error("A public variable contains a secret. Remove it and rotate that secret.");
}
