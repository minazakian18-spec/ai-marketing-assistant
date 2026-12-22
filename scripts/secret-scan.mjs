// Looks for credentials without sending anything anywhere. Prints file, line
// and kind only, never the value found.
//   node scripts/secret-scan.mjs             tracked files
//   node scripts/secret-scan.mjs --history   every version in Git history
//   node scripts/secret-scan.mjs --build     the browser part of .next (after npm run build)
import { execFileSync, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import fs from "node:fs";
import path from "node:path";

export const PATTERNS = {
  "Supabase secret key": /sb_secret_[A-Za-z0-9_-]{16,}/,
  "Supabase access token": /sbp_[a-f0-9]{32,}/,
  "JWT (service_role or session)": /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{20,}/,
  "OpenAI key": /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}/,
  "Stripe key": /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}/,
  "Webhook secret": /\bwhsec_[A-Za-z0-9+/=]{24,}/,
  "Google client secret": /GOCSPX-[A-Za-z0-9_-]{20,}/,
  "Google API key": /\bAIza[A-Za-z0-9_-]{35}/,
  "Google refresh token": /\b1\/\/0[A-Za-z0-9_-]{30,}/,
  "Meta access token": /\bEAA[A-Za-z0-9]{40,}/,
  "Resend key": /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/,
  "GitHub token": /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})/,
  "Private key": /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/,
};
export function scanText(text) {
  return Object.entries(PATTERNS).filter(([, re]) => re.test(text)).map(([kind]) => kind);
}
// Names of server variables: none of them belongs in code for the browser.
export const SERVER_NAMES = /process\.env\.(?!NEXT_PUBLIC_|NODE_ENV|NEXT_|__NEXT)[A-Z][A-Z0-9_]*(?:SECRET|KEY|TOKEN|PASSWORD)[A-Z0-9_]*/;
export function scanBuild(dir, env = process.env) {
  const found = [];
  const secrets = Object.entries(env).filter(([k, v]) => /(SECRET|KEY|TOKEN|PASSWORD)/.test(k) && !k.startsWith("NEXT_PUBLIC_") && v && v.length >= 12);
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const files = walk(dir);
  for (const f of files) {
    if (f.endsWith(".map")) found.push([f, "public source map"]);
    if (!/\.(js|css|json|html|txt|map)$/.test(f)) continue;
    const text = fs.readFileSync(f, "utf8");
    for (const kind of scanText(text)) found.push([f, kind]);
    for (const [name, value] of secrets) if (text.includes(value)) found.push([f, "value of " + name]);
    if (SERVER_NAMES.test(text)) found.push([f, "name of a server variable"]);
  }
  return { files: files.length, found };
}

async function main() {
  let found = [], checked = 0;
  if (process.argv.includes("--build")) {
    if (!fs.existsSync(".next/static")) throw new Error("No build found. Run npm run build first.");
    ({ files: checked, found } = scanBuild(".next/static"));
  } else if (process.argv.includes("--history")) {
    if (execFileSync("git", ["rev-parse", "--is-shallow-repository"], { encoding: "utf8" }).trim() === "true") throw new Error("This clone has no full history (git fetch --unshallow).");
    // Every added or removed line of every commit, read as a stream.
    const log = spawn("git", ["log", "--all", "--full-history", "-m", "-p", "-U0", "--no-color", "--no-textconv", "--format=%x01%h"], { stdio: ["ignore", "pipe", "inherit"] });
    let commit = "", file = "";
    const seen = new Set();
    const ended = new Promise((resolve, reject) => log.on("error", reject).on("close", resolve));
    for await (const line of createInterface({ input: log.stdout, crlfDelay: Infinity })) {
      if (line.startsWith("\u0001")) [commit, file, checked] = [line.slice(1), "", checked + 1];
      else if (line.startsWith("+++ ") || line.startsWith("--- ")) file = line.slice(6) || file;
      else if (/^[+-]/.test(line)) for (const kind of scanText(line)) if (!seen.has(commit + file + kind)) seen.add(commit + file + kind), found.push([`commit ${commit} ${file}`, kind]);
    }
    if ((await ended) !== 0) throw new Error("Git history could not be read completely.");
  } else {
    const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" }).split("\0").filter(Boolean);
    for (const f of files) {
      if (!fs.existsSync(f) || fs.statSync(f).size > 3_000_000) continue;
      if (/(^|\/)\.env(\.|$)/.test(f) && f !== ".env.example") found.push([f, "environment file in Git"]);
      checked++;
      fs.readFileSync(f, "utf8").split("\n").forEach((line, i) => scanText(line).forEach((kind) => found.push([f + ":" + (i + 1), kind])));
    }
  }
  for (const [where, kind] of found) console.error(where + "  " + kind);
  console.log(`${checked} checked, ${found.length} found`);
  if (found.length) process.exit(1);
}
if (process.argv[1]?.endsWith("secret-scan.mjs")) await main();
