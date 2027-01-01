"use client";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { MenuLayer } from "@/components/mobile/menu-layer";
import { PERIODS, daysLabel, isDay, isPeriod, isoDay, periodLabel, periodProblem, periodRange, shiftDay, typedDay, writtenDay, type Period } from "@/lib/dashboard-metrics";
import "@/app/period-picker.css";

// Choose a reporting period: a ready-made one, or a begin and end date picked
// in the calendar or typed. Reusable: it only knows the period and a callback.

const WEEKDAYS = ["ma", "di", "wo", "do", "vr", "za", "zo"];
const utc = (day: string) => new Date(day + "T00:00:00Z");
const text = (day: string, parts: Intl.DateTimeFormatOptions) => utc(day).toLocaleDateString("nl-NL", { timeZone: "UTC", ...parts });
const firstOf = (day: string) => day.slice(0, 8) + "01";
const nextMonth = (month: string, n: 1 | -1) => firstOf(shiftDay(month, n > 0 ? 31 : -1));
/** Monday = 0. */
const weekday = (day: string) => (utc(day).getUTCDay() + 6) % 7;

function Calendar({ month, from, to, today, onMonth, onPick }: { month: string; from: string; to: string; today: string; onMonth: (m: string) => void; onPick: (day: string) => void }) {
  const grid = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState(to || today);
  const moved = useRef(false);
  const last = shiftDay(nextMonth(month, 1), -1);
  const active = firstOf(cursor) === month ? cursor : from && firstOf(from) === month ? from : month;
  const weeks: string[][] = [];
  for (let d = shiftDay(month, -weekday(month)); d <= last; d = shiftDay(d, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => shiftDay(d, i)));
  useEffect(() => {
    if (moved.current) grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
    moved.current = false;
  }, [cursor, month]);
  function key(e: KeyboardEvent, day: string) {
    const steps: Record<string, string> = { ArrowLeft: shiftDay(day, -1), ArrowRight: shiftDay(day, 1), ArrowUp: shiftDay(day, -7), ArrowDown: shiftDay(day, 7), Home: shiftDay(day, -weekday(day)), End: shiftDay(day, 6 - weekday(day)), PageUp: shiftDay(day, -28), PageDown: shiftDay(day, 28) };
    const goal = steps[e.key];
    if (!goal) return;
    e.preventDefault();
    const next = goal > today ? today : goal;
    moved.current = true;
    setCursor(next);
    if (firstOf(next) !== month) onMonth(firstOf(next));
  }
  return (
    <div className="pp-cal">
      <div className="pp-cal-head">
        <button type="button" aria-label="Vorige maand" onClick={() => onMonth(nextMonth(month, -1))}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <strong aria-live="polite">{text(month, { month: "long", year: "numeric" })}</strong>
        <button type="button" aria-label="Volgende maand" disabled={nextMonth(month, 1) > today} onClick={() => onMonth(nextMonth(month, 1))}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
      <div role="grid" aria-label="Dagen" ref={grid}>
        <div role="row" className="pp-week is-names">
          {WEEKDAYS.map((d) => <span key={d} role="columnheader">{d}</span>)}
        </div>
        {weeks.map((week) => (
          <div role="row" className="pp-week" key={week[0]}>
            {week.map((day) =>
              firstOf(day) !== month ? (
                <span role="gridcell" key={day} />
              ) : (
                <span role="gridcell" key={day} aria-selected={day === from || day === to} className={(from && to && day >= from && day <= to ? "is-in" : "") + (day === from ? " is-from" : "") + (day === to ? " is-to" : "")}>
                  <button type="button" tabIndex={day === active ? 0 : -1} disabled={day > today} aria-label={text(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} aria-current={day === today ? "date" : undefined} onClick={() => { setCursor(day); onPick(day); }} onKeyDown={(e) => key(e, day)}>
                    {Number(day.slice(8))}
                  </button>
                </span>
              ),
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Panel({ value, onChange, onClose }: { value: Period; onChange: (p: Period) => void; onClose: () => void }) {
  const today = isoDay(Date.now());
  const now = periodRange(value);
  const start = { from: now.from ?? "", to: now.from ? now.to : "" };
  const [days, setDays] = useState(start);
  const [typed, setTyped] = useState({ from: start.from && writtenDay(start.from), to: start.to && writtenDay(start.to) });
  const [month, setMonth] = useState(firstOf(now.to));
  // After the first tap in the calendar the next one chooses the end.
  const [half, setHalf] = useState(false);
  const [problem, setProblem] = useState("");
  function choose(from: string, to: string) {
    setDays({ from, to });
    setTyped({ from: writtenDay(from), to: writtenDay(to) });
    setProblem("");
  }
  function pick(day: string) {
    if (!half || !days.from) choose(day, day);
    else choose(day < days.from ? day : days.from, day < days.from ? days.from : day);
    setHalf(!half);
  }
  function type(which: "from" | "to", text: string) {
    const day = typedDay(text);
    setTyped({ ...typed, [which]: text });
    setDays({ ...days, [which]: day });
    setProblem("");
    setHalf(false);
    if (day && day <= today) setMonth(firstOf(day));
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    const wrong = periodProblem(days.from, days.to, today);
    if (wrong) return setProblem(wrong);
    onChange(`${days.from}..${days.to}`);
    onClose();
  }
  const ok = isDay(days.from) && isDay(days.to) && days.from <= days.to;
  return (
    <>
      <ul className="pp-presets" aria-label="Snelle keuzes">
        {PERIODS.map((p) => (
          <li key={p.id}>
            <button type="button" aria-pressed={value === p.id} onClick={() => { onChange(p.id); onClose(); }}>
              {p.label}
              {value === p.id && <Check size={15} aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ul>
      <form className="pp-custom" onSubmit={submit} noValidate>
        <div className="pp-fields">
          {(["from", "to"] as const).map((which) => (
            <label key={which}>
              <span>{which === "from" ? "Van" : "Tot en met"}</span>
              <input type="text" autoComplete="off" placeholder="dd-mm-jjjj" maxLength={20} value={typed[which]} aria-invalid={!!problem || undefined} aria-describedby={problem ? "pp-problem" : undefined} onChange={(e) => type(which, e.target.value)} />
            </label>
          ))}
        </div>
        <Calendar month={month} from={days.from} to={days.to} today={today} onMonth={setMonth} onPick={pick} />
        {problem && <p className="pp-problem" id="pp-problem" role="alert">{problem}</p>}
        <div className="pp-foot">
          <span>{ok ? daysLabel(days.from, days.to) : ""}</span>
          <button type="submit" className="button primary">Toepassen</button>
        </div>
      </form>
    </>
  );
}

export function PeriodPicker({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node) && !panel.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      button.current?.focus({ preventScroll: true });
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", key, true);
    const focus = window.setTimeout(() => (panel.current?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? panel.current?.querySelector<HTMLElement>("input"))?.focus({ preventScroll: true }), 0);
    return () => {
      window.clearTimeout(focus);
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", key, true);
    };
  }, [open]);
  const label = periodLabel(value);
  return (
    <div className="pp" ref={root}>
      <button type="button" ref={button} className="button secondary pp-button" aria-haspopup="dialog" aria-expanded={open} aria-label={"Periode: " + label} onClick={() => setOpen(!open)}>
        <CalendarDays size={15} aria-hidden="true" />
        <span>{label}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <MenuLayer root={root} onClose={close}>
          <div className={"pp-panel" + (isPeriod(value) ? "" : " is-custom")} role="dialog" aria-label="Periode kiezen" ref={panel}>
            <Panel value={value} onChange={onChange} onClose={close} />
          </div>
        </MenuLayer>
      )}
    </div>
  );
}
