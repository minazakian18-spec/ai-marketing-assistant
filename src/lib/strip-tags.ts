// Removes HTML tags from text of strangers (e-mails, websites) in one pass.
//
// No regular expressions over the whole text: something like /<[^>]+>/ looks
// again from every "<", so a message full of "<" would keep the server busy
// for minutes. Here every part of the text is read a fixed number of times.
export function stripTags(html: string, o: { drop?: string[]; replace?: (tag: string, closing: boolean) => string } = {}): string {
  const out: string[] = [];
  const unclosed = new Set<string>();
  // First end marker from `from`; a marker that is missing is searched only once.
  const after = (key: string, end: RegExp, from: number) => {
    if (unclosed.has(key)) return -1;
    end.lastIndex = from;
    const m = end.exec(html);
    if (!m) unclosed.add(key);
    return m ? m.index + m[0].length : -1;
  };
  let at = 0;
  for (;;) {
    const open = html.indexOf("<", at);
    if (open < 0) break;
    out.push(html.slice(at, open));
    if (html.startsWith("<!--", open)) {
      const end = after("!--", /-->/g, open + 4);
      if (end > 0) {
        at = end;
        continue;
      }
    }
    // As in a browser: "1 < 2" is text, a tag starts with a letter, "/", "!" or "?".
    if (!/[a-z/!?]/i.test(html[open + 1] || "")) {
      out.push("<");
      at = open + 1;
      continue;
    }
    const close = html.indexOf(">", open + 1);
    if (close < 0) {
      at = open;
      break;
    }
    const m = /^<(\/?)([a-z][a-z0-9]{0,20})(?![a-z0-9])/i.exec(html.slice(open, open + 24));
    const name = m ? m[2].toLowerCase() : "";
    at = close + 1;
    if (name && !m![1] && o.drop?.includes(name)) {
      const end = after(name, new RegExp(`</${name}>`, "gi"), at);
      if (end > 0) at = end;
    }
    out.push(o.replace?.(name, !!m?.[1]) ?? "");
  }
  return out.join("") + html.slice(at);
}
/** Runs of spaces and tabs become one, none before a line end, at most one empty line. */
export const tidyLines = (s: string) =>
  s
    .replace(/[ \t]+/g, (run) => (run.length > 1 ? " " : run))
    .replace(/[ \t]\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
