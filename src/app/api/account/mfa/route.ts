import { NextResponse } from "next/server";
import { z } from "zod";
import { failure, HttpError, identity, limited, recentSignIn, sameOrigin } from "@/lib/server/access";
import { securityLog } from "@/lib/server/security-log";
import { sessionAssurance, verifiedFactors } from "@/lib/session-assurance";
import { sendTemplate } from "@/lib/server/email";
import { adminClient } from "@/lib/server/supabase";

// Two-step verification (TOTP) through Supabase Auth. Works before the code is
// entered (that is the point), so it asks identity() for the plain session.
//   GET              status
//   POST enroll      new QR code (recent sign-in; an existing factor needs aal2)
//   POST verify      confirms a new factor or passes the check at sign-in
//   POST remove      switches it off (aal2 and recent)
// The TOTP secret is only in the answer to "enroll", is never logged and is
// kept by Supabase Auth.

const json = { headers: { "Cache-Control": "private, no-store" } };
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("enroll") }),
  z.object({ action: z.literal("verify"), factorId: z.string().uuid().optional(), code: z.string().trim().regex(/^\d{6}$/) }),
  z.object({ action: z.literal("remove") }),
]);

export async function GET() {
  try {
    const { db, user } = await identity({ allowMissingMfa: true });
    const { data: staff } = await adminClient().from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
    return NextResponse.json({ enabled: verifiedFactors(user).length > 0, passed: (await sessionAssurance(db, user.id)).aal2, required: !!staff }, json);
  } catch (e) {
    return failure(e);
  }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const session = await identity({ allowMissingMfa: true });
    const { db, user } = session;
    const body = input.parse(await request.json());
    const active = verifiedFactors(user);
    const { aal2 } = await sessionAssurance(db, user.id);
    const audit = (event: string) => adminClient().from("audit_logs").insert({ workspace_id: null, actor_id: user.id, event });

    if (body.action === "verify") {
      // Six digits: strict limits against guessing, per account.
      await limited("mfa:" + user.id, 5);
      await limited("mfa-hour:" + user.id, 30, 3600);
      // With an active factor only that one counts; a pending new one cannot replace it.
      const own = (user.factors || []).map((f) => f.id);
      const factorId = active.length && !aal2 ? active[0].id : body.factorId;
      if (!factorId || !own.includes(factorId)) throw new HttpError(400, "Begin opnieuw met het instellen van tweestapsverificatie.");
      const { error } = await db.auth.mfa.challengeAndVerify({ factorId, code: body.code });
      if (error) securityLog("mfa_failed", { user: user.id });
      if (error) throw new HttpError(400, "Deze code klopt niet of is verlopen. Probeer de nieuwste code uit je app.");
      const added = !active.some((f) => f.id === factorId);
      await audit(added ? "mfa_enabled" : "mfa_passed");
      if (added) await sendTemplate("security_alert", { email: user.email || "", name: String(user.user_metadata?.full_name || ""), detail: "Tweestapsverificatie is zojuist aangezet voor je Mafix-account." }, "mfa-on-" + factorId);
      return NextResponse.json({ ok: true }, json);
    }

    await limited("mfa-manage:" + user.id, 10, 3600);
    if (active.length && !aal2) throw new HttpError(403, "Vul eerst de code uit je authenticator-app in.");
    await recentSignIn(session);

    if (body.action === "enroll") {
      if (active.length) throw new HttpError(409, "Tweestapsverificatie staat al aan.");
      // Attempts that were never finished are cleared first.
      for (const f of user.factors || []) if (f.status !== "verified") await db.auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: "Mafix", issuer: "Mafix" });
      if (error || !data) throw new HttpError(503, "Tweestapsverificatie instellen lukt nu niet. Probeer het later opnieuw.");
      return NextResponse.json({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret }, json);
    }

    const { data: staff, error: staffError } = await adminClient().from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
    if (staffError || staff) throw new HttpError(403, "Voor Mafix-beheerders is tweestapsverificatie verplicht.");
    for (const f of active) {
      const { error } = await db.auth.mfa.unenroll({ factorId: f.id! });
      if (error) throw new HttpError(503, "Uitzetten is niet gelukt. Probeer het later opnieuw.");
    }
    await audit("mfa_disabled");
    await sendTemplate("security_alert", { email: user.email || "", name: String(user.user_metadata?.full_name || ""), detail: "Tweestapsverificatie is zojuist uitgezet voor je Mafix-account." }, "mfa-off-" + user.id + "-" + Date.now());
    return NextResponse.json({ ok: true }, json);
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Vul de 6 cijfers uit je authenticator-app in."));
    return failure(e);
  }
}
