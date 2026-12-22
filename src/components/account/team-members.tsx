"use client";
import { useCallback, useEffect, useState } from "react";
import { Users } from "lucide-react";
import { authRequest } from "@/lib/auth-client";

type Team = { members: { userId: string; email: string; role: string; you: boolean }[]; invites: { id: string; email: string; role: string }[] };
const ROLE: Record<string, string> = { OWNER: "Eigenaar", ADMIN: "Beheerder", MEMBER: "Lid" };

/** Members and open invitations; only shown to the owner (the server refuses everybody else). */
export function TeamMembers({ refresh }: { refresh: number }) {
  const [team, setTeam] = useState<Team | null>(null);
  const [message, setMessage] = useState("");
  const [relogin, setRelogin] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await fetch("/api/team/members", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setTeam(await r.json());
  }, []);
  useEffect(() => {
    void load();
  }, [load, refresh]);
  async function remove(body: { userId: string } | { inviteId: string }, question: string) {
    if (!window.confirm(question)) return;
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/team/members", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const b = await r.json().catch(() => ({}));
      setRelogin(b.access === "reauth_required");
      setMessage(r.ok ? "Bijgewerkt." : b.error || "Deze actie is niet gelukt.");
      if (r.ok) await load();
    } catch {
      setMessage("Deze actie is niet gelukt. Probeer het opnieuw.");
    } finally {
      setBusy(false);
    }
  }
  if (!team) return null;
  return (
    <section className="panel account-panel">
      <div className="section-heading">
        <div>
          <h2>
            <Users size={18} aria-hidden="true" /> Teamleden
          </h2>
          <p>Wie je verwijdert, heeft direct geen toegang meer tot deze werkruimte.</p>
        </div>
      </div>
      <div className="account-panel-body">
        {team.members.map((m) => (
          <div className="st-channel is-static" key={m.userId}>
            <span>
              <strong style={{ overflowWrap: "anywhere" }}>{m.email}</strong>
              <small>
                {ROLE[m.role] || m.role}
                {m.you ? " · jij" : ""}
              </small>
            </span>
            {!m.you && m.role !== "OWNER" && (
              <button type="button" className="button danger-outline" disabled={busy} onClick={() => void remove({ userId: m.userId }, `${m.email} verwijderen uit deze werkruimte?`)}>
                Verwijderen
              </button>
            )}
          </div>
        ))}
        {team.invites.map((i) => (
          <div className="st-channel is-static" key={i.id}>
            <span>
              <strong style={{ overflowWrap: "anywhere" }}>{i.email}</strong>
              <small>Uitgenodigd als {(ROLE[i.role] || i.role).toLowerCase()}</small>
            </span>
            <button type="button" className="button secondary" disabled={busy} onClick={() => void remove({ inviteId: i.id }, `De uitnodiging voor ${i.email} intrekken?`)}>
              Intrekken
            </button>
          </div>
        ))}
        {message && (
          <p role="status" className="st-feedback">
            {message}{" "}
            {relogin && (
              <button type="button" className="button secondary" onClick={() => void authRequest("logout").catch(() => {})}>
                Opnieuw inloggen
              </button>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
