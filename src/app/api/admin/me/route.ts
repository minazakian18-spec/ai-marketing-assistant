import { NextResponse } from "next/server";
import { MfaRequiredError, platformAdmin } from "@/lib/server/access";

// Whether the signed-in user is Mafix staff (public.platform_admins), using
// the same server check as every /api/admin route. Only drives the visibility
// of the "Beheer" link; the admin routes keep enforcing access themselves.
export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    await platformAdmin();
    return NextResponse.json({ admin: true }, { headers });
  } catch (e) {
    // Staff without (completed) two-step verification: show the link, so they can set it up.
    if (e instanceof MfaRequiredError) return NextResponse.json({ admin: true, mfa: e.access }, { headers });
    return NextResponse.json({ admin: false }, { headers });
  }
}
