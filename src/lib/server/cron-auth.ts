import "server-only";
import { timingSafeEqual } from "node:crypto";
import { adminClient } from "./supabase";

/** A shorter secret can be guessed: the job endpoints then stay closed. */
const MIN_SECRET = 32;
/** True when the request carries "Authorization: Bearer <CRON_SECRET>" (constant-time compare). */
export function cronAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET || "";
  const match = /^Bearer ([^\s]+)$/i.exec(request.headers.get("authorization") || "");
  if (!match) return false;
  const a = Buffer.from(match[1]);
  const b = Buffer.from(secret);
  return secret.length >= MIN_SECRET && a.length === b.length && timingSafeEqual(a, b);
}

/**
 * One run of a job at a time, also with two servers or a double-planned job:
 * at most one start per 4 minutes (jobs run every 5 minutes or less often).
 * Every publication and campaign also has its own database claim. When the
 * database cannot be read the job does not start.
 */
export async function cronSlot(job: string) {
  const { data, error } = await adminClient().rpc("consume_rate_limit", { p_key: "cron:" + job.slice(0, 150), p_limit: 1, p_window: 240 });
  if (!error && data) return true;
  console.warn(JSON.stringify({ event: "cron_skipped", job: job.slice(0, 60), reason: error ? "database" : "already_started" }));
  return false;
}
