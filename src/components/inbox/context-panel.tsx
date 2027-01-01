"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { Mavi } from "@/components/mavi";
import { IconButton } from "@/components/ui";
import { capabilities } from "@/lib/inbox/shared";
import { messageTime, windowLabel } from "./format";
import type { ConversationPatch, Detail } from "./thread";

// Who this customer is, as one plain list: what is unknown is left out, and a
// part without content takes a single line.
const STATUS_TEXT = { open: "Open", pending: "In afwachting", resolved: "Afgehandeld" };

function Line({ name, children }: { name: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function ContextPanel({
  detail,
  account = "",
  demo = false,
  onClose,
  onUpdate,
  onSummary,
}: {
  detail: Detail | null;
  /** Name of the connected account or page this conversation runs through. */
  account?: string;
  /** Test mode: the summary is a fixed example. */
  demo?: boolean;
  onClose: () => void;
  onUpdate: (patch: ConversationPatch) => void;
  onSummary: () => Promise<string | null>;
}) {
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [label, setLabel] = useState("");
  const id = detail?.conversation.id;
  useEffect(() => {
    setSummary("");
    setError("");
    setLabel("");
  }, [id]);

  if (!detail) return null;

  const { conversation: c, capabilities: caps, window: win, contact } = detail;
  const notes = detail.messages.filter((m) => m.direction === "note").slice(-3).reverse();
  const lastIn = [...detail.messages].reverse().find((m) => m.direction === "inbound");
  const lastOut = [...detail.messages].reverse().find((m) => m.direction === "outbound" && m.status !== "failed");
  const first = detail.hasMore ? null : detail.messages[0];
  const assignee = detail.members.find((m) => m.userId === c.assignedUserId);
  const channel = capabilities[c.channel].label;

  async function summarize() {
    setBusy(true);
    setError("");
    try {
      setSummary((await onSummary()) || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mafix kon geen samenvatting maken.");
    } finally {
      setBusy(false);
    }
  }
  function addLabel(e: FormEvent) {
    e.preventDefault();
    const next = label.trim().slice(0, 30);
    if (!next || c.labels.includes(next) || c.labels.length >= 10) return;
    onUpdate({ labels: [...c.labels, next] });
    setLabel("");
  }

  return (
    <aside className="ib-context" aria-label="Klantgegevens" key={c.id}>
      <header>
        <h2 title={c.contact.name}>{c.contact.name}</h2>
        <IconButton label="Klantgegevens sluiten" className="ib-context-close" onClick={onClose}>
          <X size={16} />
        </IconButton>
      </header>
      <dl className="ib-facts">
        <Line name="Kanaal">{channel}</Line>
        <Line name="Account">{c.contact.handle !== c.contact.name && c.contact.handle}</Line>
        <Line name="E-mail">{contact?.email || c.contact.email}</Line>
        <Line name="Telefoon">{contact?.phone || c.contact.phone}</Line>
        <Line name="Bedrijf">{contact?.company}</Line>
        <Line name="Contact">{contact && <Link href="/contacten">{contact.name}</Link>}</Line>
        <Line name="Via">{account}</Line>
        <Line name="Status">{STATUS_TEXT[c.status]}</Line>
        <Line name="Toegewezen">{assignee?.name}</Line>
        <Line name="Antwoorden">
          {win.applies && (win.open ? "Kan " + windowLabel(win.closesAt) : caps.templates ? "Alleen met een goedgekeurde tekst" : "Kan nu niet, de 24 uur zijn voorbij")}
        </Line>
        <Line name="Laatste bericht">{lastIn && messageTime(lastIn.createdAt)}</Line>
        <Line name="Laatste antwoord">{lastOut && messageTime(lastOut.createdAt)}</Line>
        <Line name="Gestart">{first && messageTime(first.createdAt)}</Line>
      </dl>

      <section>
        <h3>Labels</h3>
        {c.labels.length > 0 && (
          <ul className="ib-labels">
            {c.labels.map((l) => (
              <li key={l}>
                {l}
                <button type="button" aria-label={"Label " + l + " verwijderen"} onClick={() => onUpdate({ labels: c.labels.filter((x) => x !== l) })}>
                  <X size={12} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form className="ib-label-form" onSubmit={addLabel}>
          <label className="sr-only" htmlFor="ib-label">
            Label toevoegen
          </label>
          <input id="ib-label" value={label} maxLength={30} placeholder="Label toevoegen" onChange={(e) => setLabel(e.target.value)} />
          {label.trim() && (
            <button type="submit" className="ib-link">
              Toevoegen
            </button>
          )}
        </form>
      </section>

      <section>
        <h3>Notities</h3>
        {notes.length ? (
          <ul className="ib-notes">
            {notes.map((n) => (
              <li key={n.id}>
                <p>{n.body}</p>
                <small>
                  {n.author} · {messageTime(n.createdAt)}
                </small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ib-muted">Nog geen notities</p>
        )}
      </section>

      <section>
        <h3>Samenvatting</h3>
        {summary ? (
          <>
            {demo && <p className="ib-muted">Vaste voorbeeldtekst van de testmodus.</p>}
            <p className="ib-summary">{summary}</p>
          </>
        ) : (
          <button type="button" className="ib-link ib-summarize" disabled={busy} onClick={() => void summarize()}>
            <Mavi size={15} state={busy ? "thinking" : "idle"} />
            {busy ? "Mafix vat samen…" : "Samenvatten met Mafix"}
          </button>
        )}
        {error && (
          <p className="ib-error" role="alert">
            {error}
          </p>
        )}
      </section>
    </aside>
  );
}
