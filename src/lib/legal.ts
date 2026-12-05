// Facts about the legal entity behind Mavix, used by every legal page.
// Fill these in once they are confirmed; until then the pages say plainly
// that the detail follows, instead of showing an invented value.
export const LEGAL = {
  /** Legal name of the company that operates Mavix. */
  entity: "Webbo Solutions (eenmanszaak), handelend onder de naam Mavix" as string | null,
  /** KvK (Chamber of Commerce) number. */
  kvk: "91819423" as string | null,
  /** Registered business address. */
  address: "Pieter A. van Heijningestraat 131, 1035 SZ Amsterdam" as string | null,
  /** E-mail address for privacy questions and deletion requests. */
  privacyEmail: "support@webbo-solutions.nl" as string | null,
  /** Date the texts were last changed (shown on every legal page). */
  updated: "23 november 2026",
  /** Same date for the English pages. */
  updatedEn: "23 November 2026",
};

export const LEGAL_PAGES = [
  { href: "/privacy", label: "Privacybeleid" },
  { href: "/voorwaarden", label: "Algemene voorwaarden" },
  { href: "/verwerkersovereenkomst", label: "Verwerkersovereenkomst" },
  { href: "/cookies", label: "Cookiebeleid" },
  { href: "/gegevens-verwijderen", label: "Gegevens verwijderen" },
] as const;
