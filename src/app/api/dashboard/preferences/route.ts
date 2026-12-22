import { NextResponse } from "next/server";
import { workspace, failure, HttpError, limited, sameOrigin } from "@/lib/server/access";
import { normalizeLayout } from "@/lib/dashboard-layout";

const KEY = "mafix_dashboard_layout_v1";

export async function GET() {
  try {
    const { user } = await workspace();
    const raw = user.user_metadata?.[KEY];
    return NextResponse.json({ layout: raw ? normalizeLayout(raw) : null }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return failure(error);
  }
}

export async function PUT(request: Request) {
  try {
    sameOrigin(request);
    const { db, user } = await workspace();
    await limited("dashboard-preferences:" + user.id, 30);
    const text = await request.text();
    if (text.length > 2000) throw new HttpError(413, "De dashboardinstellingen zijn te groot.");
    const raw = JSON.parse(text) as { layout?: unknown };
    if (!raw || typeof raw !== "object" || !raw.layout || typeof raw.layout !== "object") throw new HttpError(400, "Ongeldige dashboardinstellingen.");
    const layout = normalizeLayout(raw.layout);
    const { error } = await db.auth.updateUser({ data: { [KEY]: layout } });
    if (error) throw new HttpError(503, "Dashboardinstellingen opslaan is niet gelukt.");
    return NextResponse.json({ layout }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return failure(error instanceof SyntaxError ? new HttpError(400, "Ongeldige dashboardinstellingen.") : error);
  }
}
