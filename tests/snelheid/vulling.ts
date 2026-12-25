// Verzonnen gegevens voor de testdatabase (zie achterkant.mjs). Twee mensen:
// "een" met twee werkruimtes en "twee" met een eigen werkruimte.
import { randomBytes } from "node:crypto";
import { dag, werkruimte } from "../mobiel/gegevens.ts";

export const WERKRUIMTE = { een: "10000000-0000-4000-8000-000000000001", tweede: "10000000-0000-4000-8000-000000000002", ander: "10000000-0000-4000-8000-000000000003" };
const A = "00000000-0000-4000-8000-0000000000a1", B = "00000000-0000-4000-8000-0000000000b2";
const uid = (soort: number, i: number) => `2000${soort}000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const t = (v: unknown) => (v === null || v === undefined ? "null" : typeof v === "number" || typeof v === "boolean" ? String(v) : "'" + (typeof v === "string" ? v : JSON.stringify(v)).replaceAll("'", "''") + "'");
const rij = (tabel: string, o: Record<string, unknown>) => `insert into public.${tabel}(${Object.keys(o).join(",")}) values(${Object.values(o).map(t).join(",")});\n`;
// Merkfoto's als tekst in de werkruimte, samen 1,5 miljoen tekens: zoals op de echte omgeving.
const foto = (tekens: number) => "data:image/jpeg;base64," + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), randomBytes(Math.floor((tekens * 3) / 4))]).toString("base64");

export function vullen() {
  const W = WERKRUIMTE.een;
  const { account: _account, integrations: _integraties, ...gegevens } = werkruimte;
  void _account;
  void _integraties;
  const data = { ...gegevens, profile: { ...werkruimte.profile, media: Array.from({ length: 6 }, () => foto(250_000)) } };
  let s = "delete from public.workspaces;\n";
  s = `insert into auth.users(id,email) values('${A}','giovanni@voorbeeld.test'),('${B}','roos@voorbeeld.test');\ndelete from public.workspace_members;delete from public.workspaces;\n`;
  s += `update public.profiles set first_name='Giovanni',last_name='van den Broek-Rossi',phone='06 12345678' where id='${A}';update public.profiles set first_name='Roos' where id='${B}';\n`;
  const ruimte = (id: string, naam: string, wie: string, d: unknown) => {
    s += rij("workspaces", { id, name: naam, access_status: "approved" }) + rij("workspace_members", { workspace_id: id, user_id: wie, role: "OWNER", access_status: "approved" });
    s += `insert into public.business_profiles(workspace_id,data,version) values('${id}',${t(d)},1) on conflict(workspace_id) do update set data=excluded.data,version=1;\n`;
  };
  ruimte(W, werkruimte.profile.name, A, data);
  ruimte(WERKRUIMTE.tweede, "Pizzeria De Tweede Vestiging", A, { profile: { name: "Pizzeria De Tweede Vestiging" }, posts: [], contacts: [] });
  ruimte(WERKRUIMTE.ander, "Bloemenwinkel Roos", B, { profile: { name: "Bloemenwinkel Roos" }, posts: [], contacts: [] });
  s += `insert into public.platform_admins(user_id) values('${A}');\n`;
  s += rij("subscriptions", { workspace_id: W, plan: "growth", status: "active", billing_interval: "month", current_period_end: new Date(Date.now() + 14 * 864e5).toISOString() });
  s += rij("integration_connections", { workspace_id: W, provider: "google_business", connected_user: A, provider_account_id: "accounts/1", display_name: "Ristorante Da Giovanni", status: "connected", metadata: { account: "accounts/1", location: "locations/1" }, encrypted_credentials: "test", last_synced_at: new Date().toISOString() });
  s += rij("integration_connections", { workspace_id: W, provider: "gmail", connected_user: A, provider_account_id: "info@voorbeeld.test", display_name: "info@voorbeeld.test", status: "connected", encrypted_credentials: "test" });
  s += rij("integration_connections", { workspace_id: W, provider: "instagram", connected_user: A, provider_account_id: "17840001", display_name: "@dagiovanni", status: "connected", metadata: { authMode: "facebook", pageId: "1001", pageName: "Ristorante Da Giovanni", username: "dagiovanni", messaging: true }, encrypted_credentials: "test" });
  s += `insert into public.google_review_sync(workspace_id,location,connection_generation,average_rating,total_count,complete,synced_at,full_synced_at) select '${W}','locations/1',connection_generation::text,4.4,140,true,now()+interval '2 hours',now()+interval '2 hours' from public.integration_connections where workspace_id='${W}' and provider='google_business';\n`;
  for (let i = 0; i < 140; i++)
    s += rij("google_reviews", { workspace_id: W, review_id: "review-" + i, location: "locations/1", reviewer_name: ["Lotte Verhoeven", "Mohammed-Amine van den Oosterkamp", "Sanne B.", "J. Pietersen"][i % 4], rating: [5, 4, 2, 5, 1, 3][i % 6], comment: i % 7 === 3 ? "" : "Lekker gegeten en snel geholpen. Volgende keer graag iets minder zout.", create_time: dag(-i * 2 - 1), update_time: dag(-i * 2 - 1), reply_comment: i % 3 === 1 ? "Bedankt voor je bezoek!" : null, reply_update_time: i % 3 === 1 ? dag(-i * 2) : null });
  for (let i = 0; i < 60; i++) {
    s += rij("inbox_conversations", { id: uid(1, i), workspace_id: W, provider: "instagram", provider_account_id: "17840001", provider_thread_id: "t" + i, external_contact: { name: ["Sanne de Vries", "Mohammed-Amine van den Oosterkamp", "Peter Smit"][i % 3], handle: "gast" + i + "@voorbeeld.test" }, subject: "Reservering voor zaterdag " + i, last_message_at: dag(-i, 9), last_message_preview: "Hoi! We willen zaterdag met acht personen komen eten.", last_message_direction: i % 2 ? "outbound" : "inbound", unread_count: i < 3 ? 1 : 0 });
    if (i < 12) for (let j = 0; j < 8; j++) s += rij("inbox_messages", { workspace_id: W, conversation_id: uid(1, i), provider: "instagram", provider_account_id: "17840001", provider_message_id: `m${i}-${j}`, direction: j % 3 === 1 ? "outbound" : "inbound", body: "Hoi! We willen zaterdag met acht personen komen eten. Kan dat?", provider_created_at: dag(-i, j) });
  }
  // Op de eerste twee gesprekken mag nu geantwoord worden (binnen 24 uur).
  s += `update public.inbox_conversations set last_inbound_at=now()-interval '2 hours' where id in ('${uid(1, 0)}','${uid(1, 1)}');\n`;
  s += rij("library_albums", { id: uid(2, 1), workspace_id: W, name: "Kerst 2026" });
  for (let i = 0; i < 40; i++) s += rij("library_files", { id: uid(3, i), workspace_id: W, album_id: i % 4 ? null : uid(2, 1), name: `Foto van de grote tafel ${i}.jpg`, kind: "image", mime_type: "image/jpeg", size_bytes: 240000, storage_path: `${W}/${uid(3, i)}.jpg`, created_at: dag(-i) });
  s += rij("seo_sites", { id: uid(4, 1), workspace_id: W, url: "https://www.voorbeeld.test/", host: "www.voorbeeld.test", focus_keyword: "restaurant utrecht", verification_token: "test", verified_at: dag(-30), verification_method: "meta" });
  for (let i = 0; i < 24; i++) {
    s += rij("agent_conversations", { id: uid(5, i), workspace_id: W, user_id: A, title: ["Ideeën voor het kerstmenu", "Reviews van november", "Instagram-post zondag"][i % 3], message_count: 4, last_message_at: dag(-i) });
    if (i < 6) for (let j = 0; j < 4; j++) s += rij("agent_messages", { conversation_id: uid(5, i), workspace_id: W, user_id: A, role: j % 2 ? "assistant" : "user", content: "Wat kan ik deze week plaatsen?", created_at: dag(-i, j) });
    s += rij("notifications", { workspace_id: W, recipient_id: A, event_type: "review", title: "Nieuwe review", body: "Lotte gaf 5 sterren.", created_at: dag(-i) });
  }
  s += rij("notifications", { workspace_id: WERKRUIMTE.ander, recipient_id: B, event_type: "review", title: "GEHEIM VAN ROOS", body: "Alleen voor Roos." });
  return s + "notify pgrst, 'reload schema';\n";
}
