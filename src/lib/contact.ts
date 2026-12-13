// Contact details for demo requests, shared by the demo page, the thank-you
// page and the confirmation e-mail.
export const DEMO_PHONE = { display: "06 43 82 03 76", tel: "+31643820376" };

/**
 * Public booking page for a demo: a Google Calendar appointment schedule
 * ("Afspraakplanning" in Google Agenda). Anyone can book there, also with an
 * Apple/iCloud or Outlook calendar: they get an invitation they can add to
 * their own agenda. Set NEXT_PUBLIC_DEMO_BOOKING_URL in Hostinger; without it
 * the booking button is hidden.
 */
export const demoBookingUrl = () => {
  const u = process.env.NEXT_PUBLIC_DEMO_BOOKING_URL || "";
  return /^https:\/\//.test(u) ? u : "";
};
