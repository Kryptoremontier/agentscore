/**
 * Etap 17, run B — the config check: "Check your agent's config before you turn it on."
 *
 * One list, worst first: what each server's registry warns about, then who has spoken, then
 * "Nobody has said anything about this yet." Nothing leaves the browser before the second button,
 * an unticked address is in no request, and a registry that did not answer is never "no warning".
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { NextRequest } from 'next/server'
import type { ItemsRead } from '../item-tiles'
import type { FactWarning, RegistryFacts } from '../registry-facts'

const state = vi.hoisted(() => ({ items: null as unknown, facts: {} as Record<string, { facts: unknown; warnings: unknown[] } | 'throws'>, warmed: [] as string[][] }))
vi.mock('../agents-page-data', () => ({ loadItems: vi.fn(async () => { if (!state.items) throw new Error('down'); return state.items }) }))
vi.mock('../item-category-read', () => ({ categoryOfAddress: vi.fn(async () => ({ status: 'none' })) }))
vi.mock('../registry-facts-read', async (orig) => {
  const quiet = (await import('./registry-facts-quiet')).quietRegistry(await orig())
  return {
    ...quiet,
    warmFacts: async (addresses: readonly string[]) => { state.warmed.push([...addresses]) },
    factsOfAddress: async (address: string | null | undefined, ...rest: unknown[]) => {
      const set = address ? state.facts[address] : undefined
      if (set === 'throws') throw new Error('the read broke')
      const view = await (quiet.factsOfAddress as (a: typeof address, ...r: unknown[]) => ReturnType<typeof quiet.factsOfAddress>)(address, ...rest)
      return set ? { ...view, facts: set.facts as RegistryFacts, warnings: set.warnings as FactWarning[] } : view
    },
  }
})

import { CONFIG_CHECK, CONFIG_CHECK_MAX, hasWarning, isUnread, worstFirst, type ConfigRow } from '../config-check'
import { configRowsOf } from '../config-check-data'
import { CONFIG_CHECKS_DAYS, configCountDayKey, readConfigChecks, recordConfigCount } from '../config-checks'
import { memoryGateCallStore, setGateCallStoreForTests } from '../gate-calls'
import { NO_FACTS, NO_WARNING_LINE, unreadFacts, HOLD_WORDS, HOLD_MEANS } from '../registry-facts'
import { quietFacts } from './registry-facts-quiet'
import { foundInPaste, lookOf, type PasteFound } from '@/components/map/MapPaste'
import { sentOf } from '../map-client'
import { itemOfAddress } from '../item-address'
import { ITEM_NOBODY } from '../people-copy'
import type { MapTool } from '../map-tools'

const NOW = Date.UTC(2026, 11, 29, 8)
const DAY = 86_400_000
const id = (a: string) => itemOfAddress(a).atomId
const person = (wallet: string) => ({ wallet, shares: 1n, putInWei: 40_000_000_000_000_000n, since: NOW - 30 * DAY })
const entry = (trust: unknown[], against: unknown[] = []) => ({ domain: { termId: '0x01', label: 'AI / Coding', emoji: '' }, attesterStakes: trust, againstStakes: against, bothSides: [] })

const PLAYWRIGHT = 'github.com/microsoft/playwright-mcp'
const PLAYWRIGHT_PAGE = 'npmjs.com/package/@playwright/mcp'
const SERVERS = 'github.com/modelcontextprotocol/servers'
const npm = (name: string) => `npmjs.com/package/${name}`

const hold = { facts: { ...quietFacts('npm'), securityHold: true }, warnings: [{ kind: 'hold', text: `${HOLD_WORDS} ${HOLD_MEANS}` }] }
const deprecated = (message: string) => ({ facts: { ...quietFacts('npm'), deprecated: { source: 'npm', message } }, warnings: [{ kind: 'deprecated', text: `Deprecated. npm says: "${message}"` }] })

beforeEach(() => {
  state.items = {
    items: [
      { id: id(PLAYWRIGHT), address: PLAYWRIGHT, kind: 'github-repo', group: 'mcp', atom: true },
      { id: id(npm('viem')), address: npm('viem'), kind: 'npm', group: null, atom: true },
      { id: id(npm('disliked')), address: npm('disliked'), kind: 'npm', group: null, atom: true },
    ],
    attestations: {
      [id(PLAYWRIGHT)]: [entry([person('0xA'), person('0xB')])],
      [id(npm('viem'))]: [entry([person('0xa')])],
      [id(npm('disliked'))]: [entry([person('0xc')], [person('0xd'), person('0xe')])],
    },
  } as unknown as ItemsRead
  state.facts = {}
  state.warmed = []
})

describe('worst first', () => {
  const row = (asked: string, warnings: FactWarning['kind'][], people: MapTool['people'], status: RegistryFacts['status'] = 'read'): ConfigRow => ({
    asked, tool: { address: asked, people, sides: null } as unknown as MapTool, facts: { ...NO_FACTS, status }, warnings: warnings.map((kind) => ({ kind, text: kind })),
  })
  it('warnings by their weight, then people against, then what could not be read, then nobody, then people who trust it (fewest first)', () => {
    const rows = [
      row('trusted-by-9', [], { for: 9, against: 0 }),
      row('nobody', [], { for: 0, against: 0 }),
      row('new', ['new'], { for: 5, against: 0 }),
      row('unread-registry', [], { for: 0, against: 0 }, 'unread'),
      row('against-1', [], { for: 3, against: 1 }),
      row('deprecated', ['deprecated'], { for: 0, against: 0 }),
      row('trusted-by-1', [], { for: 1, against: 0 }),
      row('hold', ['advisory', 'hold'], null),
      row('against-4', [], { for: 0, against: 4 }),
      row('people-unread', [], null),
      row('advisory', ['advisory'], { for: 2, against: 0 }),
      row('partial', [], { for: 2, against: 0 }, 'partial'),
      row('no-registry', [], { for: 0, against: 0 }, 'none'),
    ]
    expect(worstFirst(rows).map((r) => r.asked)).toEqual([
      'hold', 'deprecated', 'advisory', 'new', 'against-4', 'against-1', 'unread-registry', 'people-unread', 'partial', 'nobody', 'no-registry', 'trusted-by-1', 'trusted-by-9',
    ])
    // A warning outranks any number of people who trust it: people never lift a warning off the top.
    expect(worstFirst([row('loved', [], { for: 50, against: 0 }), row('loved-and-deprecated', ['deprecated'], { for: 50, against: 0 })])[0].asked).toBe('loved-and-deprecated')
    // Equals keep the order they were found in, and nothing is lost.
    expect(worstFirst([row('b', [], { for: 0, against: 0 }), row('a', [], { for: 0, against: 0 })]).map((r) => r.asked)).toEqual(['b', 'a'])
    expect(worstFirst(rows)).toHaveLength(rows.length)
  })
  it('a registry that did not answer, in whole or in part, is unread: never among the quiet ones', () => {
    expect([isUnread('unread'), isUnread('partial'), isUnread('read'), isUnread('none')]).toEqual([true, true, false, false])
    expect(hasWarning(row('x', [], null))).toBe(false)
  })
})

describe('the words of the door and of the list', () => {
  it('the door is the owner\'s sentence', () => {
    expect(CONFIG_CHECK.heading).toBe('Check your agent’s config before you turn it on.')
    expect(CONFIG_CHECK.what).toContain('worst first')
    expect(CONFIG_CHECK.look).toBe('Check these')
  })
  it('the summary counts warnings and never calls the rest fine; the line under the list is the one constant', () => {
    expect(CONFIG_CHECK.summary(10, 3, 0)).toBe('10 addresses checked. 3 of them have a warning.')
    expect(CONFIG_CHECK.summary(10, 1, 0)).toBe('10 addresses checked. 1 of them has a warning.')
    expect(CONFIG_CHECK.summary(1, 1, 0)).toBe('1 address checked. Its registry warns about it.')
    expect(CONFIG_CHECK.summary(2, 2, 0)).toBe('2 addresses checked. A registry warns about every one.')
    expect(CONFIG_CHECK.summary(4, 0, 0)).toBe('4 addresses checked. No registry warns about any of them.')
    expect(CONFIG_CHECK.noWarning).toBe(NO_WARNING_LINE)
    expect(CONFIG_CHECK.unreadSome(2)).toBe('2 registry answers could not be read. That is not “no warnings”.')
    expect(CONFIG_CHECK.left(1)).toBe('1 address you unticked was not sent, and is not in the list.')
  })
  it('no word of it is "safe", "clean", "fine", "ok" or "verified"', () => {
    const version = { ...NO_FACTS, status: 'read' as const, sources: ['npm' as const], version: '2.0.0', versionNamed: '1.0.1' }
    const all = [CONFIG_CHECK.rowNoWarning(version), CONFIG_CHECK.rowVersion(version), ...Object.entries(CONFIG_CHECK).filter(([k]) => k !== 'rowNoWarning' && k !== 'rowVersion').map(([, v]) => v)].map((v) => (typeof v === 'function' ? [(v as (...a: number[]) => string)(2, 1), (v as (...a: number[]) => string)(1, 0)].join(' ') : String(v))).join(' ')
    expect(all).not.toMatch(/\b(?:safe|clean|fine|ok|okay|verified|secure|trusted)\b/i)
    const screen = readFileSync('src/components/check/ConfigCheck.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    expect(screen).not.toMatch(/\b(?:safe|clean)\b/i)
  })
  it('the list draws warnings in amber and nothing in a side\'s colour', () => {
    const screen = readFileSync('src/components/check/ConfigCheck.tsx', 'utf8')
    expect(screen).toMatch(/style=\{\{ color: AMBER \}\}/)
    expect(screen).not.toMatch(/SIDE_COLOR|text-(?:green|red|emerald|rose)-|#(?:2ECC71|E74C3C|22c55e|ef4444)/i)
    const says = readFileSync('src/components/trust/RegistrySays.tsx', 'utf8')
    expect(says).toMatch(/export const AMBER = '#E0A94A'/)
    expect(says).not.toMatch(/SIDE_COLOR|text-(?:green|red|emerald|rose)-|#(?:2ECC71|E74C3C|22c55e|ef4444)/i)
  })
})

describe('the rows of a check', () => {
  it('one row per address: its registry\'s warnings, and the people the list already knows', async () => {
    state.facts = { [npm('crossenv')]: hold, [npm('request')]: deprecated('request has been deprecated') }
    const rows = worstFirst(await configRowsOf([{ address: npm('viem'), in: 'mcp' }, { address: npm('request'), in: 'mcp' }, { address: 'mcp.linear.app', in: 'mcp' }, { address: npm('crossenv'), in: 'mcp' }, { address: npm('disliked'), in: 'mcp' }], NOW))
    expect(rows.map((r) => r.asked)).toEqual([npm('crossenv'), npm('request'), npm('disliked'), 'mcp.linear.app', npm('viem')])
    expect(rows[0]).toMatchObject({ warnings: [{ kind: 'hold' }], facts: { securityHold: true }, tool: { people: { for: 0, against: 0 } } })
    expect(rows[2].tool.people).toEqual({ for: 1, against: 2 })
    expect(rows[3].facts.status).toBe('none')
    expect(rows[4]).toMatchObject({ warnings: [], facts: { status: 'read' }, tool: { people: { for: 1, against: 0 } } })
    // The registries are warmed together, once: one request to OSV for the whole config.
    expect(state.warmed).toEqual([[npm('viem'), npm('request'), 'mcp.linear.app', npm('crossenv'), npm('disliked')]])
  })
  it('a package of a listed tool: a registry is asked about the package, people speak about the tool; never added together', async () => {
    state.facts = { [PLAYWRIGHT_PAGE]: deprecated('moved') }
    const rows = await configRowsOf([{ address: PLAYWRIGHT, in: 'mcp', via: [PLAYWRIGHT_PAGE] }, { address: SERVERS, in: 'mcp', via: [npm('@modelcontextprotocol/server-filesystem'), npm('@modelcontextprotocol/server-memory')] }], NOW)
    expect(rows.map((r) => [r.asked, r.tool.address])).toEqual([
      [PLAYWRIGHT_PAGE, PLAYWRIGHT], [npm('@modelcontextprotocol/server-filesystem'), SERVERS], [npm('@modelcontextprotocol/server-memory'), SERVERS],
    ])
    expect(rows[0].warnings.map((w) => w.text)).toEqual(['Deprecated. npm says: "moved"'])
    expect(rows[0].tool.people).toEqual({ for: 2, against: 0 })
    expect(CONFIG_CHECK.partOf(PLAYWRIGHT)).toBe(`Part of ${PLAYWRIGHT}. People speak about that address:`)
    // Warmed once, together: every tool's address and every package page it was named by.
    expect(state.warmed).toEqual([[PLAYWRIGHT, PLAYWRIGHT_PAGE, SERVERS, npm('@modelcontextprotocol/server-filesystem'), npm('@modelcontextprotocol/server-memory')]])
  })
  it('a registry read that breaks is unread for that row, and the others are whole', async () => {
    state.facts = { [npm('request')]: 'throws' }
    const rows = await configRowsOf([{ address: npm('request'), in: 'mcp' }, { address: npm('viem'), in: 'mcp' }], NOW)
    expect(rows.find((r) => r.asked === npm('request'))!.facts).toEqual(unreadFacts('npm'))
    expect(rows.find((r) => r.asked === npm('viem'))!.facts.status).toBe('read')
  })
  it('the list could not be read: people are unread on every row, never "nobody"; the registry\'s warnings still stand', async () => {
    state.items = null
    state.facts = { [npm('crossenv')]: hold }
    const rows = await configRowsOf([{ address: npm('crossenv'), in: 'mcp' }, { address: npm('viem'), in: 'mcp' }], NOW)
    for (const r of rows) expect(r.tool.people).toBeNull()
    expect(rows.find((r) => r.asked === npm('crossenv'))!.warnings).toHaveLength(1)
    expect(CONFIG_CHECK.peopleUnread).toBe('Couldn’t read who has spoken about it.')
    expect(ITEM_NOBODY).toBe('Nobody has said anything about this yet.')
  })
})

describe('POST /api/check/config', () => {
  const post = async (body: unknown, headers: Record<string, string> = {}) => {
    const { POST } = await import('@/app/api/check/config/route')
    const res = await POST(new NextRequest('http://localhost/api/check/config', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${Math.floor(Math.random() * 250)}`, ...headers } }))
    return { status: res.status, body: await res.json(), cacheControl: res.headers.get('cache-control') }
  }
  let store: ReturnType<typeof memoryGateCallStore>
  beforeEach(() => { store = memoryGateCallStore(); setGateCallStoreForTests(store) })
  afterEach(() => { setGateCallStoreForTests(undefined) })

  it('answers the rows, never kept, and counts one check; a warning counts one more', async () => {
    const quiet = await post({ tools: [{ address: npm('viem'), in: 'mcp' }] })
    expect(quiet.status).toBe(200)
    expect(quiet.cacheControl).toBe('no-store')
    const { decodeFromCache } = await import('../json-codec')
    expect(decodeFromCache<{ rows: ConfigRow[] }>(quiet.body.data)!.rows.map((r) => r.asked)).toEqual([npm('viem')])
    state.facts = { [npm('crossenv')]: hold }
    await post({ tools: [{ address: npm('crossenv'), in: 'mcp' }, { address: npm('viem'), in: 'mcp' }] })
    expect(await readConfigChecks()).toEqual({ status: 'read', checks: 2, warned: 1, said: 0, days: CONFIG_CHECKS_DAYS })
    // What is stored: a number under a day. No address, nothing of the request.
    expect([...store.data.keys()].sort()).toEqual([configCountDayKey('checks', Date.now()), configCountDayKey('warned', Date.now())].sort())
    for (const key of store.data.keys()) expect(key).toMatch(/^agentscore:testnet:config-checks:v1:(?:checks|warned):\d{4}-\d\d-\d\d$/)
  })
  it(`1 to ${CONFIG_CHECK_MAX} addresses, exactly as the parser writes them; anything else is refused and nothing is asked or counted`, async () => {
    const twenty = Array.from({ length: CONFIG_CHECK_MAX }, (_, i) => ({ address: npm(`p${i}`), in: 'mcp' }))
    expect((await post({ tools: twenty })).status).toBe(200)
    state.warmed = []
    for (const body of [null, {}, { tools: [] }, { tools: [...twenty, { address: npm('one-more'), in: 'mcp' }] }, { tools: [{ address: 'https://npmjs.com/package/viem', in: 'mcp' }] }, { tools: [{ address: 'sk-live-secret', in: 'mcp' }] },
      { tools: [{ address: npm('viem'), in: 'mcp', via: ['https://evil.example/x'] }] }, { tools: [{ address: npm('viem'), in: 'mcp', via: ['github.com/a/b'] }] }]) {
      const r = await post(body)
      expect(r.status, JSON.stringify(body)).toBe(400)
      expect(r.body).toEqual({ success: false, error: 'not_addresses' })
    }
    expect(state.warmed).toEqual([])
    expect((await readConfigChecks() as { checks: number }).checks).toBe(1)
  })
  it('our own calls are not counted, and no store is "not connected", never zero', async () => {
    await post({ tools: [{ address: npm('viem'), in: 'mcp' }] }, { 'x-agentscore-internal': '1' })
    expect((await readConfigChecks() as { checks: number }).checks).toBe(0)
    setGateCallStoreForTests(null)
    expect(await readConfigChecks()).toEqual({ status: 'not-connected' })
    await expect(recordConfigCount(['checks'])).resolves.toBeUndefined()
  })
  it('"said something after a check" is one number: the route takes no body and stores no address, wallet or side', async () => {
    const { POST } = await import('@/app/api/check/said/route')
    const res = await POST(new NextRequest('http://localhost/api/check/said', { method: 'POST', headers: { 'x-forwarded-for': '10.1.1.1' } }))
    expect(res.status).toBe(200)
    expect(await readConfigChecks()).toMatchObject({ said: 1, checks: 0 })
    const route = readFileSync('src/app/api/check/said/route.ts', 'utf8')
    expect(route).not.toMatch(/request\.json|request\.text|searchParams|console\./)
    const browser = readFileSync('src/lib/config-said.ts', 'utf8')
    expect(browser).toMatch(/fetch\('\/api\/check\/said', \{ method: 'POST', keepalive: true \}\)/)
    expect(browser.match(/sessionStorage\.setItem\(KEY, '(\w+)'\)/g)).toEqual(["sessionStorage.setItem(KEY, 'checked')", "sessionStorage.setItem(KEY, 'said')"])
    expect(readFileSync('src/components/attest/AttestButton.tsx', 'utf8')).toMatch(/noteSaidAfterCheck\(\)/)
  })
  it('nothing of a request is logged, and the addresses travel in the body, never in a URL', () => {
    for (const f of ['src/app/api/check/config/route.ts', 'src/lib/config-check-data.ts', 'src/lib/config-check-client.ts', 'src/components/check/ConfigCheck.tsx']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/console\.|localStorage|sendBeacon/)
    }
    const client = readFileSync('src/lib/config-check-client.ts', 'utf8')
    expect(client).toMatch(/fetch\(CONFIG_CHECK_ROUTE, \{\s*method: 'POST'/)
    expect(client).toMatch(/body: JSON\.stringify\(\{ tools: tools\.map\(sentOf\) \}\)/)
    expect(client).not.toMatch(/\?address=|searchParams|encodeURIComponent/)
    // The screen sends nothing itself: the one request is the client module's.
    expect(readFileSync('src/components/check/ConfigCheck.tsx', 'utf8')).not.toMatch(/fetch\(/)
  })
})

describe('what leaves the browser on a config check', () => {
  const SECRETS = ['sk-live-4f9aSECRET', 'ghp_SECRETtokenSECRETtoken', 'SECRET-arg-value', '/Users/me/SECRET-folder', 'SECRET_ENV_NAME', 'secret-server-name', 'secret-path-9c1d', 'secret-query-77aa']
  const [KEY, GH, ARG, FOLDER, ENVNAME, SERVERNAME, PATHPART, QUERY] = SECRETS
  const PRIVATE = 'npmjs.com/package/@example-corp-private/internal-tool'
  const CONFIG = JSON.stringify({ mcpServers: {
    [SERVERNAME]: { command: 'npx', args: ['-y', '@playwright/mcp@latest', '--token', ARG], env: { [ENVNAME]: KEY } },
    files: { command: 'npx', args: ['@modelcontextprotocol/server-filesystem', FOLDER] },
    private: { command: 'npx', args: ['-y', '@example-corp-private/internal-tool'], env: { GITHUB_TOKEN: GH } },
    remote: { url: `https://mcp.linear.app/${PATHPART}?key=${QUERY}`, headers: { Authorization: `Bearer ${KEY}` } },
  } })
  const found = foundInPaste(CONFIG) as PasteFound

  it('reading the text asks nobody: it is a pure step, and the box shows every page it would send', () => {
    expect(found.tools).toEqual([
      { address: PLAYWRIGHT, in: 'mcp', via: [PLAYWRIGHT_PAGE] },
      { address: SERVERS, in: 'mcp', via: [npm('@modelcontextprotocol/server-filesystem')] },
      { address: PRIVATE, in: 'mcp' },
      { address: 'mcp.linear.app', in: 'mcp' },
    ])
    const box = readFileSync('src/components/map/MapPaste.tsx', 'utf8')
    expect(box).toMatch(/data-testid="map-paste-via"/)
    expect(box).not.toMatch(/fetch\(|config-check-client|map-client/)
  })
  it('what is sent is the ticked addresses and the pages shown beside them: no secret, no server name, no path, no argument', () => {
    const sent = JSON.stringify({ tools: lookOf(found, new Set()).tools.map(sentOf) })
    for (const s of SECRETS) expect(sent.toLowerCase(), s).not.toContain(s.toLowerCase())
    expect(JSON.parse(sent).tools.map((t: { address: string }) => Object.keys(t).sort().join())).toEqual(['address,in,via', 'address,in,via', 'address,in', 'address,in'])
  })
  it('an unticked address is in no request: not its address, and not the package page it was named by', () => {
    const sent = JSON.stringify({ tools: lookOf(found, new Set([PRIVATE, PLAYWRIGHT])).tools.map(sentOf) })
    expect(sent).not.toContain('example-corp')
    expect(sent).not.toContain('playwright')
    expect(JSON.parse(sent).tools.map((t: { address: string }) => t.address)).toEqual([SERVERS, 'mcp.linear.app'])
    expect(lookOf(found, new Set([PRIVATE, PLAYWRIGHT])).left).toBe(2)
  })
  it('more than the limit is refused in the browser, before anything is sent', () => {
    const box = readFileSync('src/components/map/MapPaste.tsx', 'utf8')
    expect(box).toMatch(/if \(max !== undefined && picked\.tools\.length > max\) \{ setSaid\(MAP_PASTE\.tooMany\(max, picked\.tools\.length\)\); return \}[\s\S]{0,120}await onLook\(picked\)/)
    expect(readFileSync('src/components/check/ConfigCheck.tsx', 'utf8')).toMatch(/max=\{CONFIG_CHECK_MAX\}/)
  })
})
