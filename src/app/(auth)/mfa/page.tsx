"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { authRequest } from "@/lib/auth-client";
import { mfaNext } from "@/lib/security";

// Second step after signing in, for people who switched on two-step
// verification (src/app/api/account/mfa). The server checks it on every request.
function MfaForm() {
  const next = mfaNext(useSearchParams().get("next"));
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/account/mfa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "verify", code }) });
      const b = await r.json().catch(() => ({}));
      if (r.status === 401) return window.location.replace("/login?session=expired");
      if (!r.ok) throw new Error(b.error || "Controleren is niet gelukt. Probeer het opnieuw.");
      window.location.replace(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Controleren is niet gelukt. Probeer het opnieuw.");
      setBusy(false);
    }
  }
  return (
    <AuthShell title="Vul je code in" subtitle="Open je authenticator-app en vul de 6 cijfers in die bij Mafix staan." visualTitle="Extra veilig inloggen." visualBody="Met tweestapsverificatie is alleen je wachtwoord niet genoeg om in je account te komen.">
      {error && (
        <div className="mkt-auth-banner mkt-auth-banner-error" role="alert">
          {error}
        </div>
      )}
      <form className="mkt-auth-form" onSubmit={submit}>
        <label>
          Code van 6 cijfers
          <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
        </label>
        <button className="mkt-btn mkt-btn-primary" disabled={busy || code.length !== 6} style={{ width: "100%" }}>
          {busy ? (
            <>
              <Loader2 size={16} className="mkt-spin" /> Bezig…
            </>
          ) : (
            "Verder"
          )}
        </button>
      </form>
      <p className="mkt-auth-hint">
        Geen toegang tot je app? Neem contact op met Mafix.{" "}
        <button type="button" onClick={() => void authRequest("logout").catch(() => window.location.replace("/login"))} style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", textDecoration: "underline", cursor: "pointer" }}>
          Uitloggen
        </button>
      </p>
    </AuthShell>
  );
}

export default function MfaPage() {
  return (
    <Suspense fallback={<div className="mkt-auth" aria-hidden="true" />}>
      <MfaForm />
    </Suspense>
  );
}
