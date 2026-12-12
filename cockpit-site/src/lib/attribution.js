// Attribution for pilot requests, "latest campaign touch": the UTM tags, referrer and landing path
// of the last visit that came from a tagged link (or of the first visit, if none was tagged).
// Plain revisits don't overwrite it. Kept in localStorage for 90 days.
const KEY = 'cai.attribution'
const TTL = 90 * 24 * 3600 * 1000
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']

export function captureAttribution() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null')
    const params = new URLSearchParams(window.location.search)
    const utm = Object.fromEntries(UTM.map((k) => [k, params.get(k)?.slice(0, 160)]).filter(([, v]) => v))
    const fresh = !saved || Date.now() - saved.ts > TTL
    // A new campaign click replaces the stored touch as a whole (its own referrer, never the old one).
    if (fresh || Object.keys(utm).length) {
      const ref = document.referrer && !document.referrer.startsWith(window.location.origin) ? document.referrer.slice(0, 500) : null
      localStorage.setItem(KEY, JSON.stringify({
        ts: Date.now(),
        utm,
        referrer: ref,
        landing_path: `${window.location.pathname}${window.location.hash || ''}`.slice(0, 300),
      }))
    }
  } catch { /* storage unavailable */ }
}

export function getAttribution() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (a && typeof a === 'object') return { utm: a.utm || {}, referrer: a.referrer || null, landing_path: a.landing_path || null }
  } catch { /* ignore */ }
  return { utm: {}, referrer: null, landing_path: null }
}
