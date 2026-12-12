import { useEffect, useState } from 'react'

export const ROUTES = ['overview', 'sandbox', 'setup']
// Reachable by URL, not listed in the navigation.
const HIDDEN = ['admin']

function parse(prev) {
  const h = window.location.hash
  // Only "#/..." hashes are routes; anything else (e.g. a plain anchor) keeps the current page.
  if (!h || h === '#' || h === '#/') return { page: 'overview', anchor: null, n: (prev?.n ?? 0) + 1 }
  if (!h.startsWith('#/')) return prev ?? { page: 'overview', anchor: null, n: 0 }
  const [page, anchor] = h.replace(/^#\/?/, '').split('/')
  if (!ROUTES.includes(page) && !HIDDEN.includes(page)) return { page: 'overview', anchor: null, n: (prev?.n ?? 0) + 1, fix: true }
  return { page, anchor: anchor || null, n: (prev?.n ?? 0) + 1 }
}

// Hash routes like #/sandbox or #/setup/access (second part = element id to scroll to).
// `n` changes on every navigation, including a repeat click on the current link,
// so App re-runs scroll/focus even when the hash value itself did not change (by design).
export function useRoute() {
  const [route, setRoute] = useState(() => parse(null))
  useEffect(() => {
    const onChange = () => setRoute((r) => parse(r))
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = e.target.closest?.('a[href^="#/"]')
      if (a && !a.target && !a.hasAttribute('download') && a.getAttribute('href') === window.location.hash) setRoute((r) => parse(r))
    }
    window.addEventListener('hashchange', onChange)
    document.addEventListener('click', onClick)
    return () => { window.removeEventListener('hashchange', onChange); document.removeEventListener('click', onClick) }
  }, [])
  useEffect(() => {
    if (route.fix) window.history.replaceState(null, '', '#/overview')
  }, [route])
  return route
}

export const href = (page, anchor) => `#/${page}${anchor ? `/${anchor}` : ''}`
