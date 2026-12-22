import "server-only";
import { createHash } from "node:crypto";
import { isIP } from "node:net";

// Address of the visitor behind the hosting proxy, only used for rate limits.
//
// X-Forwarded-For is a list; every proxy appends the address it saw, so only
// the entries added by our own proxies can be trusted. TRUSTED_PROXY_HOPS is
// the number of those proxies (1 = take the last entry). Without it the first
// entry is used: a visitor can fake that one. That is why an address limit is
// always an extra next to a limit per account, never the only one.
export function clientIp(headers: Headers): string {
  const list = (headers.get("x-forwarded-for") || "").split(",").map((s) => s.trim()).filter(Boolean);
  const hops = Number(process.env.TRUSTED_PROXY_HOPS);
  const pick = Number.isInteger(hops) && hops > 0 ? list[list.length - hops] : list[0];
  const ip = (pick || headers.get("x-real-ip") || "").replace(/^\[|\]$/g, "").trim();
  return isIP(ip) ? ip : "";
}

/** Key for a rate limit bucket: never the address itself. IPv6 counts per /64 (one customer). */
export function ipBucket(headers: Headers): string {
  const ip = clientIp(headers);
  if (!ip) return "unknown";
  const network = isIP(ip) === 6 && !ip.includes(".") ? expand(ip).slice(0, 4).join(":") : ip;
  return createHash("sha256").update("ip:" + network).digest("hex").slice(0, 32);
}
function expand(ip: string) {
  const [head, tail] = ip.toLowerCase().split("::");
  const a = head ? head.split(":") : [];
  const b = tail ? tail.split(":") : [];
  const fill = ip.includes("::") ? Array(Math.max(0, 8 - a.length - b.length)).fill("0") : [];
  return [...a, ...fill, ...b].map((p) => p.replace(/^0+(?=.)/, ""));
}
