import "server-only";
import { timingSafeEqual } from "node:crypto";

/** True when the request carries "Authorization: Bearer <CRON_SECRET>" (constant-time compare). */
export function cronAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET || "";
  const match = /^Bearer ([^\s]+)$/i.exec(request.headers.get("authorization") || "");
  if (!match) return false;
  const a = Buffer.from(match[1]);
  const b = Buffer.from(secret);
  return !!secret && a.length === b.length && timingSafeEqual(a, b);
}
