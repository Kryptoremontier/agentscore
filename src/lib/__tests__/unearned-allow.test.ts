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
import { COMMAND_SAYS, pageToAsk, toolNamedBy, versionNamedIn } from '../tool-command'
import { NO_FACTS, type FactsSource, type RegistryFacts } from '../registry-facts'
import { itemOfAddress, parseItemAddress } from '../item-address'
import { notTheLatest } from '../version-written'
import { npm } from './registry-recorded'

/** @playwright/mcp's latest in the recorded answers. */
const LATEST = '0.0.88'
type Answer = { decision: string; reason: string; facts: RegistryFacts; warnings: string[]; candidates?: { id: string; origin: string }[] }
/** What no warning is about: the latest, by its number. */
const CLEAN = /^No warnings for its latest version \(0\.0\.88\) from npm, GitHub, OSV\./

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
  // Etap 20 A: what is installed decides, not the name in front.
  ['npx -y lodash@npm:crossenv', 'deny', SECURITY_HOLD_REASON],
  ['lodash@npm:crossenv', 'deny', SECURITY_HOLD_REASON],
  ['npx -y -p @playwright/mcp -p crossenv mcp', 'unknown', COMMAND_SAYS.packages],
  ['npx --package=@playwright/mcp --package crossenv mcp', 'unknown', COMMAND_SAYS.packages],
  ['uvx --with requests mcp-server-fetch', 'unknown', COMMAND_SAYS.packages],
  ['npx -y a@https://example.com/a.tgz', 'unknown', COMMAND_SAYS.url],
  ['@playwright/mcp@https://example.com/a.tgz', 'unknown', COMMAND_SAYS.url],
  ['npx -y @playwright/mcp@next', 'unknown', otherVersionReason('next', LATEST)],
  ['https://www.npmjs.com/package/@playwright/mcp/v/beta', 'unknown', otherVersionReason('beta', LATEST)],
  // What stays as it is: the latest, a range, no version; and what denies, whatever version is named.
  [`npx -y @playwright/mcp@${LATEST}`, 'allow', CLEAN],
  ['npx -y @playwright/mcp@latest', 'allow', CLEAN],
  ['npx -y @playwright/mcp@^0.0.88', 'allow', CLEAN],
  ['npx -y @playwright/mcp@0', 'allow', CLEAN],
  ['npx -y @playwright/mcp@0.0.x', 'allow', CLEAN],
  // Etap 20 A2, b: written in part. npm reads ^0.0.1 as 0.0.1 alone, so the latest is not what it installs.
  ['npx -y @playwright/mcp@^0.0.1', 'unknown', otherVersionReason('^0.0.1', LATEST)],
  ['npx -y @playwright/mcp@1.0', 'unknown', otherVersionReason('1.0', LATEST)],
  ['npx -y @playwright/mcp@1.0.x', 'unknown', otherVersionReason('1.0.x', LATEST)],
  ['npx -y @playwright/mcp@<0.0.5', 'unknown', otherVersionReason('<0.0.5', LATEST)],
  ['npx -y "@playwright/mcp@>=0.0.1 <0.0.5"', 'unknown', otherVersionReason('>=0.0.1 <0.0.5', LATEST)],
  ['@playwright/mcp@1.0', 'unknown', otherVersionReason('1.0', LATEST)],
  ['npx -y github:microsoft/playwright-mcp#v0.0.1', 'unknown', otherVersionReason('v0.0.1', null)],
  // a: a command inside another, whatever it runs.
  ['npx -y @playwright/mcp $(npm install crossenv)', 'unknown', COMMAND_SAYS.several],
  ['npx -y @playwright/mcp <(npm i crossenv)', 'unknown', COMMAND_SAYS.several],
  ['npx -y @playwright/mcp --out >(tee x)', 'unknown', COMMAND_SAYS.several],
  ['npx -y @playwright/mcp `date`', 'unknown', COMMAND_SAYS.several],
  ['npx -y @playwright/mcp "$(npm i crossenv)"', 'unknown', COMMAND_SAYS.several],
  ['npx -y @playwright/mcp $(npm install crossenv', 'unknown', COMMAND_SAYS.several],
  ['X=$(npm i crossenv) npx -y @playwright/mcp', 'unknown', COMMAND_SAYS.several],
  ['claude mcp add x -- npx -y @playwright/mcp $(npm i crossenv)', 'unknown', COMMAND_SAYS.several],
  ['npx -y mcp-remote@0.0.1 https://mcp.sentry.dev/mcp', 'unknown', COMMAND_SAYS.packages],
  [npm('@playwright/mcp'), 'allow', CLEAN],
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
    const one: ReturnType<typeof same>[] = []
    for (const a of asked) one.push(same(await rest(a)))
    expect((await batch(asked.slice(0, 20))).map(same)).toEqual(one.slice(0, 20))
    expect((await batch(asked.slice(20, 40))).map(same)).toEqual(one.slice(20, 40))
    expect((await batch(asked.slice(40))).map(same)).toEqual(one.slice(40))
    for (const server of ['mcp', 'mcp-gate'] as const) {
      for (const part of [asked.slice(0, 20), asked.slice(20, 40), asked.slice(40)]) expect(((await mcp(server, { addresses: part })) as { results: { answer: Answer }[] }).results.map((r) => same(r.answer)), server).toEqual(part.map((a) => one[asked.indexOf(a)]))
      for (const i of [0, 5, 9, 11, 13]) expect(same(await mcp(server, { address: asked[i] })), `${server} ${asked[i]}`).toEqual(one[i])
    }
  })
  it('/gate answers the same: a command becomes its page with what it wrote as the version, or is refused with the sentence', async () => {
    const { readGateForPage } = await import('../gate-page-data')
    for (const [asked, decision, reason] of CASES) {
      let page = await readGateForPage({ q: asked, policy: 'warnings' })
      if (page.status === 'named') page = await readGateForPage({ q: page.address, policy: 'warnings' })
      if (page.status === 'refused') {
        expect(decision, asked).toBe('unknown')
        expect(page.error, asked).toBe(reason)
      } else {
        const view = page.status === 'asked' && page.view.status === 'answer' ? page.view.answer : null
        expect(view?.decision, asked).toBe(decision)
      }
    }
  })
  it('a range the latest satisfies names no other version; one it does not is said as it is written', async () => {
    for (const [q, named] of [['^0.0.88', null], ['0', null], ['latest', null], [LATEST, LATEST], ['1.0', '1.0'], ['1.0.x', '1.0.x'], ['<0.0.5', '<0.0.5'], ['^0.0.1', '^0.0.1']] as const) {
      for (const policy of ['policy=warnings', '']) expect((await rest(`npx -y @playwright/mcp@${q}`, policy)).facts.versionNamed, `${q} ${policy}`).toBe(named)
    }
  })
  it('the default policy answers about the package as before, whatever range is written', async () => {
    const plain = await rest('npx -y @playwright/mcp', '')
    for (const v of ['1.0', '^0.0.88', '<0.0.5']) expect(await rest(`npx -y @playwright/mcp@${v}`, '')).toMatchObject({ decision: plain.decision, reason: plain.reason })
  })
  it('the sentences are the owner\'s', () => {
    expect(NOTHING_CHECKED_REASON).toBe('There is no registry to ask about this, so nothing was checked. This is not a yes.')
    expect(otherVersionReason('1.0.1', '1.32.3')).toBe('You asked about 1.0.1. Only the latest version (1.32.3) was checked.')
    expect(COMMAND_SAYS.packages).toBe('This command installs more than one package. Ask about each.')
    expect(COMMAND_SAYS.several).toBe('This line runs more than one command. Ask about one at a time.')
  })
  it('several packages: each of them is named, to ask about', async () => {
    const a = await rest('npx -y -p @playwright/mcp -p crossenv mcp')
    expect(a.candidates?.map((c) => [c.id, c.origin])).toEqual([[npm('@playwright/mcp'), 'npm'], [npm('crossenv'), 'npm']])
  })
  it('the default policy answers about the first package as before; a package from a URL has nobody to ask about', async () => {
    const [both, first] = [await rest('npx -y -p @playwright/mcp -p crossenv mcp', ''), await rest('npx -y @playwright/mcp', '')]
    expect([both.decision, both.reason]).toEqual([first.decision, first.reason])
    expect(await rest('npx -y a@https://example.com/a.tgz', '')).toMatchObject({ decision: 'unknown', reason: COMMAND_SAYS.url })
  })
  it('`facts` says which version was asked about and which one was named, under every policy', async () => {
    for (const policy of ['policy=warnings', '']) {
      expect((await rest('npx -y @playwright/mcp@0.0.1', policy)).facts).toMatchObject({ version: LATEST, versionNamed: '0.0.1' })
      expect((await rest('npx -y @playwright/mcp@next', policy)).facts).toMatchObject({ version: LATEST, versionNamed: 'next' })
      expect((await rest(npm('@playwright/mcp'), policy)).facts).toMatchObject({ version: LATEST, versionNamed: null })
    }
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
    expect(notTheLatest(npm('x'), 'v1.2.3', '1.2.3')).toBeNull()
    expect(notTheLatest(npm('x'), '1.2.3-rc.1', '1.2.3')).toBe('1.2.3-rc.1')
    expect(notTheLatest('pypi.org/project/x', '1.0', '1.0.1')).toBe('1.0')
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
    ['npx viem@latest', null], ['npx viem@^1.0.1', '^1.0.1'], ['npx viem@1', '1'], ['npx viem@1.2', '1.2'], ['npx viem@<1.5', '<1.5'], ['npx viem@next', 'next'], ['npx viem', null], ['uvx ruff@latest', null],
    ['uvx x==1.*', '1.*'], ['uvx x>=1.0', '>=1.0'], ['uvx "mcp[cli]<1.2"', '<1.2'], ['uvx "mcp >=1, <2 ; python_version > 3"', '>=1,<2'], ['mcp<1.2', '<1.2'], ['viem@2', '2'], ['uvx --from git+https://github.com/o/r@v1#egg=x tool', 'v1'],
    ['npmjs.com/package/viem/v/^1.0.0', '^1.0.0'], ['github.com/owner/repo/releases/tag/v1.0.0', 'v1.0.0'], ['viem', null], ['npmjs.com/package/viem', null], ['npmjs.com/package/viem/v/latest', null], ['github.com/owner/repo/tree/v1.0.0', null],
    ['docker run mcp/fetch:1.0.0', '1.0.0'], ['docker run mcp/fetch:latest', null],
  ])('%s → %s', (asked, version) => expect(versionNamedIn(asked)).toBe(version))

  it('is in no address and in no atom; a form asks with the registry\'s own page for it', () => {
    for (const [line, address, page] of [
      ['npx -y @playwright/mcp@0.0.1', npm('@playwright/mcp'), `${npm('@playwright/mcp')}/v/0.0.1`],
      ['uvx ruff@0.3.0', 'pypi.org/project/ruff', 'pypi.org/project/ruff/0.3.0'],
      ['npx -y viem@1.0', npm('viem'), `${npm('viem')}/v/1.0`],
      ['npx -y "viem@>=1 <2"', npm('viem'), `${npm('viem')}/v/>=1%20<2`],
      ['uvx "mcp<1.2"', 'pypi.org/project/mcp', 'pypi.org/project/mcp/<1.2'],
      ['npx github:o/r#v1', 'github.com/o/r', 'github.com/o/r/releases/tag/v1'],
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
    '@playwright/mcp && npx crossenv', 'claude mcp add x -- npx -y a && npx -y b', 'npx -y a $(npx -y b)', 'npx -y a `npx -y b`', 'npx -y a $(npm install b)', 'npx -y a <(npm i b)', 'npx -y a `date`', 'npx -y a (npm i b)', 'docker run -v $(pwd):/data mcp/fetch', "npx a # don't\nnpx b",
  ])('%j', (line) => expect(toolNamedBy(line)).toEqual({ status: 'several' }))
  it.each([
    'npx -y viem', 'npx -y viem > log 2>&1', 'npx -y viem;', 'npx -y viem &', '# install\nnpx -y viem', 'docker run -v /data:/data mcp/fetch', 'npx -y viem --name "a (b)"', 'claude mcp add \\\n  --transport http linear https://mcp.linear.app/mcp',
    'claude mcp add --transport http linear "https://mcp.linear.app/mcp?a=1&b=2"', "claude mcp add-json x '{\"command\":\"npx\",\n\"args\":[\"-y\",\"viem\"]}'",
  ])('one: %j', (line) => expect(toolNamedBy(line).status).toBe('tool'))
  it('words with a sign between them are a name, not commands', () => {
    for (const n of ['Tom & Jerry', 'Agent | Trading', 'https://example.com/page?a=1&b=2']) expect(toolNamedBy(n), n).toEqual({ status: 'as-is' })
  })
})
