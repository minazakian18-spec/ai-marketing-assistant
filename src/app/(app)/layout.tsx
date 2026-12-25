export const dynamic = "force-dynamic";
import { cookies } from "next/headers";
import { DEMO_COOKIE, demoSession } from "@/lib/demo";
import { redirect } from "next/navigation";
import { sessionUser } from "@/lib/session-user";
import { authClient, configured } from "@/lib/server/supabase";
import type { Metadata, Viewport } from "next";
import { WorkspaceProvider } from "@/components/workspace-provider";
import { AppShell } from "@/components/app-shell";
import { SIDEBAR_COOKIE } from "@/lib/navigation";
import "../account.css";
import "../navigation.css";
import "../interactions.css";
import "../review.css";
import "../library.css";
import "../contacts.css";
import "../workspace.css";
import "../polish.css";
import "../design-system.css";
import "../channel-themes.css";
import "../motion.css";
import "../minimal.css";
import "../soft.css";
import "../theme.css";
import "../mobile.css";
import "../mobile-pages.css";
import "../loading.css";
import "../app-theme.css";
import "../mafix-theme.css";
import "../desktop.css";
import { START_SCRIPT } from "@/lib/api-cache";
import { Plus_Jakarta_Sans } from "next/font/google";

// Plus Jakarta Sans alleen voor de ingelogde app (eigen Mafix-stijl).
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-jakarta", display: "swap" });
// The logged-in workspace is private: never indexed.
export const metadata: Metadata = {
  title: { default: "Mafix", template: "%s | Mafix" },
  description: "Maak, bewerk en plan je marketingcontent in je Mafix-werkruimte.",
  robots: { index: false, follow: false, nocache: true },
};
// cover: the page also fills the area around the notch; mobile.css keeps
// content clear of it. Zooming stays possible.
export const viewport: Viewport = { viewportFit: "cover" };
export default async function AppGroupLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const demo = demoSession(
    (await cookies()).get(DEMO_COOKIE)?.value,
    process.env.NODE_ENV,
  );
  if (!demo) {
    if (!configured()) redirect("/login?setup=required");
    const db = await authClient();
    // The proxy already checked the session; this is the second lock. The page
    // itself holds no customer data, so checking the token here is enough:
    // every API asks Supabase whether the session is still valid.
    if (!(await sessionUser(db))) redirect("/login?session=expired");
  }
  const jar = await cookies();
  const saved = jar.get("mafix-theme")?.value;
  const sidebarCollapsed = jar.get(SIDEBAR_COOKIE)?.value === "collapsed";
  const theme = saved === "donker" || saved === "paars" ? saved : "licht";
  return (
    <div id="app" className={jakarta.variable} style={{ display: "contents" }}>
    {/* Asks for the workspace while the app's own code is still on its way. */}
    {!demo && <script dangerouslySetInnerHTML={{ __html: START_SCRIPT }} />}
    <WorkspaceProvider demo={demo}>
      {/* Theme flag: theme.css styles the whole page from it, also before hydration.
          It must stay next to .app-shell: the styles look from the one to the other
          (much lighter for the browser than html:has(...) for every element). */}
      <span hidden id="mafix-theme" data-theme-flag={theme} />
      <AppShell initialCollapsed={sidebarCollapsed}>{children}</AppShell>
    </WorkspaceProvider>
    </div>
  );
}
