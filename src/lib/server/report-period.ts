import { amsterdamToUtc } from "../automation";
import { periodProblem, rangeOf, type Range } from "../dashboard-metrics";
import { HttpError } from "./access";

// The period a report is asked for: ?from=2026-12-03&to=2026-12-18, or
// ?from=all for everything there is. Days are Dutch days, whatever the time
// zone of the server. Without a period the report keeps its own windows.

const startOf = (day: string) => amsterdamToUtc(day + "T00:00");
export const dutchDay = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));

export function reportPeriod(params: URLSearchParams, now = Date.now()): Range | undefined {
  const from = params.get("from"), to = params.get("to"), compare = params.get("compare");
  if (from === null && to === null && compare === null) return undefined;
  const all = from === "all";
  const problem = periodProblem(all ? to : from, to, dutchDay(now));
  if (problem) throw new HttpError(400, problem);
  if (compare !== null && (compare !== "month" || all)) throw new HttpError(400, "Ongeldige periode.");
  return rangeOf(all ? null : from, to!, now, { startOf, month: compare === "month" });
}
