import "server-only";
import { createHash } from "node:crypto";
import { HttpError } from "./access";

// New passwords (register, reset). Length is what counts (ASVS 5.0, V6.2):
// at least 12 characters, no composition rules, any character allowed. On top
// of that: no well-known or repetitive passwords and nothing built from the
// person's own name, e-mail address, company or "Mafix".
//
// PASSWORD_BREACH_CHECK=on also asks haveibeenpwned.com whether a password
// leaked before. Only the first 5 characters of its SHA-1 hash leave the
// server (k-anonymity), never the password. Off by default: it is an external
// service. When it does not answer the password is accepted (availability).

const COMMON = ["wachtwoord", "password", "welkom", "welcome", "qwerty", "azerty", "asdfgh", "zxcvbn", "letmein", "iloveyou", "administrator", "admin", "geheim", "secret", "voetbal", "football", "monkey", "dragon", "changeme", "zomer", "winter", "lente", "herfst", "amsterdam", "rotterdam", "nederland", "ajax", "feyenoord", "marketing"];

export function passwordProblem(password: string, context: (string | undefined | null)[] = []): string | null {
  if (password.length < 12) return "Gebruik minimaal 12 tekens voor je wachtwoord.";
  if (password.length > 128) return "Gebruik maximaal 128 tekens voor je wachtwoord.";
  const plain = password.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const letters = plain.replace(/0/g, "o").replace(/[1!|]/g, "i").replace(/3/g, "e").replace(/[4@]/g, "a").replace(/[5$]/g, "s").replace(/7/g, "t");
  if (new Set(plain).size < 5 || /(.)\1{5,}/.test(plain) || /^(.{1,6})\1+$/.test(plain)) return "Dit wachtwoord is te makkelijk te raden. Gebruik minder herhaling.";
  if (/^(?:0?1234567890?|abcdefghij|9876543210?)/.test(plain)) return "Dit wachtwoord is te makkelijk te raden. Kies een andere combinatie.";
  const words = [...COMMON, "mafix", "mavix", ...context.flatMap((v) => (v || "").toLowerCase().split(/[^a-z0-9]+/)).filter((w) => w.length >= 4)];
  // What is left after removing guessable words must still be long enough. A
  // row of digits counts for at most three characters.
  const left = (value: string) => {
    const rest = words.sort((a, b) => b.length - a.length).reduce((r, w) => r.split(w).join(""), value);
    return (rest.match(/\p{L}/gu) || []).length + Math.min(3, (rest.match(/\d/g) || []).length) + new Set(rest.match(/[^\p{L}\d\s]/gu) || []).size;
  };
  if (Math.min(left(plain), left(letters)) < 7) return "Dit wachtwoord is te makkelijk te raden. Gebruik geen naam, bedrijfsnaam of bekend woord met een cijfer erachter.";
  return null;
}

export async function assertNewPassword(password: string, context: (string | undefined | null)[] = []) {
  const problem = passwordProblem(password, context);
  if (problem) throw new HttpError(400, problem);
  if (process.env.PASSWORD_BREACH_CHECK !== "on") return;
  const sha = createHash("sha1").update(password).digest("hex").toUpperCase();
  let text = "";
  try {
    const r = await fetch("https://api.pwnedpasswords.com/range/" + sha.slice(0, 5), { headers: { "Add-Padding": "true" }, cache: "no-store", signal: AbortSignal.timeout(2500) });
    if (!r.ok) throw new Error(String(r.status));
    text = await r.text();
  } catch {
    console.warn(JSON.stringify({ event: "password_breach_check_unavailable" }));
    return;
  }
  if (text.split("\n").some((line) => line.startsWith(sha.slice(5) + ":") && Number(line.split(":")[1]) > 0)) throw new HttpError(400, "Dit wachtwoord komt voor in bekende datalekken. Kies een ander wachtwoord.");
}
