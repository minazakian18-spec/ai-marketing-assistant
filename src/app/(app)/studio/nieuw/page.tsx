import { redirect } from "next/navigation";

// "Nieuwe content maken" is now Snel maken in Content Studio. Old links
// (?kanaal=…&brief=…) keep working: the values travel along.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string" && (k === "kanaal" || k === "brief")) q.set(k, v.slice(0, 1200));
  const rest = q.toString();
  redirect("/studio" + (rest ? "?" + rest : ""));
}
