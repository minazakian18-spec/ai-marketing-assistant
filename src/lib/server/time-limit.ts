import "server-only";
import { runInNewContext } from "node:vm";

/**
 * Runs a synchronous analysis of a stranger's page with a hard stop. A page can
 * be built so that searching it takes minutes; that would block every visitor
 * of Mafix. A normal page takes milliseconds. Throws Error("timeout").
 */
export function timeLimited<T>(work: () => T, ms = 1000): T {
  try {
    return runInNewContext("work()", { work }, { timeout: ms }) as T;
  } catch (e) {
    if ((e as { code?: string })?.code !== "ERR_SCRIPT_EXECUTION_TIMEOUT") throw e;
    console.warn(JSON.stringify({ kind: "security", event: "page_analysis_stopped", at: new Date().toISOString() }));
    throw new Error("timeout");
  }
}
