"use client";
import { useEffect } from "react";

// Friendly Mafix error screen, used by app/error.tsx and app/global-error.tsx.
// Inline styles only: global-error renders without the app's CSS. "Opnieuw
// laden" does a full reload, which also fixes the most common cause: a page
// that was open while a new version of Mafix went live.
export function ErrorScreen({ error }: { error?: unknown }) {
  useEffect(() => {
    if (error) console.error(error);
    // Oude pagina na een update (ChunkLoadError): één keer zelf herladen.
    const msg = String((error as { name?: string; message?: string })?.name ?? "") + " " + String((error as { message?: string })?.message ?? "");
    if (/ChunkLoadError|Loading (CSS )?chunk|Failed to fetch dynamically imported module/i.test(msg)) {
      try {
        const last = Number(sessionStorage.getItem("mafix-stale-reload") || 0);
        if (Date.now() - last > 60000) {
          sessionStorage.setItem("mafix-stale-reload", String(Date.now()));
          window.location.reload();
        }
      } catch {}
    }
  }, [error]);
  const btn = {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    padding: "12px 20px",
    borderRadius: 10,
    fontSize: 15,
    fontWeight: 600,
    cursor: "pointer",
    border: "1px solid transparent",
  } as const;
  return (
    <div
      role="alert"
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        fontFamily: "Inter, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
        background: "radial-gradient(circle at 20% 10%, #ede7ff 0%, transparent 45%), radial-gradient(circle at 85% 90%, #e0d4ff 0%, transparent 40%), #f8f6ff",
        color: "#18122b",
      }}
    >
      <div style={{ maxWidth: 460, textAlign: "center" }}>
        <div
          aria-hidden="true"
          style={{ width: 84, height: 84, margin: "0 auto 22px", display: "grid", placeItems: "center", borderRadius: 24, background: "#fff", boxShadow: "0 18px 40px -12px rgba(91,63,214,.45)", animation: "mafix-wobble 2.4s ease-in-out infinite" }}
        >
          <img src="/mafix-mark.svg" alt="" width={46} height={46} />
        </div>
        <h1 style={{ margin: "0 0 10px", fontSize: 28, lineHeight: 1.2, letterSpacing: "-0.02em", color: "#2e1065" }}>Oeps, hier ging even iets mis</h1>
        <p style={{ margin: "0 0 24px", fontSize: 16, lineHeight: 1.6, color: "#4b4760" }}>
          Mafix struikelde even over zijn eigen veters. Geen zorgen: je gegevens zijn veilig. Laad de pagina opnieuw, dan proberen we het nog een keer.
        </p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <button type="button" onClick={() => window.location.reload()} style={{ ...btn, background: "#5b3fd6", color: "#fff", boxShadow: "0 8px 20px -6px rgba(91,63,214,.6)" }}>
            ↻ Opnieuw laden
          </button>
          <button type="button" onClick={() => (window.history.length > 1 ? window.history.back() : window.location.assign("/"))} style={{ ...btn, background: "#fff", color: "#2e1065", borderColor: "#e2dcf2" }}>
            Terug
          </button>
        </div>
        <p style={{ margin: "22px 0 0", fontSize: 13, color: "#8a8796" }}>
          Blijft het misgaan? Bel ons op <a href="tel:+31643820376" style={{ color: "#5b3fd6" }}>06 43 82 03 76</a>.
        </p>
      </div>
      <style>{"@keyframes mafix-wobble{0%,100%{transform:rotate(0)}25%{transform:rotate(-6deg)}75%{transform:rotate(6deg)}}@media (prefers-reduced-motion:reduce){*{animation:none!important}}"}</style>
    </div>
  );
}
