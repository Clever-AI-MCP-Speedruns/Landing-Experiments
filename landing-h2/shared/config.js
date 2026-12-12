// Clever AI · Hypothesis 2 landing system — one config for every variant.
// Fill these in before you deploy the folder (Vercel / Netlify / any static host).
window.CG_CONFIG = {
  // Optional analytics beacon: every event is POSTed here as JSON (navigator.sendBeacon).
  endpoint: '',
  // Where signups go: any URL that accepts a JSON POST (Formspree, Make/Zapier webhook, Google Apps Script).
  leadEndpoint: '',
  // Optional PostHog project key — enables funnels without a backend.
  posthogKey: '',
  posthogHost: 'https://us.i.posthog.com',
  // Booking link shown to qualified (100+ employees) signups — the call goes to Andrey.
  calendarUrl: '',
  // Log every event to the browser console.
  debug: true
};
