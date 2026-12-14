// Te lange bedrijfsnaam in de zijbalk inkorten: de eerste naam blijft heel,
// de volgende namen worden een letter met een punt ("Telepizza Amsterdam" →
// "Telepizza A."). Korte namen blijven ongewijzigd.
export const SHORT_NAME_MAX = 16;

export function shortName(name: string, max = SHORT_NAME_MAX) {
  const clean = name.trim().replace(/\s+/g, " ");
  if (clean.length <= max) return clean;
  const [first, ...rest] = clean.split(" ");
  if (!rest.length) return clean;
  return [first, ...rest.map((w) => w.charAt(0).toUpperCase() + ".")].join(" ");
}
