/**
 * After Etap 18 (2026-12-30), the owner's three points: Trust and Against weigh the same everywhere, a
 * row says its answer and not only its name, and the list's row about AgentScore itself says when only
 * its builder has spoken.
 */
import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { registryAnswer, type FactsSource, type RegistryFacts } from '../registry-facts'
import { MAP_SAY, ROW_BUILDER_SAYS, reportsRow, runsOnRow } from '../people-copy'
import { runsOnCount } from '../map-runs-on'
import { onlyItsBuilder } from '../own-builder'
import { ADMIN_WALLET } from '../constants'
import { itemTilesOf, type ItemsRead } from '../item-tiles'
import { itemOfAddress } from '../item-address'
import { ListRow } from '@/components/agents/ListRow'
import { CardRow } from '@/components/trust/CardRow'
import type { AttestedEntry } from '../attestation-reader'

const src = (f: string) => readFileSync(join(__dirname, '..', '..', f), 'utf8')

describe('Trust and Against weigh the same', () => {
  it('one style and the map\'s words, on the card, the bar, the gate page, the map and its panel', () => {
    expect(MAP_SAY).toEqual({ trust: 'Trust: it worked', against: 'Against: it didn’t' })
    for (const f of ['components/attest/AttestButton.tsx', 'components/map/MapPage.tsx', 'components/map/MapPanel.tsx']) {
      expect(src(f), f).toMatch(/SAY_BUTTON/)
      expect(src(f), f).toMatch(/\{MAP_SAY\[\w+\]\}/)
    }
    // The pair is drawn from one list, so no side can have a class of its own.
    const pair = src('components/attest/AttestButton.tsx').match(/data-testid="say-buttons">([\s\S]*?)<\/div>/)![1]
    expect(pair.match(/className=/g)).toHaveLength(1)
    expect(pair).not.toMatch(/btn-primary|btn-secondary|Award|ThumbsDown/)
  })
})

describe('a row says its answer', () => {
  const read = (sources: FactsSource[], unread: FactsSource[] = [], warnings = 0, status: RegistryFacts['status'] = unread.length ? 'partial' : 'read') =>
    ({ status: 'read' as const, block: { facts: { status, sources, unread, version: null, versionNamed: null }, warnings: Array(warnings).fill('w') } })
  it('the registry: how many warnings, none from whom, or what was not read', () => {
    expect(registryAnswer([read(['npm', 'GitHub', 'OSV'])])).toBe('No warnings from npm, GitHub, OSV')
    expect(registryAnswer([read(['npm', 'OSV'], [], 2)])).toBe('2 warnings')
    expect(registryAnswer([read(['npm'], [], 1)])).toBe('1 warning')
    expect(registryAnswer([{ status: 'reading' }])).toBe('Reading…')
    expect(registryAnswer([read([], [], 0, 'none')])).toBe('No registry to ask')
  })
  it('a source that was not read is never among the clean ones, and is always named', () => {
    expect(registryAnswer([read(['npm', 'GitHub'], ['OSV'])])).toBe('No warnings from npm, GitHub. Couldn’t read OSV')
    expect(registryAnswer([read(['npm', 'GitHub', 'OSV'], ['GitHub'])])).toBe('No warnings from npm, OSV. Couldn’t read part of GitHub')
    expect(registryAnswer([read(['npm'], ['OSV'], 2)])).toBe('2 warnings. Couldn’t read OSV')
    expect(registryAnswer([read([], ['npm'], 0, 'unread')])).toBe('Couldn’t read npm')
    expect(registryAnswer([{ status: 'failed' }])).toBe('Couldn’t read it right now')
    expect(registryAnswer([read([], [], 0, 'unread')])).toBe('Couldn’t read it right now')
  })
  it('several packages of one tool: warnings add up, and one failed read takes its source out of the clean ones', () => {
    expect(registryAnswer([read(['npm', 'OSV'], [], 1), read(['npm', 'OSV'], [], 2)])).toBe('3 warnings')
    expect(registryAnswer([read(['npm', 'OSV']), read([], ['npm'], 0, 'unread')])).toBe('No warnings from OSV. Couldn’t read part of npm')
    expect(registryAnswer([read(['npm']), { status: 'failed' }])).toBe('No warnings from npm. Couldn’t read it right now')
    expect(registryAnswer([read(['npm'], [], 1), { status: 'reading' }])).toBe('Reading…')
  })
  it('reports and what it runs on', () => {
    expect(reportsRow({ worked: 0, failed: 0 })).toBe('Reports from agents: none yet')
    expect(reportsRow({ worked: 3, failed: 1 })).toBe('Reports from agents: 3 worked, 1 failed')
    expect(reportsRow(null)).toBe('Reports from agents: couldn’t read')
    expect([runsOnRow(1), runsOnRow(26), runsOnRow(0), runsOnRow(null)]).toEqual(['Runs on 1 tool', 'Runs on 26 tools', 'Runs on nothing else', 'What it runs on'])
  })
  it('the closed row draws the answer under its name', () => {
    const html = renderToStaticMarkup(createElement(CardRow, { title: 'What its registry says', answer: '2 warnings', testId: 'row-registry' } as Parameters<typeof CardRow>[0], 'x'))
    expect(html.slice(0, html.indexOf('</summary>'))).toMatch(/What its registry says<\/span><span[^>]*data-testid="row-registry-answer"[^>]*>2 warnings</)
  })
})

describe('on how many tools it runs, only when it is known', () => {
  const never = async (): Promise<never> => { throw new Error('asked') }
  const tool = (address: string) => ({ address, in: 'code' as const })
  it('a package: its own page, itself and a second spelling left out', async () => {
    const asked: string[] = []
    const load = (async (key: string) => { asked.push(key); return { status: 'read', address: 'npmjs.com/package/graphql-request', tools: [tool('npmjs.com/package/graphql'), tool('npmjs.com/package/GraphQL')], packages: {} } }) as never
    expect(await runsOnCount('npmjs.com/package/graphql-request', { load, look: never as never })).toBe(1)
    expect(asked).toEqual(['npm:graphql-request'])
  })
  it('a repository: only what its map left, while it is fresh; nothing is read for a card', async () => {
    const look = (tools: number, stale = false) => (async () => ({ status: 'kept', stale, kept: { picture: { tools }, madeAt: 0, triedAt: 0 } })) as never
    expect(await runsOnCount('github.com/owner/repo', { load: never as never, look: look(26) })).toBe(26)
    expect(await runsOnCount('github.com/owner/repo', { load: never as never, look: look(26, true) })).toBeNull()
    expect(await runsOnCount('github.com/owner/repo', { load: never as never, look: look(0) })).toBeNull()
    expect(await runsOnCount('github.com/owner/repo', { load: never as never, look: (async () => ({ status: 'unknown' })) as never })).toBeNull()
  })
  it('a failed read, a website and a skill: not known', async () => {
    for (const a of ['npmjs.com/package/react', 'example.com', 'mcp.example.com/mcp', 'github.com/anthropics/skills?skill=pdf']) {
      expect(await runsOnCount(a, { load: never as never, look: never as never }), a).toBeNull()
    }
  })
})

describe('AgentScore\'s own row in the list', () => {
  const OWN = 'github.com/Kryptoremontier/agentscore'
  const OTHER = '0x00000000000000000000000000000000000000Ad'
  const WEI = 10n ** 16n
  const stake = (wallet: string) => ({ wallet, shares: WEI, putInWei: WEI, since: 1 })
  const tileOf = (address: string, trust: string[], against: string[] = [], both: string[] = []) => {
    const item = itemOfAddress(address)
    const entry = { agentId: item.atomId, agentName: 'x', domain: { termId: '0x1', slug: 'ai-coding', label: 'AI / Coding' }, attesterStakes: trust.map(stake), againstStakes: against.map(stake), bothSides: both.map((wallet) => ({ wallet })) } as unknown as AttestedEntry
    const read: ItemsRead = { items: [{ id: item.atomId, address, kind: item.kind, group: null, atom: true }], attestations: { [item.atomId]: [entry] } }
    return itemTilesOf(read)[0]
  }
  it('only its builder has spoken: the row says so; the count beside it stays one person', () => {
    const tile = tileOf(OWN, [ADMIN_WALLET.toLowerCase()])
    expect(tile.people).toBe(1)
    expect(onlyItsBuilder(tile)).toBe(true)
    const html = renderToStaticMarkup(createElement(ListRow, { name: 'agentscore', kind: 'tool', people: { for: 1, against: 0, contexts: ['AI / Coding'], disputed: false, onlyItsBuilder: true } }))
    expect(html).toContain(ROW_BUILDER_SAYS)
    expect(html).toContain('for AI / Coding')
    expect(html).not.toContain('1 person')
  })
  it('anybody else, either side, or the builder about another tool: the ordinary sentence', () => {
    expect(onlyItsBuilder(tileOf(OWN, [OTHER]))).toBe(false)
    expect(onlyItsBuilder(tileOf(OWN, [ADMIN_WALLET, OTHER]))).toBe(false)
    expect(onlyItsBuilder(tileOf(OWN, [ADMIN_WALLET], [OTHER]))).toBe(false)
    expect(onlyItsBuilder(tileOf(OWN, [], [ADMIN_WALLET]))).toBe(false)
    expect(onlyItsBuilder(tileOf(OWN, [ADMIN_WALLET], [], [OTHER]))).toBe(false)
    expect(onlyItsBuilder(tileOf('github.com/facebook/react', [ADMIN_WALLET]))).toBe(false)
  })
  it('the list\'s rule module names no wallet and imports no label', () => {
    expect(src('lib/item-tiles.ts')).not.toMatch(/builder-wallet|own-builder|ADMIN_WALLET/)
  })
})
