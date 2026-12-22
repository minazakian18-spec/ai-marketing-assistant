import type { AccessState } from "@/lib/access-state";

export const ACCESS_LABEL: Record<AccessState, string> = { active: "Toegang", pending: "Wacht op goedkeuring", rejected: "Geweigerd", suspended: "Ingetrokken", expired: "Verlopen" };
export const ACCESS_TONE: Record<AccessState, "success" | "warn" | "neutral"> = { active: "success", pending: "warn", rejected: "neutral", suspended: "neutral", expired: "warn" };
