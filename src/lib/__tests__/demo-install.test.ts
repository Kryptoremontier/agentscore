/**
 * Etap 13 — `npm run demo:install` (scripts/demo-install.ts): an agent is about to add three MCP
 * servers from the seed list and asks should_i_trust about each, under one stated policy. It prints
 * what the gate said — the decision, the summary, the people, the data's age — and nothing else:
 * no stand-in answer, no invented person, nothing installed, no address fetched.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { SEED_ENTRIES } from '../seed-items'

const META = { dataAgeSeconds: 12, dataReadAt: '2026-12-08T20:00:00.000Z' }
const SAY = 'https://agentscore-gilt.vercel.app/check?q='
const none = (address: string) => ({
  decision: 'deny', reason: 'Nobody has said anything about this yet.', summary: 'Nobody has said anything about this yet.', signal: 'none',
  people: [], peopleMore: 0, sayUrl: `${SAY}${address}`, meta: META,
})
const trusted = (address: string) => ({
  decision: 'allow', reason: '1 person trusts it; your policy needs at least 1. A person counts once they have trusted it for 7 days.',
  summary: '1 person trusts it for AI / Coding; 1 more counts from Dec 15.', signal: 'trusted',
  people: [
    { name: 'ada.eth', wallet: '0x00000000000000000000000000000000000000A1', side: 'trust', context: 'AI / Coding', since: '2026-11-01T00:00:00.000Z', counts: true, countsFrom: null },
    { name: null, wallet: '0x00000000000000000000000000000000000000B2', side: 'trust', context: 'AI / Coding', since: '2026-12-08T00:00:00.000Z', counts: false, countsFrom: '2026-12-15T00:00:00.000Z' },
  ],
  peopleMore: 0, sayUrl: `${SAY}${address}`, meta: META,
})

async function runDemo(opts: { mcpDown?: boolean; answer?: (address: string) => object; argv?: string[] } = {}) {
  vi.resetModules()
  const argv = process.argv
  process.argv = [...argv.slice(0, 2), ...(opts.argv ?? [])]
  const calls: Array<{ url: string; body: any }> = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}'))
    calls.push({ url, body })
    if (opts.mcpDown) throw new TypeError('fetch failed')
    const answer = (opts.answer ?? none)(body.params.arguments.address)
    return new Response(`event: message\ndata: ${JSON.stringify({ result: { content: [{ type: 'text', text: JSON.stringify(answer) }] }, jsonrpc: '2.0', id: 1 })}\n\n`)
  }))
  const lines: string[] = []
  vi.spyOn(console, 'log').mockImplementation((l = '') => { lines.push(String(l)) })
  try {
    const { run, SERVERS } = await import('../../../scripts/demo-install')
    await run
    return { out: lines.join('\n'), calls, SERVERS }
  } finally {
    process.argv = argv
  }
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('demo: an agent decides what to install', () => {
  it('three MCP servers, all on the seed list', async () => {
    const { SERVERS } = await runDemo()
    expect(SERVERS).toHaveLength(3)
    const mcp = SEED_ENTRIES.filter((s) => s.group === 'mcp').map((s) => s.address)
    for (const address of SERVERS) expect(mcp).toContain(address)
  })

  it('asks should_i_trust with each address under the one stated policy, and only AgentScore', async () => {
    const { calls, out, SERVERS } = await runDemo()
    expect(calls.map((c) => c.body.params)).toEqual(SERVERS.map((address) => ({ name: 'should_i_trust', arguments: { address, minPeople: 1 } })))
    expect(new Set(calls.map((c) => new URL(c.url).pathname))).toEqual(new Set(['/api/mcp/mcp']))
    expect(out).toContain('Its policy: at least 1 person has trusted it for 7 days or more.  {"minPeople":1}')
  })

  it('all three "none": says so, in plain words, and it is not a warning', async () => {
    const { out } = await runDemo()
    expect(out.match(/decision {2}DENY\n {3}signal {4}none\n {3}summary {3}Nobody has said anything about this yet\.\n {3}people {4}nobody yet/g)).toHaveLength(3)
    expect(out).toContain('All three answered "none": nobody has said anything about these servers yet.')
    expect(out).toContain('That is not a warning. It is where every tool starts.')
    expect(out).toContain('data      read 12 s ago (2026-12-08T20:00:00.000Z)')
    expect(out).toContain('does not add it on its own. Nobody has spoken yet, so it asks its human.')
    expect(out).not.toMatch(/adds it\./)
  })

  it('people are printed as the gate named them: name, wallet, context, since when, whether they count', async () => {
    const { out, SERVERS } = await runDemo({ answer: (a) => (a === 'github.com/microsoft/playwright-mcp' ? trusted(a) : none(a)) })
    expect(out).toContain('   people    ada.eth (0x0000…00A1) · AI / Coding · since Nov 1 · counts')
    expect(out).toContain('             0x0000…00B2 · AI / Coding · since Dec 8 · counts from Dec 15')
    expect(out).toContain('github.com/microsoft/playwright-mcp: adds it.')
    expect(out).not.toContain('All three answered "none"')
    // The link where a human can say it themselves, for each of the three.
    for (const address of SERVERS) expect(out).toContain(`  ${SAY}${address}`)
  })

  it('AgentScore unreachable → three unknowns, nothing added (no answer is not a yes)', async () => {
    const { out } = await runDemo({ mcpDown: true })
    expect(out.match(/decision {2}UNKNOWN/g)).toHaveLength(3)
    expect(out.match(/does not add it\. The answer could not be read, and that is not a yes\./g)).toHaveLength(3)
    expect(out).not.toMatch(/adds it\.|All three answered "none"/)
  })

  it('an answer without signal and people (an older server) is not acted on', async () => {
    const { out } = await runDemo({ answer: () => ({ decision: 'allow', reason: 'x', meta: META }) })
    expect(out.match(/decision {2}UNKNOWN/g)).toHaveLength(3)
    expect(out).not.toMatch(/adds it\./)
  })

  it('--first-minute states the other age rule in the policy it sends and prints', async () => {
    const { calls, out } = await runDemo({ argv: ['--first-minute'] })
    expect(calls[0].body.params.arguments).toEqual({ address: 'github.com/github/github-mcp-server', minPeople: 1, minAgeDays: 0 })
    expect(out).toContain('Its policy: at least 1 person trusts it, counted from their first minute.  {"minPeople":1,"minAgeDays":0}')
  })

  it('reads as a screen recording and runs with plain node', async () => {
    const { out } = await runDemo()
    expect(out).not.toMatch(/Error|at .*\.ts:\d+|undefined|null/)
    expect(out.split('\n').length).toBeLessThan(45)
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
    expect(pkg.scripts['demo:install']).toBe('node --experimental-strip-types --no-warnings scripts/demo-install.ts')
    const src = readFileSync('scripts/demo-install.ts', 'utf8')
    expect(src).not.toMatch(/^import /m)
    // Nothing is installed and no address is requested: the only fetch is the MCP call.
    expect(src.match(/fetch\(/g)).toHaveLength(1)
    expect(src).not.toMatch(/child_process|execSync|spawn|npm install|claude mcp add/)
  })
})
