// The server runs on the same synthetic deals as the site's sandbox. The data is copied (so the
// server deploys on its own); this test fails if the copy drifts from cockpit-site.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const site = fileURLToPath(new URL('../../cockpit-site/src/data/deals.js', import.meta.url))
const copy = fileURLToPath(new URL('../src/data/deals.source.js', import.meta.url))
const norm = (s: string) => s.replace(/\r\n/g, '\n')

describe('synthetic data', () => {
  it.skipIf(!existsSync(site))('matches cockpit-site/src/data/deals.js', () => {
    const body = norm(readFileSync(copy, 'utf8')).split('\n').slice(2).join('\n')
    expect(body).toBe(norm(readFileSync(site, 'utf8')))
  })
})
