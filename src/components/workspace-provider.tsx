"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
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

// Before any component reads storage: move settings saved under the old
// Mavix names (see src/lib/legacy-names.ts).
moveBrowserStorage();
export type SaveState = "idle" | "saving" | "saved" | "error";
const Context = createContext<{
  data: Workspace;
  ready: boolean;
  draftScope: string;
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
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState(0);
  const [conflict, setConflict] = useState(false);
  const version = useRef(0),
    busy = useRef(false),
    scope = useRef(""),
    role = useRef("MEMBER");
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
    fetch("/api/workspace", { cache: "no-store" })
      .then(async (r) => {
        const result = await r.json();
        if (!r.ok && result.access) {
          if (active) setNoAccess(true);
          return;
        }
        if (!r.ok) throw new Error(result.error || "Laden mislukt.");
        if (active) {
          setData(result.data);
          setDraftScope(result.draftScope);
          scope.current = result.draftScope;
          version.current = result.version;
          role.current = result.role;
          setReady(true);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    // A server-side change (a Mavi proposal the user confirmed) asks for a
    // fresh copy, so the new drafts show up and the next save has the new version.
    const reload = () => {
      if (busy.current) return;
      fetch("/api/workspace", { cache: "no-store" })
        .then(async (r) => {
          const result = await r.json();
          if (!r.ok || !active || busy.current || result.draftScope !== scope.current || result.version < version.current) return;
          setData(result.data);
          version.current = result.version;
          role.current = result.role;
        })
        .catch(() => {});
    };
    window.addEventListener("mafix:workspace-reload", reload);
    return () => {
      active = false;
      window.removeEventListener("mafix:workspace-reload", reload);
    };
  }, [demo]);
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
        body: JSON.stringify({ data: next, version: version.current }),
      });
      const result = await response.json().catch(() => ({}));
      // Another device or tab saved first: never overwrite their work. Other
      // 409s are rules (e.g. an unsubscribed contact): reloading would only
      // throw away the change, so no reload button for those.
      if (response.status === 409 && result.code === "version_conflict") setConflict(true);
      if (result.access) setNoAccess(true);
      if (!response.ok) throw new Error(result.error || "Opslaan mislukt.");
      version.current = result.version;
      setData(next);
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
  return (
    <Context.Provider
      value={{
        data,
        ready,
        draftScope,
        saveState,
        savedAt,
        save,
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
          setError(
            "Gebruik de beveiligde verwijderprocedure. Er zijn geen gegevens verwijderd.",
          );
          return false;
        },
      }}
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
      {noAccess ? (
        <NoAccess />
      ) : ready ? (
        children
      ) : (
        <div className="ws-boot" role="status" aria-live="polite">
          {error ? (
            <>
              <strong>Je werkruimte is even niet bereikbaar</strong>
              <p>Controleer je verbinding en probeer het opnieuw.</p>
              <button type="button" className="button secondary" onClick={() => window.location.reload()}>
                Opnieuw proberen
              </button>
            </>
          ) : (
            <>
              <MaviAvatar size={48} state="thinking" />
              <p>Je werkruimte wordt geladen…</p>
            </>
          )}
        </div>
      )}
      {toast && <Toast message={toast} onClose={close} />}
    </Context.Provider>
  );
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
