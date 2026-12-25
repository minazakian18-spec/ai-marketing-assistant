"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { stopDemo } from "@/lib/demo";
import { emptyWorkspace, readWorkspace, writeWorkspace } from "@/lib/storage";
import { syncContacts } from "@/lib/contact-data";
import { Toast } from "@/components/toast";
import { MaviAvatar } from "@/components/mavi";
import { authRequest } from "@/lib/auth-client";
import type { Workspace } from "@/lib/types";
import { NO_ACCESS_TEXT } from "@/lib/access-state";
import { useSearchParams } from "next/navigation";
import { moveBrowserStorage } from "@/lib/legacy-names";
import { ACCESS_EVENT, firstWorkspace, isMine, sessionChanged, watchApi } from "@/lib/api-cache";
import { isLargeImage, mapStrings, marksOutsideProfile, unpackImages } from "@/lib/workspace-images";

// Before any component reads storage: move settings saved under the old
// Mavix names (see src/lib/legacy-names.ts).
moveBrowserStorage();
export type SaveState = "idle" | "saving" | "saved" | "error";
const Context = createContext<{
  data: Workspace;
  ready: boolean;
  draftScope: string;
  /** Large photos inside the workspace arrive after the rest: "brand" = only the Brand Hub waits for them. */
  imagesPending: false | "brand" | "all";
  /** Fetch those photos now (a page that shows them is open). */
  needImages: () => void;
  /** No access, or the workspace could not be loaded: this takes the place of the page. */
  stopped: ReactNode;
  /** Server-confirmed save status ("saved" only after the server accepted it). */
  saveState: SaveState;
  savedAt: number;
  save: (data: Workspace, message?: string) => Promise<boolean>;
  signedOut: boolean;
  logout: () => void;
  resume: () => void;
  deleteAccount: () => boolean;
}>({
  data: emptyWorkspace,
  ready: false,
  draftScope: "",
  imagesPending: false,
  needImages: () => {},
  stopped: null,
  saveState: "idle",
  savedAt: 0,
  save: async () => false,
  signedOut: false,
  logout: () => {},
  resume: () => {},
  deleteAccount: () => false,
});
export function WorkspaceProvider({
  children,
  demo = false,
}: {
  children: ReactNode;
  demo?: boolean;
}) {
  const [data, setData] = useState<Workspace>(() => ({
    ...structuredClone(emptyWorkspace),
    contacts: [],
    library: [],
    review: { ...emptyWorkspace.review, reviews: [] },
  }));
  const [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [toast, setToast] = useState("");
  const [draftScope, setDraftScope] = useState("");
  const [noAccess, setNoAccess] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState(0);
  const [conflict, setConflict] = useState(false);
  const version = useRef(0),
    busy = useRef(false),
    scope = useRef(""),
    role = useRef("MEMBER");
  const [imagesPending, setImagesPending] = useState<false | "brand" | "all">(false);
  // Photo → mark, for saving without sending the same photos again.
  const marks = useRef(new Map<string, string>()),
    images = useRef<Promise<void> | null>(null);
  const close = useCallback(() => setToast(""), []);
  syncContacts(data.contacts);
  useEffect(() => {
    if (demo) {
      setDraftScope("demo");
      try {
        const local = readWorkspace();
        setData(local);
        role.current = "OWNER";
        setReady(true);
      } catch {
        setData(structuredClone(emptyWorkspace));
        role.current = "OWNER";
        setReady(true);
        setError(
          "Opgeslagen testgegevens konden niet worden geladen. Je kunt met nieuwe voorbeeldgegevens verder.",
        );
      }
      return;
    }
    let active = true;
    watchApi();
    void firstWorkspace()
      .then(async (r) => {
        if (!isMine(r)) return;
        // The session ended (signed out elsewhere, or blocked).
        if (r.status === 401) return window.location.replace("/login?session=expired");
        const result = await r.json();
        if (!r.ok && result.access) {
          if (active) setNoAccess(true);
          return;
        }
        if (!r.ok) throw new Error(result.error || "Laden mislukt.");
        if (active) {
          show(result);
          setDraftScope(result.draftScope);
          scope.current = result.draftScope;
          setReady(true);
        }
      })
      .catch((e) => {
        if (active) setError(e instanceof TypeError ? "Geen verbinding met Mafix." : e.message);
      });
    function show(result: { data: Workspace; version: number; role: string }) {
      const known = new Map([...marks.current].map(([photo, mark]) => [mark, photo]));
      const { data: full, missing } = unpackImages(result.data, Object.fromEntries(known));
      setData(full);
      version.current = result.version;
      role.current = result.role;
      images.current = null;
      setImagesPending(!missing.length ? false : marksOutsideProfile(full) ? "all" : "brand");
    }
    // A server-side change (a Mavi proposal the user confirmed) asks for a
    // fresh copy, so the new drafts show up and the next save has the new version.
    const reload = () => {
      if (busy.current) return;
      fetch("/api/workspace?deel=tekst", { cache: "no-store" })
        .then(async (r) => {
          if (!isMine(r)) return;
          const result = await r.json();
          if (!r.ok || !active || busy.current || result.draftScope !== scope.current || result.version < version.current) return;
          show(result);
        })
        .catch(() => {});
    };
    // Any answer of the API can tell that the session ended or access was
    // withdrawn. Signed out: a message, so typed text can still be copied.
    const access = (e: Event) => {
      if ((e as CustomEvent<number>).detail === 403) setNoAccess(true);
      else setSessionEnded(true);
    };
    window.addEventListener(ACCESS_EVENT, access);
    window.addEventListener("mafix:workspace-reload", reload);
    return () => {
      active = false;
      window.removeEventListener(ACCESS_EVENT, access);
      window.removeEventListener("mafix:workspace-reload", reload);
    };
  }, [demo]);
  const needImages = useCallback(() => {
    if (images.current) return;
    images.current = fetch("/api/workspace?deel=beelden", { cache: "no-store" })
      .then(async (r) => {
        if (!isMine(r)) return;
        const result = await r.json();
        if (!r.ok) throw new Error(result.error || "Je foto's konden niet worden geladen.");
        for (const [mark, photo] of Object.entries(result.images as Record<string, string>)) marks.current.set(photo, mark);
        setData((d) => unpackImages(d, result.images).data);
        setImagesPending(false);
      })
      .catch(() => {
        images.current = null;
        setError("Je foto's konden niet worden geladen. Controleer je verbinding en laad de pagina opnieuw.");
      });
  }, []);
  // Otherwise in a quiet moment, so opening the Brand Hub later is instant.
  useEffect(() => {
    if (!imagesPending) return;
    if (imagesPending === "all") return needImages();
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const t = window.setTimeout(needImages, 4000);
    return () => window.clearTimeout(t);
  }, [imagesPending, needImages]);
  async function save(next: Workspace, message = "Wijzigingen opgeslagen") {
    if (!ready || busy.current) {
      setError("Wacht tot de vorige wijziging is opgeslagen.");
      return false;
    }
    if (role.current === "MEMBER") {
      setError("Je hebt geen toestemming om deze werkruimte te wijzigen.");
      return false;
    }
    busy.current = true;
    setError("");
    setConflict(false);
    setSaveState("saving");
    try {
      if (demo) {
        writeWorkspace(next);
        setData(next);
        setToast(message);
        setSaveState("saved");
        return true;
      }
      const response = await fetch("/api/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Mafix-Scope": draftScope },
        body: JSON.stringify({ data: mapStrings(next, (s) => (isLargeImage(s) && marks.current.get(s)) || s), version: version.current }),
      });
      if (!isMine(response)) return false;
      const result = await response.json().catch(() => ({}));
      // Another device or tab saved first: never overwrite their work. Other
      // 409s are rules (e.g. an unsubscribed contact): reloading would only
      // throw away the change, so no reload button for those.
      if (response.status === 409 && result.code === "version_conflict") setConflict(true);
      if (result.access) setNoAccess(true);
      if (!response.ok) throw new Error(result.error || "Opslaan mislukt.");
      version.current = result.version;
      setData(next);
      void rememberPhotos(next, marks.current);
      setToast(message);
      setSaveState("saved");
      setSavedAt(Date.now());
      return true;
    } catch (e) {
      // fetch itself failing (offline, connection reset) gives a browser
      // message in English; say what happened in plain Dutch.
      setError(e instanceof TypeError ? "Geen verbinding met Mafix. Je wijziging is niet opgeslagen; probeer het opnieuw." : e instanceof Error ? e.message : "Opslaan mislukt.");
      setSaveState("error");
      return false;
    } finally {
      busy.current = false;
    }
  }
  const latestSave = useRef(save);
  useEffect(() => {
    latestSave.current = save;
  });
  const failed = !ready && !!error;
  // One value until something in it changes: a message that appears or goes
  // does not draw every part of the page again.
  const value = useMemo(
    () => ({
      data,
      ready,
      draftScope,
      imagesPending,
      needImages,
      stopped: noAccess ? <NoAccess /> : failed ? <Unreachable /> : null,
      saveState,
      savedAt,
      save: (next: Workspace, message?: string) => latestSave.current(next, message),
      signedOut: false,
      logout: () => {
        if (demo) {
          stopDemo();
          return;
        }
        void authRequest("logout").catch((e) => setError(e.message));
      },
      resume: () => window.location.assign("/login"),
      deleteAccount: () => {
        setError("Gebruik de beveiligde verwijderprocedure. Er zijn geen gegevens verwijderd.");
        return false;
      },
    }),
    [data, ready, draftScope, imagesPending, needImages, noAccess, failed, saveState, savedAt, demo],
  );
  return (
    <Context.Provider
      value={value}
    >
      {demo && (
        <div className="demo-banner" role="status">
          <span className="demo-short">Testmodus — voorbeeldgegevens.</span>
          <span className="demo-long">
            Testmodus — voorbeeldgegevens, lokaal opgeslagen. AI-content is
            gesimuleerd. Koppelingen, facturatie en accountbeheer vereisen een
            echt account.
          </span>{" "}
          <button type="button" onClick={stopDemo}>
            Testmodus verlaten
          </button>
        </div>
      )}
      {error && (
        <div className="storage-error" role="alert">
          {error}
          {conflict && (
            <button type="button" onClick={() => window.location.reload()}>
              Nieuwste versie laden
            </button>
          )}
        </div>
      )}
      {sessionEnded && (
        <div className="storage-error" role="alert">
          Je bent uitgelogd. Log opnieuw in om verder te gaan.
          <a href="/login?session=expired" className="button secondary small">
            Inloggen
          </a>
        </div>
      )}
      {children}
      {toast && <Toast message={toast} onClose={close} />}
    </Context.Provider>
  );
}
function Unreachable() {
  return (
    <div className="ws-boot" role="status" aria-live="polite">
      <strong>Je werkruimte is even niet bereikbaar</strong>
      <p>Controleer je verbinding en probeer het opnieuw.</p>
      <button type="button" className="button secondary" onClick={() => window.location.reload()}>
        Opnieuw proberen
      </button>
    </div>
  );
}
/** New photos that were just saved: next time only their mark is sent. */
async function rememberPhotos(data: Workspace, known: Map<string, string>) {
  const fresh = new Set<string>();
  mapStrings(data, (s) => (isLargeImage(s) && !known.has(s) && fresh.add(s), s));
  for (const photo of fresh) {
    const hash = await window.crypto?.subtle?.digest("SHA-256", new TextEncoder().encode(photo));
    if (!hash) return;
    known.set(photo, "beeld:" + [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join(""));
  }
}
/** Everything someone without access sees. An invitation link can still be accepted here; that also waits for approval. */
function NoAccess() {
  const invite = useSearchParams().get("invite");
  const [state, setState] = useState<"" | "busy" | "done">("");
  const [error, setError] = useState("");
  async function accept() {
    setState("busy");
    setError("");
    const r = await fetch("/api/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "accept", token: invite }) }).catch(() => null);
    const b = await r?.json().catch(() => ({}));
    if (r?.ok) return setState("done");
    setState("");
    setError(b?.error || "Accepteren is niet gelukt. Probeer het opnieuw.");
  }
  return (
    <div className="ws-boot ws-access" role="status">
      <MaviAvatar size={56} />
      <strong>{NO_ACCESS_TEXT}</strong>
      {error && <p className="field-error">{error}</p>}
      {invite && state !== "done" && (
        <button type="button" className="button primary" disabled={state === "busy"} onClick={() => void accept()}>
          Uitnodiging accepteren
        </button>
      )}
      <button type="button" className="button secondary" onClick={() => void authRequest("logout").catch(() => window.location.reload())}>
        Uitloggen
      </button>
    </div>
  );
}
export const useWorkspace = () => useContext(Context);
