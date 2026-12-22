// Key rotation: rewrites saved platform tokens from the previous encryption
// key to the current one. Dry run by default; writes only with --apply.
//
//   OAUTH_ENCRYPTION_KEY=<new> OAUTH_ENCRYPTION_KEY_PREVIOUS=<old> \
//   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
//   node --conditions=react-server --experimental-strip-types scripts/reencrypt-credentials.mjs [--apply]
//
// Prints counts only, never a token, key or customer. Safe to repeat: rows that
// already use the new key are skipped, and a row that changed meanwhile (a
// token refresh) is left alone. Steps: docs/security/PRODUCTION_ACTIONS.md.
import { createClient } from "@supabase/supabase-js";
import { decrypt, encrypt, needsReencryption } from "../src/lib/server/crypto.ts";

export async function reencrypt(db, apply) {
  const count = { total: 0, current: 0, converted: 0, wouldConvert: 0, unreadable: 0, changedMeanwhile: 0 };
  const { data, error } = await db.from("integration_connections").select("workspace_id,provider,encrypted_credentials").not("encrypted_credentials", "is", null);
  if (error) throw new Error("Connections could not be read.");
  for (const row of data || []) {
    count.total++;
    const context = row.workspace_id + ":" + row.provider;
    if (!needsReencryption(row.encrypted_credentials, context)) {
      count.current++;
      continue;
    }
    let value;
    try {
      value = decrypt(row.encrypted_credentials, context);
    } catch {
      count.unreadable++;
      continue;
    }
    if (!apply) {
      count.wouldConvert++;
      continue;
    }
    const { data: done, error: writeError } = await db.from("integration_connections").update({ encrypted_credentials: encrypt(value, context) }).eq("workspace_id", row.workspace_id).eq("provider", row.provider).eq("encrypted_credentials", row.encrypted_credentials).select("provider");
    if (writeError) throw new Error("A connection could not be written. Run the script again.");
    if (done?.length) count.converted++;
    else count.changedMeanwhile++;
  }
  return count;
}

if (process.argv[1]?.endsWith("reencrypt-credentials.mjs")) {
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, OAUTH_ENCRYPTION_KEY_PREVIOUS: previous } = process.env;
  if (!url || !key || !previous) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OAUTH_ENCRYPTION_KEY and OAUTH_ENCRYPTION_KEY_PREVIOUS.");
  const apply = process.argv.includes("--apply");
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", ...(await reencrypt(createClient(url, key, { auth: { persistSession: false } }), apply)) }));
}
