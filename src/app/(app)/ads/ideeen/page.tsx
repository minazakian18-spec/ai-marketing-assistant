import { redirect } from "next/navigation";

// Ideas are now a tab of the Google Ads module; old links keep working.
export default function AdsIdeasPage() {
  redirect("/ads?tab=ideas");
}
