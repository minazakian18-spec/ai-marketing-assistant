export type IntegrationIssue = "not_connected" | "permission_missing" | "selection_required" | "approval_required" | "expired" | "access_lost" | "temporary" | "quota" | "unknown";

export function integrationIssue(status?: string, check?: unknown): IntegrationIssue | null {
  if (status === "connected") {
    if (check === "quota") return "quota";
    if (check === "temporary") return "temporary";
    return null;
  }
  switch (status) {
    case undefined: case "disconnected": case "not_connected": return "not_connected";
    case "permission_missing": case "missing_permissions": return "permission_missing";
    case "selection_required": return "selection_required";
    case "api_access_required": case "awaiting_meta": return "approval_required";
    case "expired": return "expired";
    case "reconnect_required": return "access_lost";
    case "error": case "temporary": return "temporary";
    case "quota": return "quota";
    default: return "unknown";
  }
}
