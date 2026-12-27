/** Etap 16: what may be in the map's link. An address and nothing else a person typed around it. */
import { describe, it, expect } from 'vitest'
import { askedOf, mapHref, mapImageHref } from '../map-links'

describe('the typed text, reduced in the browser before it is in any link or request', () => {
  it.each([
    ['acme/app', 'github.com/acme/app'],
    ['https://github.com/acme/app?token=SECRET#SECRET', 'github.com/acme/app'],
    ['github.com/acme/app/blob/main/SECRET.md', 'github.com/acme/app'],
    ['https://www.npmjs.com/package/@playwright/mcp?activeTab=SECRET', 'npmjs.com/package/@playwright/mcp'],
    [' LudaRep.eth ', 'LudaRep.eth'],
    ['Luda', 'Luda'],
  ])('%s → %s', (typed, q) => expect(askedOf(typed)).toEqual({ status: 'ask', q }))
  it('an address with a user name or a password is refused here, and never asked', () =>
    expect(askedOf('https://me:SECRET@mcp.acme.dev/mcp')).toEqual({ status: 'refused', reason: 'has-credentials' }))
  it.each(['{ "mcpServers": { "a": { "env": { "K": "SECRET" } } } }', '[mcp_servers.a]', 'github.com/a/b\nK=SECRET'])('a config in the one-line field is a config, not an address: %s', (t) => expect(askedOf(t)).toEqual({ status: 'config' }))
  it('nothing is nothing', () => expect(askedOf('  ')).toEqual({ status: 'empty' }))
  it('the link reads as an address', () => {
    expect(mapHref('github.com/acme/app')).toBe('/map?q=github.com/acme/app')
    expect(mapImageHref('npmjs.com/package/@playwright/mcp')).toBe('/map/og?q=npmjs.com/package/%40playwright/mcp')
  })
  it('a link can open one tool of the map (the home page, run 1d)', () => {
    expect(mapHref('github.com/acme/app', 'npmjs.com/package/@a/b')).toBe('/map?q=github.com/acme/app&tool=npmjs.com/package/%40a/b')
    expect(new URL(mapHref('github.com/acme/app', 'https://mcp.x.dev/mcp?a=1&b=2'), 'https://a.b').searchParams.get('tool')).toBe('https://mcp.x.dev/mcp?a=1&b=2')
  })
})
