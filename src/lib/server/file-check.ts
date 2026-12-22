import "server-only";

// What a file really is, from its first bytes. The type and name the browser
// sends are only a claim. Anything that does not match the claim is refused.

const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
const starts = (b: Uint8Array, ...bytes: number[]) => bytes.every((x, i) => b[i] === x);

const OOXML: Record<string, string> = {
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
};
/** Extension per accepted type; the stored name never uses the uploaded extension. */
export const EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg",
  "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "audio/mpeg": "mp3",
  "application/pdf": "pdf", "text/plain": "txt", "text/csv": "csv", ...OOXML,
};

const isText = (b: Uint8Array) => !b.includes(0);

/** An SVG is a small program: scripts, event handlers and outside content are refused. */
export function unsafeSvg(text: string) {
  const t = text.replace(/&#x?[0-9a-f]+;?/gi, (m) => {
    const n = /^&#x/i.test(m) ? parseInt(m.slice(3), 16) : parseInt(m.slice(2), 10);
    return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
  });
  if (!/<svg[\s>]/i.test(t)) return true;
  return /<\s*(?:[\w-]+:)?(script|foreignobject|iframe|object|embed|handler|set|animate\w*)\b/i.test(t) || /<!ENTITY/i.test(t) || /[\s"'/]on[a-z]+\s*=/i.test(t) || /(javascript|vbscript)\s*:/i.test(t.replace(/[\s\u0000-\u001f]+/g, "")) || /(?:href|src)\s*=\s*["']?\s*(?!["'#\s]|data:image\/(?:png|jpeg|webp|gif);)/i.test(t) || /@import|url\(\s*["']?\s*(?!["'#\s]|data:image\/(?:png|jpeg|webp|gif);)/i.test(t);
}

/** True when the first bytes (at least 512, or the whole file) fit the claimed type. */
export function matchesType(type: string, head: Uint8Array): boolean {
  switch (type) {
    case "image/jpeg": return starts(head, 0xff, 0xd8, 0xff);
    case "image/png": return starts(head, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "image/gif": return /^GIF8[79]a/.test(ascii(head, 0, 6));
    case "image/webp": return ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WEBP";
    case "video/mp4":
    case "video/quicktime": return ["ftyp", "moov", "mdat", "wide", "free"].includes(ascii(head, 4, 8));
    case "video/webm": return starts(head, 0x1a, 0x45, 0xdf, 0xa3);
    case "audio/mpeg": return ascii(head, 0, 3) === "ID3" || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
    case "application/pdf": return ascii(head, 0, Math.min(head.length, 1024)).includes("%PDF-");
    case "image/svg+xml":
    case "text/plain":
    case "text/csv": return isText(head);
    default: return type in OOXML && starts(head, 0x50, 0x4b, 0x03, 0x04);
  }
}

/** A reason to refuse this file, or null. */
export async function fileProblem(f: Blob): Promise<"type" | "svg" | null> {
  const head = new Uint8Array(await f.slice(0, 4096).arrayBuffer());
  if (!head.length || !matchesType(f.type, head)) return "type";
  if (f.type === "image/svg+xml" && (f.size > 1_000_000 || unsafeSvg(await f.text()))) return "svg";
  return null;
}
