// Draait in de browser: meet wat op een telefoon mis kan gaan.
export type Meting = { bedekt: string[]; afgekapt: string[]; breder: number; buiten: string[]; klein: string[]; velden: string[] };
/** `binnen`: meet alleen in dit venster of menu. */
export function meten(binnen?: string): Meting {
  const grens = binnen ? document.querySelector(binnen) : null;
  const W = document.documentElement.clientWidth;
  const naam = (e: Element) => {
    const t = (e.getAttribute("aria-label") || (e as HTMLElement).innerText || (e as HTMLInputElement).placeholder || "").trim().replace(/\s+/g, " ").slice(0, 32);
    const c = typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).slice(0, 3).join(".") : "";
    return e.tagName.toLowerCase() + c + (t ? " '" + t + "'" : "");
  };
  const zichtbaar = (e: Element) => {
    if (e.closest("[inert],[hidden],[aria-hidden=true]")) return false;
    // In een dichtgeklapt blok (details).
    if (!e.checkVisibility()) return false;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (r.width < 2 || r.height < 2 || s.visibility !== "visible" || s.pointerEvents === "none") return false;
    for (let p: Element | null = e; p; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (ps.opacity === "0") return false;
      // Alleen voor schermlezers: tot 1 pixel weggeknipt.
      if (ps.overflow === "hidden" && p.clientWidth <= 1 && p.clientHeight <= 1) return false;
    }
    return true;
  };
  // Een strook die bewust zijwaarts schuift (tabbladen) mag buiten beeld lopen;
  // een venster dat op en neer schuift mag dat zijwaarts niet ook.
  const schuift = (e: Element) => {
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if ((s.overflowX === "auto" || s.overflowX === "scroll") && p.scrollWidth > p.clientWidth + 1 && p.scrollHeight <= p.clientHeight + 24) return true;
    }
    return false;
  };
  const buiten: string[] = [], klein: string[] = [], velden: string[] = [], bedekt: string[] = [], afgekapt: string[] = [];
  for (const e of document.querySelectorAll("body *")) {
    if (grens && !grens.contains(e)) continue;
    if (!zichtbaar(e)) continue;
    const r = e.getBoundingClientRect();
    if ((r.right > W + 1.5 || r.left < -1.5) && !schuift(e) && getComputedStyle(e).position !== "fixed" && !(e.parentElement && e.parentElement.getBoundingClientRect().right > W + 1.5)) buiten.push(naam(e) + " " + Math.round(r.left) + ".." + Math.round(r.right));
    if (e.matches("button,a[href],input,select,textarea,summary,[role=button],[role=tab],[role=menuitem],[role=switch],[role=option]")) {
      // Links midden in een zin zijn vrijgesteld (WCAG 2.5.8).
      if (e.tagName === "A" && getComputedStyle(e).display === "inline" && e.parentElement && (e.parentElement.innerText || "").trim().length > ((e as HTMLElement).innerText || "").trim().length + 3) continue;
      let doel: Element = e;
      // Tikken op het label van een veld is hetzelfde als tikken op het veld.
      if (e.matches("input")) doel = e.closest("label") || (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)) || e;
      const d = doel.getBoundingClientRect();
      // Een groter raakvlak via ::before/::after telt mee.
      let w = Math.max(d.width, r.width), h = Math.max(d.height, r.height);
      for (const ps of ["::before", "::after"]) {
        const s = getComputedStyle(doel, ps);
        if (s.content !== "none" && s.position === "absolute" && s.pointerEvents !== "none") { w = Math.max(w, parseFloat(s.width) || 0); h = Math.max(h, parseFloat(s.height) || 0); }
      }
      if (w < 43.5 || h < 43.5) klein.push(naam(e) + " " + Math.round(w) + "x" + Math.round(h));
    }
    if (e.matches("input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=hidden]),select,textarea,[contenteditable=true]") && parseFloat(getComputedStyle(e).fontSize) < 15.99) velden.push(naam(e) + " " + getComputedStyle(e).fontSize);
  }
  // Elke knop naar het midden schuiven en kijken of een tik daar echt op die
  // knop komt, en of de tekst erin past.
  const begin = [...document.querySelectorAll("*")].filter((e) => e.scrollHeight > e.clientHeight || e.scrollWidth > e.clientWidth).map((e) => [e, e.scrollLeft, e.scrollTop] as const);
  for (const e of document.querySelectorAll<HTMLElement>("button,a[href],input,select,textarea,summary")) {
    if ((grens && !grens.contains(e)) || !zichtbaar(e) || getComputedStyle(e).display === "inline") continue;
    e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    const r = e.getBoundingClientRect();
    const boven = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (boven && !e.contains(boven) && !boven.contains(e) && !(e.closest("label") && e.closest("label")!.contains(boven))) bedekt.push(naam(e) + " door " + naam(boven));
    if (e.matches("button,a.button")) {
      // De tekst zelf meten; een glans die over een drukke knop schuift telt niet.
      const tekst = document.createRange();
      tekst.selectNodeContents(e);
      const stuk = [...tekst.getClientRects()].find((x) => x.width > 1 && (x.right > r.right + 2 || x.left < r.left - 2));
      if (stuk && ![...e.querySelectorAll("*")].some((k) => getComputedStyle(k).position === "absolute" || getComputedStyle(k).textOverflow === "ellipsis")) afgekapt.push(naam(e) + " tekst over de rand");
    }
  }
  for (const [e, left, top] of begin) e.scrollTo({ left, top, behavior: "instant" });
  return { breder: document.documentElement.scrollWidth - W, buiten, klein, velden, bedekt, afgekapt };
}
