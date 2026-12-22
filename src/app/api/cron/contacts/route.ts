import { NextResponse } from "next/server";
import { cronAuthorized, cronSlot } from "@/lib/server/cron-auth";
import { isOff } from "@/lib/server/emergency";
import { runDueSources } from "@/lib/server/contact-sync";

// Contact sources: call every hour (Hostinger cron) with
// "Authorization: Bearer <CRON_SECRET>". Synchronises every linked source whose
// next sync is due (daily or weekly, chosen per source; failures retry after
// an hour). Linked sources: Contacten → Bronnen.
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: "Niet toegestaan." }, { status: 401 });
  if (await isOff("jobs")) return NextResponse.json({ paused: true });
  try {
    if (!(await cronSlot("contacts"))) return NextResponse.json({ skipped: true });
    return NextResponse.json(await runDueSources());
  } catch {
    console.error(JSON.stringify({ event: "contact_cron_failed" }));
    return NextResponse.json({ error: "Mislukt." }, { status: 503 });
  }
}
export const GET = POST;
