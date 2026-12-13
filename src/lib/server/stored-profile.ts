import "server-only";
import { adminClient } from "./supabase";
import { HttpError } from "./access";
import { memoryFor } from "./content-memory";
import { MEMORY } from "../content-memory";

// The Brand Hub profile as stored for this workspace. AI features read it on
// the server so a browser can never inject someone else's (or a forged)
// business context. Mafix memory (goal and what works) rides along under a
// symbol key: businessContext passes it to every generation, and JSON never
// serialises it, so it can not end up back in the stored profile.
export async function storedProfile(workspaceId: string): Promise<Record<string, unknown>> {
  const [{ data, error }, memory] = await Promise.all([
    adminClient().from("business_profiles").select("data").eq("workspace_id", workspaceId).maybeSingle(),
    memoryFor(workspaceId),
  ]);
  if (error) throw new HttpError(503, "Je bedrijfsprofiel kon niet worden geladen.");
  const profile = { ...(((data?.data as { profile?: Record<string, unknown> } | undefined)?.profile || {}) as Record<string, unknown>) };
  if (memory) (profile as Record<symbol, unknown>)[MEMORY] = memory;
  return profile;
}
