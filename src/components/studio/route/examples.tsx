import type { RouteStyle } from "@/lib/content-route";

// The fixed examples in step 2: drawn here, the same for every customer, no
// AI and no downloads. One scene (400 x 711) per kind of business and style;
// a post and an e-mail show the middle of it.

export type Kind = "horeca" | "winkel" | "dienst";
export type Shape = "post" | "story" | "email";

/** The kind of business the examples fit. */
export function kindOf(p: { businessType?: string; industry?: string }): Kind {
  const t = ((p.businessType || "") + " " + (p.industry || "")).toLowerCase();
  if (/restaurant|caf|horeca|pizz|bakker|lunch|eet|food|catering|bar\b|koffie|ijs/.test(t)) return "horeca";
  if (/winkel|shop|store|mode|kleding|retail|bloem|boek|interieur|juwel|sieraad|cadeau|super/.test(t)) return "winkel";
  return "dienst";
}

const TEXT: Record<Kind, Record<RouteStyle, { line: string; price?: string; until?: string; subject: string; cta: string }>> = {
  horeca: {
    sfeer: { line: "Vrijdagavond, samen aan tafel", subject: "De avond begint hier", cta: "Reserveer" },
    aanbieding: { line: "Pizza met drankje", price: "€ 14,50", until: "t/m zondag", subject: "Pizza met drankje voor € 14,50", cta: "Bestel nu" },
    persoonlijk: { line: "Sara bakt elke ochtend vers", subject: "Maak kennis met Sara", cta: "Kom langs" },
    strak: { line: "Nieuw op de kaart", subject: "Nieuw op de kaart", cta: "Bekijk de kaart" },
    feestelijk: { line: "Wij bestaan 5 jaar!", subject: "Vier je het met ons mee?", cta: "Ik kom ook" },
    tip: { line: "Pizza over? Bak hem kort in de pan", subject: "Zo blijft je pizza krokant", cta: "Meer tips" },
  },
  winkel: {
    sfeer: { line: "Rust in huis", subject: "Nieuw: rust in huis", cta: "Bekijk" },
    aanbieding: { line: "Handgemaakte vaas", price: "€ 24,95", until: "zolang de voorraad strekt", subject: "Handgemaakte vaas voor € 24,95", cta: "Bekijk de vaas" },
    persoonlijk: { line: "Jamal zoekt het mooiste voor je uit", subject: "De keuze van Jamal", cta: "Kom langs" },
    strak: { line: "Vaas van klei", subject: "Nieuw: vaas van klei", cta: "Bekijk" },
    feestelijk: { line: "Feestweek in de winkel!", subject: "Kom je ook naar de feestweek?", cta: "Ik kom ook" },
    tip: { line: "Droogbloemen? Zet ze uit de zon", subject: "Zo blijven droogbloemen mooi", cta: "Meer tips" },
  },
  dienst: {
    sfeer: { line: "Even tijd voor jezelf", subject: "Even tijd voor jezelf", cta: "Plan een afspraak" },
    aanbieding: { line: "Kennismaking", price: "€ 35", until: "t/m vrijdag", subject: "Kennismaken voor € 35", cta: "Boek nu" },
    persoonlijk: { line: "Noor luistert eerst goed", subject: "Maak kennis met Noor", cta: "Stel je vraag" },
    strak: { line: "Nu ook in de avond", subject: "Nu ook in de avond open", cta: "Plan een afspraak" },
    feestelijk: { line: "Kom naar onze open dag!", subject: "Je bent uitgenodigd", cta: "Ik kom ook" },
    tip: { line: "Kom vijf minuten eerder, dan begin je rustig", subject: "Zo haal je meer uit je afspraak", cta: "Meer tips" },
  },
};
const COLOR: Record<Kind, string> = { horeca: "#b3261e", winkel: "#1f5f5b", dienst: "#3d3a8c" };

function Pizza() {
  return (
    <g>
      <ellipse cx="206" cy="366" rx="128" ry="126" fill="#000" opacity=".22" />
      <circle cx="200" cy="355" r="126" fill="#f4efe6" />
      <circle cx="200" cy="355" r="112" fill="#e7dfd0" />
      <circle cx="200" cy="355" r="106" fill="#d58a3a" />
      <circle cx="200" cy="355" r="101" fill="#e6a552" />
      <circle cx="200" cy="355" r="90" fill="#c8371f" />
      <g fill="#fbe3a6">
        <ellipse cx="164" cy="316" rx="27" ry="20" transform="rotate(-24 164 316)" />
        <ellipse cx="232" cy="308" rx="25" ry="18" transform="rotate(18 232 308)" />
        <ellipse cx="256" cy="362" rx="20" ry="26" />
        <ellipse cx="208" cy="362" rx="27" ry="21" transform="rotate(12 208 362)" />
        <ellipse cx="150" cy="376" rx="21" ry="25" transform="rotate(20 150 376)" />
        <ellipse cx="198" cy="418" rx="29" ry="17" transform="rotate(-8 198 418)" />
        <ellipse cx="246" cy="408" rx="16" ry="14" />
      </g>
      <g fill="#e2492c" stroke="#b52a14" strokeWidth="2">
        <circle cx="194" cy="296" r="13" />
        <circle cx="236" cy="338" r="13" />
        <circle cx="170" cy="348" r="14" />
        <circle cx="228" cy="390" r="13" />
        <circle cx="172" cy="402" r="12" />
      </g>
      <g fill="#3f7d3a">
        <path d="M200 326c18-16 34-9 36 2-14 10-28 8-36-2Z" />
        <path d="M188 384c-20-4-28 9-24 20 16 2 24-8 24-20Z" />
        <path d="M214 398c6 18 20 20 29 13-3-14-16-20-29-13Z" />
        <path d="M152 330c-5-14 4-23 15-21 3 13-4 20-15 21Z" />
      </g>
      <g stroke="#a7611f" strokeWidth="2.5" opacity=".55">
        <path d="M200 249v212M94 355h212M125 280l150 150M275 280 125 430" />
      </g>
    </g>
  );
}
function Vase() {
  return (
    <g>
      <ellipse cx="208" cy="468" rx="84" ry="10" fill="#000" opacity=".16" />
      <g fill="none" stroke="#6b5a3e" strokeWidth="4" strokeLinecap="round">
        <path d="M200 350c-4-44-26-76-52-104M200 350c2-52 10-92 24-128M200 350c10-34 34-62 64-80" />
      </g>
      <g fill="#7f9b6a">
        <path d="M148 246c-22-6-30-22-26-36 18 2 28 18 26 36ZM166 272c-22 4-34-6-37-20 17-5 31 3 37 20ZM184 302c-20 6-34 0-40-13 15-8 32-3 40 13Z" />
        <path d="M224 222c-10-20-4-36 10-42 10 15 5 33-10 42ZM216 254c12-18 28-20 39-11-7 16-23 21-39 11ZM212 286c-16-12-18-28-9-37 14 7 18 22 9 37Z" />
        <path d="M264 270c4-20 18-28 32-24-1 17-15 27-32 24ZM242 290c0-20 12-31 27-29 2 17-9 29-27 29ZM226 314c16-12 32-10 39 1-11 13-27 12-39-1Z" />
      </g>
      <path d="M176 336h48c-2 22 10 34 26 54 20 26 8 78-20 78h-60c-28 0-40-52-20-78 16-20 28-32 26-54Z" fill="#c4683f" />
      <path d="M206 336h18c-2 22 10 34 26 54 20 26 8 78-20 78h-24c36-28 30-62 14-84-10-14-16-28-14-48Z" fill="#a6512c" />
      <ellipse cx="200" cy="336" rx="25" ry="6" fill="#7d3a1d" />
      <path d="M143 410c36 10 78 10 114 0" fill="none" stroke="#f0d9c0" strokeWidth="5" opacity=".8" />
    </g>
  );
}
function Care() {
  return (
    <g>
      <ellipse cx="204" cy="454" rx="128" ry="10" fill="#000" opacity=".14" />
      <rect x="82" y="412" width="142" height="40" rx="18" fill="#f3ece2" />
      <rect x="88" y="376" width="130" height="38" rx="17" fill="#d9cbe8" />
      <rect x="94" y="342" width="118" height="36" rx="16" fill="#f8f4ee" />
      <path d="M94 360h118M88 395h130M82 432h142" stroke="#000" strokeOpacity=".07" strokeWidth="3" />
      <path d="M150 342c-4-30 8-46 24-54 10 20 2 42-24 54Z" fill="#7f9b6a" />
      <path d="M150 342c-18-12-34-10-44 2 14 12 30 12 44-2Z" fill="#96b081" />
      <rect x="244" y="330" width="58" height="122" rx="12" fill="#4b4797" />
      <rect x="244" y="330" width="20" height="122" rx="10" fill="#6561b4" />
      <rect x="252" y="372" width="42" height="48" rx="5" fill="#f8f4ee" />
      <path d="M260 388h26M260 398h18" stroke="#4b4797" strokeWidth="3" strokeLinecap="round" />
      <rect x="262" y="302" width="22" height="30" fill="#d8d3ea" />
      <path d="M256 302h34v-10c0-5-4-8-9-8h-29c-7 0-11 5-11 11h15Z" fill="#2f2b63" />
    </g>
  );
}
const PRODUCT = { horeca: Pizza, winkel: Vase, dienst: Care };

const PERSON: Record<Kind, { skin: string; shade: string; hair: string; shirt: string; apron: string }> = {
  horeca: { skin: "#eebb95", shade: "#dd9f76", hair: "#5b3420", shirt: "#f6f2ea", apron: "#33475b" },
  winkel: { skin: "#a66a43", shade: "#8d5533", hair: "#201714", shirt: "#e7c469", apron: "#1f5f5b" },
  dienst: { skin: "#d9a07a", shade: "#c2865f", hair: "#1f1a24", shirt: "#8f88d8", apron: "" },
};
function Person({ kind }: { kind: Kind }) {
  const c = PERSON[kind];
  const long = kind !== "winkel";
  return (
    <g>
      {long && <path transform="translate(0 30)" d="M134 262c-8-78 30-106 68-106s74 30 66 106c-3 34 6 58 14 78H120c10-22 17-44 14-78Z" fill={c.hair} />}
      <path d="M62 711c0-170 20-244 84-262 20-6 30-14 30-30h48c0 16 10 24 30 30 64 18 84 92 84 262Z" fill={c.shirt} />
      <path d="M176 366h48v56c0 16-10 28-24 28s-24-12-24-28Z" fill={c.shade} />
      <g transform="translate(0 30)">
      <path d="M150 268c0-44 20-66 50-66s50 22 50 66c0 56-22 104-50 104s-50-48-50-104Z" fill={c.skin} />
      {long ? <path d="M144 276c-2-56 20-84 58-84 36 0 58 28 54 84-12-10-20-26-24-44-18 14-52 22-70 16-4 12-10 22-18 28Z" fill={c.hair} /> : <path d="M146 268c-8-54 18-80 56-80 40 0 62 28 52 80-6-8-8-20-9-34-24 8-62 8-88-2-2 14-5 27-11 36Z" fill={c.hair} />}
      {kind === "winkel" && <path d="M156 304c4 46 24 72 44 72s40-26 44-72c-10 14-22 20-30 20-8-6-20-6-28 0-10 0-22-8-30-20Z" fill={c.hair} opacity=".92" />}
      <g fill="#2a1c18">
        <circle cx="181" cy="282" r="4.6" />
        <circle cx="219" cy="282" r="4.6" />
      </g>
      <g fill="none" strokeLinecap="round">
        <path d="M172 267c6-5 13-5 18-2M210 265c6-3 13-3 18 2" stroke={c.hair} strokeWidth="4" />
        <path d="M199 290c-3 8-5 13 2 15" stroke={c.shade} strokeWidth="4" />
        <path d="M182 322c9 12 27 12 36 0" stroke={kind === "winkel" ? "#f5e6dc" : "#a8443a"} strokeWidth="5" />
      </g>
      </g>
      {c.apron && (
        <>
          <path d="M160 452 148 520M240 452l12 68" stroke={c.apron} strokeWidth="13" />
          <path d="M130 516h140l16 195H114Z" fill={c.apron} />
          <rect x="164" y="584" width="72" height="52" rx="7" fill="#fff" opacity=".14" />
        </>
      )}
    </g>
  );
}

function Scene({ kind, style, shape }: { kind: Kind; style: RouteStyle; shape: Shape }) {
  const Product = PRODUCT[kind];
  const id = `vb-${kind}-${style}`;
  if (style === "aanbieding")
    return (
      <svg viewBox="0 0 400 711" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="400" height="711" fill={{ horeca: "#fbd9a5", winkel: "#dbe9e3", dienst: "#e6e2f7" }[kind]} />
        <circle cx="200" cy="352" r="184" fill="#fff" opacity=".45" />
        <Product />
      </svg>
    );
  if (style === "strak")
    return (
      <svg viewBox="0 0 400 711" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="400" height="711" fill="#eceae6" />
        <rect y="0" width="400" height="392" fill={{ horeca: "#dfe3e0", winkel: "#e2ddd4", dienst: "#dedfe8" }[kind]} />
        <g transform="translate(42 28) scale(.79)">
          <Product />
        </g>
      </svg>
    );
  if (style === "tip")
    return (
      <svg viewBox="0 0 400 711" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="400" height="711" fill={{ horeca: "#f4c95d", winkel: "#a9cdb8", dienst: "#b9b3e6" }[kind]} />
        <path d="M0 520 400 430v281H0Z" fill="#fff" opacity=".35" />
        <g transform={shape === "email" ? undefined : "translate(20 128) scale(.9)"}>
          <Product />
        </g>
      </svg>
    );
  if (style === "feestelijk") {
    const flags = ["#ffd45e", "#ffffff", "#ff8fa3", "#7fd8be"];
    return (
      <svg viewBox="0 0 400 711" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="400" height="711" fill={{ horeca: "#8f1f2f", winkel: "#17544f", dienst: "#37338a" }[kind]} />
        <circle cx="200" cy="340" r="190" fill="#fff" opacity=".12" />
        <path d="M-10 122Q200 196 410 122" fill="none" stroke="#fff" strokeWidth="3" opacity=".8" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const x = 12 + i * 51;
          const y = 130 + 30 * (1 - ((x + 16 - 200) / 200) ** 2);
          return <path key={i} d={`M${x} ${y}h34l-17 38Z`} fill={flags[i % 4]} />;
        })}
        <g transform="translate(36 62) scale(.82)">
          <Product />
        </g>
        {Array.from({ length: 34 }, (_, i) => {
          const x = (i * 157 + 23) % 400;
          const y = 190 + ((i * 97) % 330);
          return Math.hypot(x - 200, y - 353) < 118 ? null : <rect key={i} x={x} y={y} width="13" height="6" rx="2" fill={flags[i % 4]} transform={`rotate(${i * 47} ${x} ${y})`} />;
        })}
      </svg>
    );
  }
  const person = style === "persoonlijk";
  return (
    <svg viewBox="0 0 400 711" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id={id} cx="28%" cy="24%" r="95%">
          <stop offset="0" stopColor="#ffe2ad" stopOpacity={kind === "horeca" ? ".55" : ".7"} />
          <stop offset="1" stopColor="#ffe2ad" stopOpacity="0" />
        </radialGradient>
      </defs>
      {kind === "horeca" && !person && (
        <>
          <rect width="400" height="711" fill="#4a2d1d" />
          <path d="M0 96h400M0 214h400M0 332h400M0 450h400M0 568h400" stroke="#321c10" strokeWidth="5" />
          <path d="M40 40c80 14 150-8 260 6M20 156c120-16 200 12 340-4M30 510c90 14 220-10 340 6M60 632c80-12 190 10 280-2" stroke="#5d3a27" strokeWidth="4" fill="none" />
          <path d="m-30 424 128-46 52 190-128 46Z" fill="#e9dfcf" />
          <path d="m-16 440 104-38" stroke="#c9b99c" strokeWidth="4" />
          <circle cx="336" cy="196" r="50" fill="#f6efe2" opacity=".28" />
          <circle cx="336" cy="196" r="40" fill="#7d1830" />
          <ellipse cx="324" cy="184" rx="14" ry="9" fill="#a8405a" />
          <circle cx="78" cy="196" r="30" fill="#f8d48a" opacity=".3" />
          <circle cx="78" cy="196" r="19" fill="#fbeccb" />
          <circle cx="78" cy="196" r="6" fill="#ff9d2e" />
        </>
      )}
      {kind === "winkel" && !person && (
        <>
          <rect width="400" height="711" fill="#e9dccb" />
          <path d="M250 60h120v300H250Z" fill="#fff6e3" opacity=".75" transform="skewX(-10) translate(50 0)" />
          <path d="M60 110h96v130H60Z" fill="#f6eee1" stroke="#b79f7e" strokeWidth="6" />
          <path d="M76 214c18-46 30-50 42-22 8-16 14-14 24 22Z" fill="#c9a98a" />
          <path d="M0 470h400v241H0Z" fill="#a77a50" />
          <path d="M0 470h400v14H0Z" fill="#c4976a" />
          <path d="M0 560h400M0 640h400" stroke="#916741" strokeWidth="4" />
          <rect x="290" y="404" width="92" height="22" rx="3" fill="#5d7c86" />
          <rect x="282" y="426" width="104" height="22" rx="3" fill="#d9b25f" />
          <rect x="290" y="448" width="92" height="22" rx="3" fill="#8c4a3a" />
        </>
      )}
      {kind === "dienst" && !person && (
        <>
          <rect width="400" height="711" fill="#d6ddcf" />
          <circle cx="284" cy="204" r="92" fill="#eef2e9" />
          <circle cx="284" cy="204" r="92" fill="none" stroke="#b18d5f" strokeWidth="7" />
          <path d="M238 160 320 242M258 142l62 62" stroke="#fff" strokeWidth="8" opacity=".7" />
          <path d="M0 456h400v255H0Z" fill="#c9a983" />
          <path d="M0 456h400v12H0Z" fill="#dec29f" />
          <path d="M36 456c-22-90 0-170 22-214 16 60 18 150-6 214ZM44 456c-44-50-52-100-48-140 34 32 52 86 56 140ZM56 456c6-60 26-100 56-122 4 50-16 94-46 122Z" fill="#6f8f66" />
        </>
      )}
      {person && (
        <>
          <rect width="400" height="711" fill={{ horeca: "#d9a26b", winkel: "#cfe0d8", dienst: "#e9e3f4" }[kind]} />
          <path d="M0 178h400v12H0ZM0 330h400v12H0Z" fill="#000" opacity=".16" />
          <g opacity=".7">
            {kind === "horeca" ? (
              <path d="M20 178c0-26 18-36 38-36s38 10 38 36ZM300 178c0-26 18-36 38-36s38 10 38 36ZM14 330c0-28 20-40 44-40s44 12 44 40ZM306 330c0-28 18-40 40-40s40 12 40 40Z" fill="#8a4f24" />
            ) : kind === "winkel" ? (
              <path d="M20 118h26v60H20ZM54 100h30v78H54ZM308 110h34v68h-34ZM350 126h30v52h-30ZM24 262h60v68H24ZM312 276h66v54h-66Z" fill="#5f9188" />
            ) : (
              <path d="M28 178c-8-36 0-60 12-76 14 20 16 48 8 76ZM52 178c4-26 16-40 30-46 4 20-6 36-22 46ZM314 120h60v58h-60ZM24 290h70v40H24ZM322 262c16 0 30 14 30 34s-8 34-8 34h-44s-8-14-8-34 14-34 30-34Z" fill="#9d93cf" />
            )}
          </g>
        </>
      )}
      <rect width="400" height="711" fill={`url(#${id})`} />
      {person ? <Person kind={kind} /> : <Product />}
    </svg>
  );
}

/** One fixed example: this style, for this kind of business, in this shape. */
export function StyleExample({ style, kind, shape }: { style: RouteStyle; kind: Kind; shape: Shape }) {
  const t = TEXT[kind][style];
  const color = COLOR[kind];
  const label = { post: "post", story: "story", email: "e-mail" }[shape];
  if (shape === "email")
    return (
      <span className={"mr-ex is-email is-" + style} role="img" aria-label={`Voorbeeld van een ${label}: ${t.subject}`}>
        <span className="mr-ex-mailhead">
          <i style={{ background: color }} /> <b>{t.subject}</b>
        </span>
        <span className="mr-ex-mailpic">
          <Scene kind={kind} style={style} shape={shape} />
          {t.price && <em style={{ background: color }}>{t.price}</em>}
        </span>
        <span className="mr-ex-mailtext">
          {style === "tip" && <span className="mr-ex-tip" style={{ background: color }}>Tip</span>}
          <b>{t.line}</b>
          <i />
          <i />
          {style !== "sfeer" && style !== "strak" && <i />}
          {style === "persoonlijk" && <i />}
          <u style={{ background: color }}>{t.cta}</u>
        </span>
      </span>
    );
  return (
    <span className={"mr-ex is-" + shape + " is-" + style} role="img" aria-label={`Voorbeeld van een ${label}: ${[t.line, t.price, t.until].filter(Boolean).join(", ")}`}>
      <Scene kind={kind} style={style} shape={shape} />
      {shape === "story" && <span className="mr-ex-bar" />}
      <span className="mr-ex-text" style={style === "aanbieding" ? { background: color } : undefined}>
        {style === "tip" && <span className="mr-ex-tip" style={{ background: color }}>Tip</span>}
        {style === "strak" && <i style={{ background: color }} />}
        <b>{t.line}</b>
        {t.price && <strong>{t.price}</strong>}
        {t.until && <small>{t.until}</small>}
      </span>
    </span>
  );
}
