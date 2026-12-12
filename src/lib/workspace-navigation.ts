export type WorkspaceView = "overview" | "assist" | "auto" | "inbox";
export function workspaceView(
  tab: string | null,
  editing: boolean,
): WorkspaceView {
  if (editing) return "assist";
  if (tab === "create") return "assist";
  // "full" is a legacy tab value (from the old Full Autopilot mode) kept so old links still work.
  if (tab === "autopilot" || tab === "approvals" || tab === "full")
    return "auto";
  if (tab === "inbox" || tab === "berichten") return "inbox";
  return tab === "assist" || tab === "auto" ? tab : "overview";
}
export const modeName = (mode: string) =>
  mode === "auto" ? "Auto Create" : "Assist";

/**
 * Social media only shows results. Old /social links that opened the editor,
 * the approval list or the inbox lead to their new place; null = stay.
 */
export function socialRedirect(params: URLSearchParams): string | null {
  const tab = params.get("tab");
  if (tab === "inbox" || tab === "berichten") return "/inbox";
  if (tab === "approvals") return "/studio?tab=alles&status=review";
  if (tab === "autopilot" || tab === "full" || tab === "auto") return "/studio";
  const editor = ["post", "mode", "start", "brief", "type", "date", "time", "source", "back", "view", "platform"];
  if (tab === "assist" || tab === "create" || editor.some((k) => params.has(k))) {
    const q = new URLSearchParams(params);
    q.delete("tab");
    const rest = q.toString();
    return "/studio/maken" + (rest ? "?" + rest : "");
  }
  return null;
}
