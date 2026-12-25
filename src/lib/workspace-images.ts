// Photos that are stored as text inside the workspace (Brand Hub photos, old
// posts) can be 1.5 MB together. They would travel with every start of the app
// and every save. On the wire each one is therefore replaced by a short mark,
// its fingerprint; the photos themselves are fetched once, apart, and a save
// only sends new ones. What is stored in the database does not change.

export const IMAGE_MARK = /^beeld:[0-9a-f]{64}$/;
/** Shorter pictures (a logo, an icon) stay where they are. */
const LARGE = 40_000;
export const isLargeImage = (v: unknown): v is string => typeof v === "string" && v.length > LARGE && v.startsWith("data:image/");

/** Copy of `value` with every string changed by `change`; parts without a change stay the same object. */
export function mapStrings<T>(value: T, change: (s: string) => string): T {
  if (typeof value === "string") return change(value) as T;
  if (Array.isArray(value)) {
    const next = value.map((v) => mapStrings(v, change));
    return next.some((v, i) => v !== value[i]) ? (next as T) : value;
  }
  if (value && typeof value === "object") {
    let next: Record<string, unknown> | null = null;
    for (const [k, v] of Object.entries(value)) {
      const n = mapStrings(v, change);
      if (n !== v) (next ??= { ...(value as Record<string, unknown>) })[k] = n;
    }
    return (next as T) ?? value;
  }
  return value;
}

/** Photos → marks. `images` holds mark → photo. */
export function packImages<T>(data: T, fingerprint: (s: string) => string): { data: T; images: Record<string, string> } {
  const images: Record<string, string> = {};
  return {
    data: mapStrings(data, (s) => {
      if (!isLargeImage(s)) return s;
      const mark = "beeld:" + fingerprint(s);
      images[mark] = s;
      return mark;
    }),
    images,
  };
}

/** Marks → photos. Unknown marks are listed in `missing` and left as they are. */
export function unpackImages<T>(data: T, images: Record<string, string>): { data: T; missing: string[] } {
  const missing: string[] = [];
  return {
    data: mapStrings(data, (s) => {
      if (!IMAGE_MARK.test(s)) return s;
      if (Object.hasOwn(images, s)) return images[s];
      missing.push(s);
      return s;
    }),
    missing,
  };
}

/** Are there marks outside the Brand Hub, so in posts or e-mails that every page can show? */
export function marksOutsideProfile(data: object): boolean {
  let found = false;
  mapStrings({ ...data, profile: null }, (s) => ((found ||= IMAGE_MARK.test(s)), s));
  return found;
}
