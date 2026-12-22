import "server-only";

// One line per security event, for the hosting log. Never an e-mail address,
// name, IP address, token or text of the visitor: only ids of Mafix, hashes and
// fixed names. Values with other characters are dropped, so nobody can add a
// fake line. Overview: docs/security/SECURITY_ARCHITECTURE.md (Logboek).
type Event =
  | "sign_in"
  | "sign_in_failed"
  | "sign_up"
  | "password_reset_requested"
  | "password_changed"
  | "sign_out"
  | "mfa_failed"
  | "access_denied"
  | "rate_limited";
type Fields = { user?: string; workspace?: string; account?: string; address?: string; reason?: string };

export function securityLog(event: Event, fields: Fields = {}) {
  const safe = Object.entries(fields).filter(([, v]) => typeof v === "string" && /^[\w-]{1,64}$/.test(v));
  console.warn(JSON.stringify({ kind: "security", event, at: new Date().toISOString(), ...Object.fromEntries(safe) }));
}
