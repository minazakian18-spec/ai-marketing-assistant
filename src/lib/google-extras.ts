// Google Ads and Google Analytics are left out of the first Google OAuth
// verification: every requested scope has to be shown working in the demo
// video. While this is false both are hidden in the app, cannot be connected
// and are not listed on the privacy pages. Set it to true (and submit the two
// scopes to Google) to bring them back; all code and saved data stay in place.
export const GOOGLE_EXTRAS = false as boolean;

const EXTRA = ["google_ads", "google_analytics"];
/** True for a provider that is switched off for now. */
export const extraOff = (provider: string) => !GOOGLE_EXTRAS && EXTRA.includes(provider);
