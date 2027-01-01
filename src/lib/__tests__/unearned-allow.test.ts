/**
 * PR 93, before its merge: an `allow` under `policy=warnings` is earned. Nothing checked, another version named, or two
 * commands in one line are each `unknown`, over REST, in a batch and on both MCP servers. The real gate runs; the people
 * (nobody has spoken) and the registries' recorded answers stand in for the network.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const AGENT = `0x${'ab'.repeat(32)}`
vi.mock('../check-data', async () => {
  const { parseItemAddress } = await import('../item-address')
  return {
    checkLookup: async (raw: string) => {
      const p = parseItemAddress(raw)
      const none = { resolution: { status: 'not-found' as const }, card: null, address: null }
      if (p.status === 'not-an-address') return none
      return { ...none, address: p.status === 'item' ? { status: 'no-atom' as const, card: { name: p.item.address, item: { address: p.item.address } } } : p }
    },
  }
})
vi.mock('../api-data', async (orig) => ({ ...(await orig<typeof import('../api-data')>()), getGateSubject: async () => ({ status: 'found', name: 'An agent', attested: [] }) }))
vi.mock('../arp-usage', async (orig) => ({ ...(await orig<typeof import('../arp-usage')>()), getArpUsage: async () => null }))
vi.mock('../people-of-address', async () => ({ peopleOfAddress: async () => (await import('./registry-recorded')).NOBODY }))
vi.mock('../gate-labels', async (orig) => ({ ...(await orig<typeof import('../gate-labels')>()), withGateLabels: async (a: unknown) => a }))
vi.mock('../gate-calls', async (orig) => ({ ...(await orig<typeof import('../gate-calls')>()), recordGateCall: async () => undefined }))
vi.mock('../registry-facts-read', async (orig) => {
  const real = await orig<typeof import('../registry-facts-read')>()
  return {
    ...real, warmFacts: async () => {}, packageOfRepo: async () => null,
    factsOfAddress: async (address: string | null | undefined, repo?: boolean) => {
      // Imported when it is called: that module reads this one.
      const { recordedDeps, RECORDED_NOW } = await import('./registry-recorded')
      return real.factsOfAddress(address, repo, recordedDeps(), RECORDED_NOW)
    },
  }
})

import { resetGithubPauseForTests } from '../registry-docs'
import { NOTHING_CHECKED_REASON, otherVersionReason, warningsDecision, SECURITY_HOLD_REASON } from '../gate-facts'
import { COMMAND_SAYS, isLatest, pageToAsk, toolNamedBy, versionNamedIn } from '../tool-command'
import { NO_FACTS, type FactsSource, type RegistryFacts } from '../registry-facts'
import { itemOfAddress, parseItemAddress } from '../item-address'
import { npm } from './registry-recorded'

/** @playwright/mcp's latest in the recorded answers. */
const LATEST = '0.0.88'
type Answer = { decision: string; reason: string; facts: RegistryFacts; warnings: string[]; candidates?: { id: string }[] }

const rest = async (q: string, policy = 'policy=warnings'): Promise<Answer> => {
  const { GET } = await import('@/app/api/v1/gate/route')
  return (await (await GET(new NextRequest(`http://localhost/api/v1/gate?q=${encodeURIComponent(q)}&${policy}`))).json()).data
}
const batch = async (addresses: string[]): Promise<Answer[]> => {
  const { POST } = await import('@/app/api/v1/gate/batch/route')
  const res = await POST(new NextRequest('http://localhost/api/v1/gate/batch', { method: 'POST', body: JSON.stringify({ addresses, policy: 'warnings' }) }))
  return (await res.json()).data.results.map((r: { answer: Answer }) => r.answer)
}
const mcp = async (server: 'mcp' | 'mcp-gate', args: Record<string, unknown>): Promise<unknown> => {
  const { POST } = server === 'mcp' ? await import('@/app/api/mcp/[transport]/route') : await import('@/app/api/mcp-gate/[transport]/route')
  const res = await POST(new Request(`http://localhost/api/${server}/mcp`, {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'should_i_trust', arguments: { ...args, policy: 'warnings' } } }),
  }))
  const raw = await res.text()
  return JSON.parse(JSON.parse(raw.includes('data:') ? raw.split('\n').find((l) => l.startsWith('data:'))!.slice(5) : raw).result.content[0].text)
}

const CASES: ReadonlyArray<[asked: string, decision: string, reason: string | RegExp]> = [
  ['https://mcp.example.com/sse', 'unknown', NOTHING_CHECKED_REASON],
  ['docker run -i --rm mcp/fetch', 'unknown', NOTHING_CHECKED_REASON],
  ['hub.docker.com/r/mcp/fetch', 'unknown', NOTHING_CHECKED_REASON],
  ['example.com', 'unknown', NOTHING_CHECKED_REASON],
  [AGENT, 'unknown', NOTHING_CHECKED_REASON],
  ['npx -y @playwright/mcp@0.0.1', 'unknown', otherVersionReason('0.0.1', LATEST)],
  ['@playwright/mcp@0.0.1', 'unknown', otherVersionReason('0.0.1', LATEST)],
  ['https://www.npmjs.com/package/@playwright/mcp/v/0.0.1', 'unknown', otherVersionReason('0.0.1', LATEST)],
  ['viem@1.0.1', 'unknown', /^You asked about 1\.0\.1\. Only the latest version of a package is checked\. .*npmjs\.com\/package\/viem/],
  ['npx -y @playwright/mcp@latest && npx -y crossenv', 'unknown', COMMAND_SAYS.several],
  ['npx -y @playwright/mcp@latest\nnpx -y crossenv', 'unknown', COMMAND_SAYS.several],
  // What stays as it is: the latest, a range, a tag, no version; and what denies, whatever version is named.
  [`npx -y @playwright/mcp@${LATEST}`, 'allow', /^No warnings from npm, GitHub, OSV\./],
  ['npx -y @playwright/mcp@latest', 'allow', /^No warnings from npm, GitHub, OSV\./],
  ['npx -y @playwright/mcp@^0.0.1', 'allow', /^No warnings from npm, GitHub, OSV\./],
  [npm('@playwright/mcp'), 'allow', /^No warnings from npm, GitHub, OSV\./],
  ['npx -y crossenv@6.1.1', 'deny', SECURITY_HOLD_REASON],
  ['npx -y loadsh@0.0.3', 'deny', /^Deprecated\. npm says/],
]

beforeEach(() => resetGithubPauseForTests())

describe('the same answer at every door', () => {
  it.each(CASES)('%j: %s', async (asked, decision, reason) => {
    const a = await rest(asked)
    expect(a.decision).toBe(decision)
    if (typeof reason === 'string') expect(a.reason).toBe(reason)
    else expect(a.reason).toMatch(reason)
  })
  it('the batch and both MCP servers, one by one and as a list, answer what REST answers', async () => {
    const asked = CASES.map(([a]) => a)
    const same = (x: unknown) => { const { decision, reason } = x as Answer; return { decision, reason } }
    const one = []
    for (const a of asked) one.push(same(await rest(a)))
    expect((await batch(asked)).map(same)).toEqual(one)
    for (const server of ['mcp', 'mcp-gate'] as const) {
      expect(((await mcp(server, { addresses: asked })) as { results: { answer: Answer }[] }).results.map((r) => same(r.answer)), server).toEqual(one)
      for (const i of [0, 5, 9]) expect(same(await mcp(server, { address: asked[i] })), `${server} ${asked[i]}`).toEqual(one[i])
    }
  })
  it('the sentences are the owner\'s', () => {
    expect(NOTHING_CHECKED_REASON).toBe('There is no registry to ask about this, so nothing was checked. This is not a yes.')
    expect(otherVersionReason('1.0.1', '1.32.3')).toBe('You asked about 1.0.1. Only the latest version (1.32.3) was checked.')
    expect(COMMAND_SAYS.several).toBe('This line runs more than one command. Ask about one at a time.')
  })
  it('the default policy does not look at the version: nobody has spoken is still a deny', async () => {
    for (const q of ['npx -y @playwright/mcp@0.0.1', 'https://mcp.example.com/sse']) expect((await rest(q, '')).decision, q).toBe('deny')
  })
})

describe('an allow names a source that was read', () => {
  const SOURCES: FactsSource[] = ['npm', 'PyPI', 'GitHub', 'OSV']
  const subsets = SOURCES.reduce<FactsSource[][]>((all, s) => [...all, ...all.map((x) => [...x, s])], [[]])
  it('over every mix of read and unread sources, with and without a warning that does not deny', () => {
    let allows = 0
    for (const status of ['read', 'partial', 'unread', 'none'] as const) for (const sources of subsets) for (const unread of subsets) for (const warnings of [[], [{ kind: 'new' as const, text: 'First published 3 days ago.' }]]) {
      const a = warningsDecision({ facts: { ...NO_FACTS, status, sources, unread }, warnings, found: true }, null, npm('x'))
      if (a.decision !== 'allow') continue
      allows++
      const read = sources.filter((s) => !unread.includes(s))
      expect(read.length, JSON.stringify({ status, sources, unread })).toBeGreaterThan(0)
      for (const s of read) expect(a.reason).toContain(s)
      expect(status === 'none' || status === 'unread').toBe(false)
    }
    expect(allows).toBeGreaterThan(0)
  })
  it('a version is compared as its registry compares it; a latest nobody read is never "the same"', () => {
    expect(isLatest(npm('x'), 'v1.2.3', '1.2.3')).toBe(true)
    expect(isLatest(npm('x'), '1.2.3+build', '1.2.3')).toBe(true)
    expect(isLatest(npm('x'), '1.2.3-rc.1', '1.2.3')).toBe(false)
    expect(isLatest('pypi.org/project/x', '1.0', '1.0.0')).toBe(true)
    expect(isLatest('pypi.org/project/x', '1.0', '1.0.1')).toBe(false)
    const facts: RegistryFacts = { ...NO_FACTS, status: 'read', sources: ['npm', 'OSV'] }
    expect(warningsDecision({ facts, warnings: [], found: true, latest: null }, null, npm('x'), '1.0.0')).toEqual({ decision: 'unknown', reason: 'You asked about 1.0.0. Only the latest version was checked.' })
  })
})

describe('the version beside the address', () => {
  it.each([
    ['npx -y @modelcontextprotocol/sdk@1.0.1', '1.0.1'], ['npx viem@2.0.0-beta.1', '2.0.0-beta.1'], ['claude mcp add x -- npx -y viem@1.0.1', '1.0.1'],
    ['uvx mcp-server-fetch==1.0', '1.0'], ['uvx mcp-server-fetch@2025.1.2', '2025.1.2'], ['pipx run "black[d]==24.1"', '24.1'], ['requests==2.31.0', '2.31.0'],
    ['viem@1.0.1', '1.0.1'], ['npmjs.com/package/event-stream/v/3.3.6', '3.3.6'], ['https://pypi.org/project/requests/2.31.0/#files', '2.31.0'],
    ['npmjs.com/package/viem/v/1.0.1/index.js', '1.0.1'], [`npx viem@1.0.1-${'x'.repeat(80)}`, `1.0.1-${'x'.repeat(80)}`],
    ['npx viem@latest', null], ['npx viem@^1.0.1', null], ['npx viem@1', null], ['npx viem@1.2', null], ['npx viem@next', null], ['npx viem', null], ['uvx ruff@latest', null],
    ['uvx x==1.*', null], ['uvx x>=1.0', null], ['viem@2', null], ['viem', null], ['npmjs.com/package/viem', null], ['npmjs.com/package/viem/v/latest', null], ['github.com/owner/repo/tree/v1.0.0', null],
    ['docker run mcp/fetch:1.0.0', null],
  ])('%s → %s', (asked, version) => expect(versionNamedIn(asked)).toBe(version))

  it('is in no address and in no atom; a form asks with the registry\'s own page for it', () => {
    for (const [line, address, page] of [
      ['npx -y @playwright/mcp@0.0.1', npm('@playwright/mcp'), `${npm('@playwright/mcp')}/v/0.0.1`],
      ['uvx ruff@0.3.0', 'pypi.org/project/ruff', 'pypi.org/project/ruff/0.3.0'],
    ]) {
      const n = toolNamedBy(line) as { address: string; version?: string }
      expect(n.address).toBe(address)
      expect(pageToAsk(n)).toBe(page)
      const parsed = parseItemAddress(page)
      expect(parsed.status === 'item' && parsed.item.atomId).toBe(itemOfAddress(address).atomId)
      expect(versionNamedIn(page)).toBe(n.version)
    }
  })
})

describe('more than one command in one line', () => {
  it.each([
    'npx -y a && npx -y b', 'npx a || npx b', 'npx a; npx b', 'npx a | npx b', 'npx a & npx b', 'npx a\nnpx b', 'npx a&&npx b', 'cd /tmp && npx -y a', 'npx -y a && rm -rf x',
    '@playwright/mcp && npx crossenv', 'claude mcp add x -- npx -y a && npx -y b', 'npx -y a $(npx -y b)', 'npx -y a `npx -y b`', "npx a # don't\nnpx b",
  ])('%j', (line) => expect(toolNamedBy(line)).toEqual({ status: 'several' }))
  it.each([
    'npx -y viem', 'npx -y viem > log 2>&1', 'npx -y viem;', 'npx -y viem &', '# install\nnpx -y viem', 'docker run -v $(pwd):/data mcp/fetch', 'claude mcp add \\\n  --transport http linear https://mcp.linear.app/mcp',
    'claude mcp add --transport http linear "https://mcp.linear.app/mcp?a=1&b=2"', "claude mcp add-json x '{\"command\":\"npx\",\n\"args\":[\"-y\",\"viem\"]}'",
  ])('one: %j', (line) => expect(toolNamedBy(line).status).toBe('tool'))
  it('words with a sign between them are a name, not commands', () => {
    for (const n of ['Tom & Jerry', 'Agent | Trading', 'https://example.com/page?a=1&b=2']) expect(toolNamedBy(n), n).toEqual({ status: 'as-is' })
  })
})
