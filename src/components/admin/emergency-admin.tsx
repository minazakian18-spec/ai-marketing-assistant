"use client";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui";

type Row = { id: string; label: string; effect: string; hosting: boolean; off: { scope: string; reason: string; at: string }[] };

/** Beheer: emergency controls. The server asks for two-step verification and a recent sign-in. */
export function EmergencyAdmin() {
  const [data, setData] = useState<{ ready: boolean; controls: Row[] } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    const r = await fetch("/api/admin/controls", { cache: "no-store" }).catch(() => null);
    const b = await r?.json().catch(() => null);
    if (r?.ok) setData(b);
    else setMessage(b?.error || "De noodschakelaars konden niet worden geladen.");
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function toggle(row: Row, off: boolean) {
    const reason = off ? window.prompt(`${row.label} voor alle klanten uitzetten?\n\n${row.effect}\n\nWaarom zet je dit uit?`) : "";
    if (off && !reason?.trim()) return;
    if (!off && !window.confirm(`${row.label} weer aanzetten voor alle klanten?`)) return;
    setBusy(row.id);
    setMessage("");
    try {
      const r = await fetch("/api/admin/controls", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ control: row.id, off, ...(off ? { reason } : {}) }) });
      const b = await r.json().catch(() => ({}));
      setMessage(r.ok ? `${row.label} staat ${off ? "uit" : "weer aan"}.` : b.error || "Opslaan is niet gelukt.");
      if (r.ok) await load();
    } catch {
      setMessage("Opslaan is niet gelukt. Probeer het opnieuw.");
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="ui-card admin-card" aria-labelledby="emergency-title">
      <header className="admin-card-head">
        <h2 id="emergency-title">Noodschakelaars</h2>
      </header>
      <p className="field-note" style={{ padding: "12px 18px 0" }}>Alleen voor noodgevallen. Een schakelaar geldt binnen enkele seconden voor alle klanten en wordt vastgelegd.</p>
      {data && !data.ready && <p className="field-note" style={{ padding: "12px 18px 0" }}>Nog niet ingericht: de database-migratie voor de noodschakelaars moet nog worden uitgevoerd.</p>}
      {data?.controls.map((c) => {
        const all = c.off.find((o) => o.scope === "*");
        return (
          <div className="st-channel is-static" key={c.id}>
            <span>
              <strong>
                {c.label} <Badge tone={all || c.hosting ? "warn" : "success"}>{all || c.hosting ? "Uit" : "Aan"}</Badge>
              </strong>
              <small>{all ? `Uitgezet: ${all.reason}` : c.hosting ? "Uitgezet via de hosting (MAFIX_EMERGENCY_OFF)." : c.effect}</small>
            </span>
            <button type="button" className={all ? "button secondary" : "button danger-outline"} disabled={!data.ready || !!busy} onClick={() => void toggle(c, !all)}>
              {all ? "Weer aanzetten" : "Uitzetten"}
            </button>
          </div>
        );
      })}
      {message && (
        <p role="status" className="st-feedback" style={{ padding: "0 18px 14px" }}>
          {message}
        </p>
      )}
    </section>
  );
}
