// Step-by-step post flow (Social > Maken): goal, photo, details, caption.
// Pure data and rules; the screens are in src/components/post-wizard.
// Everything a customer chooses is kept on the post (post.wizard) so later
// automation can learn from it: goal, details, every generated variant, the
// chosen one, the final text after editing, platforms and moment. `results`
// is reserved for likes and reach once they can be read.

export type PostGoal = "product" | "promo" | "event" | "mood" | "behind";

export type DetailField = {
  id: string;
  label: string;
  placeholder?: string;
  type?: "text" | "date" | "time" | "textarea";
  required?: boolean;
};

export const POST_GOALS: { id: PostGoal; label: string; hint: string; fields: DetailField[] }[] = [
  {
    id: "product",
    label: "Nieuw gerecht of product",
    hint: "Laat zien wat er nieuw is.",
    fields: [
      { id: "what", label: "Wat is het?", placeholder: "Bijv. pizza tartufo met truffelcrème", required: true },
      { id: "special", label: "Wat maakt het bijzonder?", placeholder: "Bijv. verse truffel uit Umbrië", type: "textarea" },
      { id: "price", label: "Prijs (optioneel)", placeholder: "Bijv. € 16,50" },
    ],
  },
  {
    id: "promo",
    label: "Actie of aanbieding",
    hint: "Een korting of tijdelijke actie.",
    fields: [
      { id: "what", label: "Wat is de actie?", placeholder: "Bijv. 2e pizza halve prijs", required: true },
      { id: "price", label: "Prijs of korting", placeholder: "Bijv. 50% korting" },
      { id: "until", label: "Geldig tot", type: "date" },
    ],
  },
  {
    id: "event",
    label: "Evenement",
    hint: "Iets dat op een bepaalde dag gebeurt.",
    fields: [
      { id: "what", label: "Wat gebeurt er?", placeholder: "Bijv. live muziek op het terras", required: true },
      { id: "date", label: "Datum", type: "date", required: true },
      { id: "time", label: "Tijd", type: "time" },
    ],
  },
  {
    id: "mood",
    label: "Sfeer",
    hint: "Laat zien hoe het voelt om bij je te zijn.",
    fields: [{ id: "what", label: "Wat wil je laten voelen?", placeholder: "Bijv. gezellige vrijdagavond met vrienden", type: "textarea", required: true }],
  },
  {
    id: "behind",
    label: "Achter de schermen",
    hint: "Hoe het bij jou gemaakt wordt of wie er werkt.",
    fields: [
      { id: "what", label: "Wat laat je zien?", placeholder: "Bijv. ons deeg rijst 48 uur", type: "textarea", required: true },
      { id: "who", label: "Wie is er te zien? (optioneel)", placeholder: "Bijv. chef Marco" },
    ],
  },
];

export const goalById = (id?: string | null) => POST_GOALS.find((g) => g.id === id);

/** Required detail fields that are still empty. */
export function missingDetails(goal: PostGoal | undefined, details: Record<string, string>) {
  const g = goalById(goal);
  if (!g) return [];
  return g.fields.filter((f) => f.required && !(details[f.id] || "").trim()).map((f) => f.label);
}

export type Platform = "instagram" | "facebook";

export type PostVariant = { caption: string; hashtags: string };

/** What the flow stores on a post (post.wizard). */
export type WizardData = {
  version: 1;
  /** Last step the customer reached (1-4), to continue later. */
  step: number;
  goal?: PostGoal;
  details: Record<string, string>;
  variants: PostVariant[];
  /** Index in `variants` of the one the customer picked, or null. */
  chosenVariant: number | null;
  /** The text after the customer's own edits (compare with the chosen variant). */
  finalCaption: string;
  finalHashtags: string;
  platforms: Platform[];
  /** Post or Story per platform; missing = Post. Any combination is allowed. */
  formats?: Partial<Record<Platform, "Post" | "Story">>;
  /** Local date-time "YYYY-MM-DDTHH:mm" when the post is planned. */
  scheduledAt?: string;
  createdAt: string;
  updatedAt: string;
  /** Reserved for later: measured results per platform. */
  results?: { platform: Platform; reach?: number; likes?: number; comments?: number; measuredAt: string }[];
};

export function emptyWizard(now = new Date().toISOString()): WizardData {
  return { version: 1, step: 1, details: {}, variants: [], chosenVariant: null, finalCaption: "", finalHashtags: "", platforms: ["instagram"], createdAt: now, updatedAt: now };
}

/** Short title for lists, from the goal and the main detail. */
export function wizardTitle(w: Pick<WizardData, "goal" | "details">) {
  const what = (w.details.what || "").trim();
  const goal = goalById(w.goal)?.label || "Post";
  return (what ? what : goal).slice(0, 80);
}

/** Whether the customer changed the chosen AI text (for later learning). */
export const editedByCustomer = (w: WizardData) =>
  w.chosenVariant != null && !!w.variants[w.chosenVariant] && (w.variants[w.chosenVariant].caption.trim() !== w.finalCaption.trim() || w.variants[w.chosenVariant].hashtags.trim() !== w.finalHashtags.trim());

/** Tips shown next to the photo upload. */
export const PHOTO_TIPS = ["Gebruik daglicht, bij een raam of buiten", "Ga dichtbij, laat het product het beeld vullen", "Zorg voor een rustige achtergrond zonder rommel"];

/** Audience chips for the brand onboarding. */
export const AUDIENCE_CHIPS = ["Gezinnen", "Studenten", "Zakelijk", "Toeristen", "Buurtbewoners", "Jongeren", "Ouderen", "Stellen", "Sporters", "Liefhebbers van lekker eten"];

export const BUSINESS_TYPES: { id: string; label: string }[] = [
  { id: "restaurant", label: "Restaurant" },
  { id: "cafe", label: "Café" },
  { id: "winkel", label: "Winkel" },
  { id: "overig", label: "Overig" },
];

/** Enough brand information to write posts: name, type of business and a tone. */
export function brandReady(p: { name?: string; businessType?: string; industry?: string; strategy?: { tonePreset?: string } }) {
  return !!(p.name || "").trim() && !!((p.businessType || "").trim() || (p.industry || "").trim()) && !!p.strategy?.tonePreset;
}
