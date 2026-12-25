"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { BrandIcon } from "@/components/brand-icon";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { confettiBurst } from "@/components/motion";
import { ExternalLink, Send } from "lucide-react";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { isBrowserDemo } from "@/lib/demo";
import { publishStatusText } from "@/lib/instagram-publish";
import { PLATFORM_LABEL, platformsLabel, postPlatforms, socialProblems, type SocialPlatform } from "@/lib/social-platforms";
import type { Post } from "@/lib/types";

// Real Instagram publishing (POST /api/social/publish). The button is only
// active when Meta granted the publish permission; otherwise it says why.
// Nothing is published without the confirmation dialog.

export type Capability = { ready: boolean; code: string; message: string; account?: string };
const DEMO: Capability = { ready: false, code: "demo", message: "In de testmodus publiceert Mafix niet naar Instagram." };
const DEMO_FB: Capability = { ready: false, code: "demo", message: "In de testmodus publiceert Mafix niet naar Facebook." };
const FAILED: Capability = { ready: false, code: "error", message: "De publicatiestatus kon niet worden geladen." };

type Both = { instagram: Capability; facebook: Capability };
let cached: Promise<Both> | null = null;
/** Whether this workspace can publish to Instagram and to Facebook (one request, shared). */
export function usePublishCapabilities(): Both | null {
  const [cap, setCap] = useState<Both | null>(() => {
    const d = lastAnswer<{ capability?: Capability; facebook?: Capability }>("/api/social/publish");
    return d ? { instagram: d.capability || FAILED, facebook: d.facebook || FAILED } : null;
  });
  useEffect(() => {
    if (isBrowserDemo()) {
      setCap({ instagram: DEMO, facebook: DEMO_FB });
      return;
    }
    cached ??= apiFetch("/api/social/publish")
      .then(async (r) => {
        if (!r.ok) return { instagram: FAILED, facebook: FAILED };
        const d = await r.json();
        return { instagram: (d.capability as Capability) || FAILED, facebook: (d.facebook as Capability) || FAILED };
      })
      .catch(() => ({ instagram: FAILED, facebook: FAILED }));
    let live = true;
    void cached.then((c) => live && setCap(c));
    return () => {
      live = false;
    };
  }, []);
  return cap;
}
export function usePublishCapability() {
  return usePublishCapabilities()?.instagram ?? null;
}

// Short, honest status for the Social header (replaces a fixed "not connected" text).
export { publishStatusText };

/**
 * Where publishing stands for this workspace, the one next step, and (when it
 * works) the choice to publish scheduled posts automatically. Automatic
 * publishing is the existing permission "instagram_publish_scheduled": it is
 * only switched on after a confirmation, by an owner or admin.
 */
export function InstagramPublishPanel({ capability }: { capability: Capability | null }) {
  const [auto, setAuto] = useState<{ configured: boolean; state: string } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!capability?.ready) return;
    let live = true;
    apiFetch("/api/automation")
      .then(async (r) => (r.ok ? (await r.json()).workflows : []))
      .then((list: { id: string; configured: boolean; state: string }[]) => {
        const w = list.find((x) => x.id === "instagram_publish_scheduled");
        if (live && w) setAuto({ configured: w.configured, state: w.state });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [capability?.ready]);

  async function toggle() {
    setConfirm(false);
    setBusy(true);
    setError("");
    const r = await fetch("/api/automation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workflow: "instagram_publish_scheduled", enabled: !auto?.configured, confirm: true }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setError(d.error || "Wijzigen is niet gelukt.");
    const w = (d.workflows || []).find((x: { id: string }) => x.id === "instagram_publish_scheduled");
    if (w) setAuto({ configured: w.configured, state: w.state });
  }

  if (!capability) return <p className="ig-pubbar">Instagram-status laden…</p>;
  if (!capability.ready)
    return (
      <div className={"ig-pubbar" + (capability.code === "demo" ? "" : " is-blocked")}>
        <Send size={14} aria-hidden="true" />
        <span>{capability.code === "demo" ? capability.message : capability.message + " Tot die tijd plan je posts in Mafix en plaats je ze zelf, bijvoorbeeld met Kopiëren."}</span>
        {["not_connected", "reconnect", "permission_missing"].includes(capability.code) && (
          <Link className="button secondary" href="/account/integraties">
            {capability.code === "not_connected" ? "Instagram koppelen" : capability.code === "reconnect" ? "Opnieuw verbinden" : "Bekijk koppeling"}
          </Link>
        )}
      </div>
    );
  return (
    <div className="ig-pubbar is-ready">
      <Send size={14} aria-hidden="true" />
      <span>
        <strong>{publishStatusText(capability)}.</strong> Na goedkeuren publiceer je met <em>Nu publiceren</em>
        {auto?.configured ? ", en ingeplande posts gaan automatisch live op hun moment." : ", of laat ingeplande posts automatisch publiceren."}
      </span>
      {auto && (
        <label className="ig-pubbar-switch">
          <input type="checkbox" checked={auto.configured} disabled={busy} onChange={() => (auto.configured ? void toggle() : setConfirm(true))} />
          <span>Ingeplande posts automatisch publiceren</span>
        </label>
      )}
      {error && (
        <small className="field-error" role="alert">
          {error}
        </small>
      )}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title="Ingeplande posts automatisch publiceren?" confirmLabel="Toestaan" onConfirm={() => void toggle()}>
        {`Goedgekeurde en ingeplande posts worden op het geplande moment automatisch op ${capability.account ? "@" + capability.account.replace(/^@/, "") : "je Instagram-account"} geplaatst, zonder dat je nog op een knop drukt. Concepten die niet zijn goedgekeurd worden nooit gepubliceerd. Je kunt dit altijd weer uitzetten.`}
      </ConfirmDialog>
    </div>
  );
}

/** Facebook next to Instagram: ready, Meta approval required, or the one next step. */
export function FacebookPublishBar() {
  const fb = usePublishCapabilities()?.facebook;
  if (!fb || fb.code === "demo") return null;
  const waiting = fb.code === "awaiting_meta";
  return (
    <div className={"ig-pubbar" + (fb.ready ? " is-ready" : waiting ? " is-waiting" : " is-blocked")}>
      <BrandIcon brand="facebook" size={14} />
      <span>{fb.ready ? <><strong>Publiceren naar {fb.account || "je Facebook-pagina"} staat klaar.</strong> Kies per post Instagram, Facebook of allebei.</> : waiting ? <><strong>Facebook: goedkeuring van Meta vereist.</strong> Meta heeft de machtigingen voor Facebook-pagina&apos;s nog niet aan Mafix gegeven. Je kunt Facebook-posts al voorbereiden en inplannen.</> : fb.message}</span>
      {!fb.ready && !waiting && ["not_connected", "reconnect", "permission"].includes(fb.code) && (
        <Link className="button secondary" href="/account/integraties#facebook">
          {fb.code === "not_connected" ? "Facebook koppelen" : "Opnieuw verbinden"}
        </Link>
      )}
    </div>
  );
}

/** Platforms of a post that really went out, and those whose last attempt failed. */
export function platformOutcome(post: Pick<Post, "instagram" | "facebook" | "publishResults" | "platforms">) {
  const done: SocialPlatform[] = [];
  if (post.instagram?.mediaId) done.push("instagram");
  if (post.facebook?.postId) done.push("facebook");
  const failed = (Object.entries(post.publishResults || {}) as [SocialPlatform, { status: string; error?: string }][])
    .filter(([p, r]) => r.status === "failed" && !done.includes(p))
    .map(([p, r]) => ({ platform: p, error: r.error || "niet gelukt" }));
  const pending = postPlatforms(post).filter((p) => !done.includes(p));
  return { done, failed, pending };
}

/** Status line for a post: real publication per platform, what failed, or the earlier simulation. */
export function PublishStatus({ post }: { post: Post }) {
  const { failed } = platformOutcome(post);
  const live = [
    post.instagram?.mediaId ? { label: "Instagram", href: post.instagram.permalink } : null,
    post.facebook?.postId ? { label: "Facebook", href: post.facebook.permalink } : null,
  ].filter((x): x is { label: string; href: string | undefined } => !!x);
  const failedLine = failed.length > 0 && (
    <span className="ig-pub is-failed" role={live.length ? undefined : "status"}>
      {failed.map((f) => PLATFORM_LABEL[f.platform] + ": niet gelukt (" + f.error + ")").join(" · ")}
    </span>
  );
  if (live.length)
    return (
      <>
        <span className="ig-pub is-live">
          Gepubliceerd op {live.map((l, i) => (
            <span key={l.label}>
              {i > 0 && " en "}
              {l.label}
              {l.href && (
                <a href={l.href} target="_blank" rel="noreferrer" aria-label={"Bekijk op " + l.label}>
                  {" "}
                  Bekijk <ExternalLink size={12} aria-hidden="true" />
                </a>
              )}
            </span>
          ))}
        </span>
        {failedLine}
      </>
    );
  if (failedLine) return failedLine;
  if (post.status === "published") return <span className="ig-pub is-sim">Gepubliceerd (simulatie, niet echt geplaatst)</span>;
  return null;
}

/** `choose` = show the Instagram/Facebook/Allebei choice; the editor has its own and passes false. */
export function PublishButton({ post, capability, choose = true }: { post: Post; capability: Capability | null; choose?: boolean }) {
  const caps = usePublishCapabilities();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const publishRef = useRef<HTMLButtonElement>(null);
  const own = postPlatforms(post);
  const [where, setWhere] = useState<"instagram" | "facebook" | "both">(own.length === 2 ? "both" : own[0]);
  // After a partial publish only the platforms that are still open can be
  // (re)published; what already went out is never posted twice.
  const outcome = platformOutcome(post);
  const partial = outcome.done.length > 0 && outcome.pending.length > 0;
  const platforms: SocialPlatform[] = partial ? outcome.pending : !choose ? own : where === "both" ? ["instagram", "facebook"] : [where];
  const whereLabel = platformsLabel(platforms);
  if (post.status !== "approved" && post.status !== "scheduled") return null;
  if (partial && !platforms.length) return null;
  const problems = socialProblems({ ...post, platforms });
  const ig = capability ?? caps?.instagram ?? null;
  const fb = caps?.facebook ?? null;
  const notReady = [platforms.includes("instagram") ? ig : null, platforms.includes("facebook") ? fb : null].find((c) => c && !c.ready);
  const loading = (platforms.includes("instagram") && !ig) || (platforms.includes("facebook") && !fb);
  const blocked = loading || !!notReady || problems.length > 0;
  const reason = loading ? "Publicatiestatus laden…" : notReady ? notReady.message : problems[0];

  async function publish() {
    setOpen(false);
    setBusy(true);
    setError("");
    const r = await fetch("/api/social/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId: post.id, confirm: true, platforms }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setError(d.error || "Publiceren is niet gelukt. Er is niets gepubliceerd.");
    // Partly published: say per platform what did not work; the open one can be retried.
    if (d.status === "partial") setError(Object.entries((d.results || {}) as Record<string, { status: string; error?: string }>).filter(([, v]) => v.status === "failed").map(([k, v]) => (k === "facebook" ? "Facebook" : "Instagram") + ": " + (v.error || "niet gelukt")).join(" ") || "Niet op alle platformen geplaatst.");
    if (d.status !== "partial") confettiBurst(publishRef.current);
    window.dispatchEvent(new Event("mafix:workspace-reload"));
  }

  return (
    <div className="ig-publish">
      {choose && !partial && <div className="ig-where" role="radiogroup" aria-label="Waar plaatsen?">
        <span>Plaatsen op</span>
        {([
          ["instagram", "Instagram", ["instagram"]],
          ["facebook", "Facebook", ["facebook"]],
          ["both", "Allebei", ["instagram", "facebook"]],
        ] as const).map(([id, label, brands]) => (
          <button key={id} type="button" role="radio" aria-checked={where === id} disabled={busy} onClick={() => setWhere(id)}>
            {brands.map((b) => (
              <BrandIcon key={b} brand={b} size={15} />
            ))}
            {label}
          </button>
        ))}
      </div>}
      <button ref={publishRef} type="button" className="button primary" disabled={blocked || busy} onClick={() => setOpen(true)} aria-describedby={blocked ? "pub-" + post.id : undefined}>
        <Send size={14} aria-hidden="true" />
        {busy ? "Publiceren…" : partial ? "Opnieuw plaatsen op " + whereLabel : choose ? "Nu publiceren" : "Nu publiceren op " + whereLabel}
      </button>
      {blocked && reason && (
        <small id={"pub-" + post.id} className="field-note">
          {reason}
        </small>
      )}
      {error && (
        <small className="field-error" role="alert">
          {error}
        </small>
      )}
      <ConfirmDialog open={open} onClose={() => setOpen(false)} title={(partial ? "Opnieuw plaatsen op " : "Nu publiceren op ") + whereLabel + "?"} confirmLabel={partial ? "Opnieuw plaatsen" : "Publiceren"} onConfirm={() => void publish()}>
        {`Deze post wordt direct op ${platforms.length === 2 ? (ig?.account || "Instagram") + " en " + (fb?.account || "je Facebook-pagina") : platforms[0] === "instagram" ? ig?.account || "je Instagram-account" : fb?.account || "je Facebook-pagina"} geplaatst, met ${(post.media || []).length === 1 ? "1 foto" : (post.media || []).length + " foto's"}.${partial ? " Wat al geplaatst is (" + outcome.done.map((p) => PLATFORM_LABEL[p]).join(" en ") + ") wordt niet opnieuw geplaatst." : ""} Verwijderen of aanpassen doe je daarna in ${whereLabel} zelf.`}
      </ConfirmDialog>
    </div>
  );
}
