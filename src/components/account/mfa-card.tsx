"use client";
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { authRequest } from "@/lib/auth-client";

type Status = { enabled: boolean; passed: boolean; required: boolean };

/** Account > Beveiliging: two-step verification with an authenticator app. */
export function MfaCard() {
  const [status, setStatus] = useState<Status | null>(null);
  const [setup, setSetup] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [relogin, setRelogin] = useState(false);
  const load = useCallback(async () => {
    const r = await fetch("/api/account/mfa", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setStatus(await r.json());
    // The demo mode has no account (403): the card then stays hidden.
    else if (r?.status !== 403) setMessage("De status van tweestapsverificatie kon niet worden geladen.");
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function send(body: Record<string, string>) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/account/mfa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) {
        setRelogin(b.access === "reauth_required");
        setMessage(b.error || "Deze actie is niet gelukt.");
        return null;
      }
      return b;
    } catch {
      setMessage("Deze actie is niet gelukt. Probeer het opnieuw.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  if (!status && !message) return null;
  return (
    <section className="panel account-panel" id="tweestapsverificatie">
      <div className="section-heading">
        <div>
          <h2>
            <ShieldCheck size={18} aria-hidden="true" /> Tweestapsverificatie
          </h2>
          <p>
            {status?.enabled ? "Staat aan. Bij het inloggen vraagt Mafix ook een code uit je authenticator-app." : "Bescherm je account met een extra code uit een app zoals Google Authenticator of 1Password."}
            {status?.required && !status.enabled ? " Voor Mafix-beheerders is dit verplicht." : ""}
          </p>
        </div>
        {status && !status.enabled && !setup && (
          <button
            type="button"
            className="button primary"
            disabled={busy}
            onClick={async () => {
              const b = await send({ action: "enroll" });
              if (b) setSetup(b);
            }}
          >
            Aanzetten
          </button>
        )}
        {status?.enabled && !status.required && (
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={async () => {
              if (!window.confirm("Tweestapsverificatie uitzetten? Je account is dan minder goed beschermd.")) return;
              if (await send({ action: "remove" })) {
                setMessage("Tweestapsverificatie staat uit.");
                void load();
              }
            }}
          >
            Uitzetten
          </button>
        )}
      </div>
      {setup && (
        <form
          className="account-panel-body"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await send({ action: "verify", factorId: setup.factorId, code })) {
              setSetup(null);
              setCode("");
              setMessage("Tweestapsverificatie staat aan.");
              void load();
            }
          }}
        >
          <p>1. Scan deze code met je authenticator-app.</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- QR code as a data URL from Supabase Auth */}
          <img src={setup.qr} alt="QR-code voor je authenticator-app" width={176} height={176} style={{ background: "#fff", padding: 8, borderRadius: 12 }} />
          <p className="field-note">
            Lukt scannen niet? Vul deze sleutel in: <code style={{ overflowWrap: "anywhere" }}>{setup.secret}</code>
          </p>
          <label className="st-confirm">
            2. Vul de 6 cijfers uit de app in
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          </label>
          <button className="button primary" disabled={busy || code.length !== 6}>
            {busy ? "Bezig…" : "Bevestigen"}
          </button>
        </form>
      )}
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
    </section>
  );
}
