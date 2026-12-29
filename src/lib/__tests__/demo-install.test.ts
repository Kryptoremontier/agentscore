/**
 * Etap 13 — `npm run demo:install` (scripts/demo-install.ts): an agent is about to add three MCP
 * servers and asks should_i_trust about each, under one stated policy. It prints what the gate
 * said — the decision, what its registry warns about (Etap 17, run B), the summary, the people, the
 * data's age — and nothing else: no stand-in answer, no invented person, nothing installed, no
 * address fetched.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseItemAddress } from '../item-address'

const META = { dataAgeSeconds: 12, dataReadAt: '2026-12-08T20:00:00.000Z' }
const SAY = 'https://agentscore-gilt.vercel.app/check?q='
const QUIET = { warnings: [], facts: { status: 'read', sources: ['npm', 'OSV'], unread: [] } }
const none = (address: string) => ({
  decision: 'deny', reason: 'Nobody has said anything about this yet.', summary: 'Nobody has said anything about this yet.', signal: 'none',
  people: [], peopleMore: 0, sayUrl: `${SAY}${address}`, meta: META, ...QUIET,
})
const HOLD_WARNING = 'npm says: "security holding package". npm keeps this name with a placeholder in place of a package.'
const hold = (address: string) => ({ ...none(address), reason: `${HOLD_WARNING} It is denied under every policy, whatever people have said.`, warnings: [HOLD_WARNING] })
const trusted = (address: string) => ({
  decision: 'allow', reason: '1 person trusts it; your policy needs at least 1. A person counts once they have trusted it for 7 days.',
  summary: '1 person trusts it for AI / Coding; 1 more counts from Dec 15.', signal: 'trusted',
  people: [
    { name: 'ada.eth', wallet: '0x00000000000000000000000000000000000000A1', side: 'trust', context: 'AI / Coding', since: '2026-11-01T00:00:00.000Z', counts: true, countsFrom: null },
    { name: null, wallet: '0x00000000000000000000000000000000000000B2', side: 'trust', context: 'AI / Coding', since: '2026-12-08T00:00:00.000Z', counts: false, countsFrom: '2026-12-15T00:00:00.000Z' },
  ],
  peopleMore: 0, sayUrl: `${SAY}${address}`, meta: META, ...QUIET,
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
  it('the three packages the owner named (Etap 17, run B), each an npm address the gate takes', async () => {
    const { SERVERS } = await runDemo()
    expect(SERVERS).toEqual(['npmjs.com/package/crossenv', 'npmjs.com/package/@modelcontextprotocol/server-github', 'npmjs.com/package/@playwright/mcp'])
    for (const address of SERVERS) expect(parseItemAddress(address)).toMatchObject({ status: 'item', item: { kind: 'npm' } })
  })

  it('asks should_i_trust with each address under the one stated policy, and only AgentScore', async () => {
    const { calls, out, SERVERS } = await runDemo()
    expect(calls.map((c) => c.body.params)).toEqual(SERVERS.map((address) => ({ name: 'should_i_trust', arguments: { address, minPeople: 1 } })))
    expect(new Set(calls.map((c) => new URL(c.url).pathname))).toEqual(new Set(['/api/mcp/mcp']))
    expect(out).toContain('Its policy: at least 1 person has trusted it for 7 days or more.  {"minPeople":1}')
  })

  it('all three "none": says so, in plain words, and it is not a warning', async () => {
    const { out } = await runDemo()
    expect(out.match(/decision {2}DENY\n {3}signal {4}none\n {3}registry {2}no warning \(npm, OSV\)\. That is not safety: these sources flagged nothing\.\n {3}summary {3}Nobody has said anything about this yet\.\n {3}people {4}nobody yet/g)).toHaveLength(3)
    expect(out).toContain('All three answered signal "none": nobody has said anything about these packages yet.')
    expect(out).toContain('That is not a warning, and it says nothing about safety. It is where every tool starts.')
    expect(out).toContain('data      read 12 s ago (2026-12-08T20:00:00.000Z)')
    expect(out).toContain('does not add it on its own. Nobody has spoken yet, so it asks its human.')
    expect(out).not.toMatch(/adds it\./)
  })

  it('people are printed as the gate named them: name, wallet, context, since when, whether they count', async () => {
    const { out, SERVERS } = await runDemo({ answer: (a) => (a === 'npmjs.com/package/@playwright/mcp' ? trusted(a) : none(a)) })
    expect(out).toContain('   people    ada.eth (0x0000…00A1) · AI / Coding · since Nov 1 · counts')
    expect(out).toContain('             0x0000…00B2 · AI / Coding · since Dec 8 · counts from Dec 15')
    expect(out).toContain('npmjs.com/package/@playwright/mcp: adds it.')
    expect(out).not.toContain('All three answered "none"')
    // The link where a human can say it themselves, for each of the three.
    for (const address of SERVERS) expect(out).toContain(`  ${SAY}${address}`)
  })

  it('what its registry says is printed as the gate said it, and the agent shows it to its human', async () => {
    const { out } = await runDemo({ answer: (a) => (a === 'npmjs.com/package/crossenv' ? hold(a) : none(a)) })
    expect(out).toContain(`   registry  ${HOLD_WARNING}`)
    expect(out).toContain('npmjs.com/package/crossenv: does not add it, and shows its human what the registry says.')
    expect(out).toContain('npmjs.com/package/@playwright/mcp: does not add it on its own. Nobody has spoken yet, so it asks its human.')
  })

  it('a registry that was not read is never "no warning"', async () => {
    const unread = (a: string) => ({ ...none(a), warnings: [], facts: { status: 'unread', sources: [], unread: ['npm'] } })
    const partial = (a: string) => ({ ...none(a), warnings: [], facts: { status: 'partial', sources: ['npm'], unread: ['OSV'] } })
    const { out } = await runDemo({ answer: (a) => (a === 'npmjs.com/package/crossenv' ? unread(a) : partial(a)) })
    expect(out).toContain('   registry  could not be read, which is not "no warnings"')
    expect(out).toContain('   registry  no warning (npm). That is not safety: these sources flagged nothing.\n             could not read: OSV')
    // An AgentScore older than the facts: said, never taken for "no warning".
    const older = await runDemo({ answer: (a) => { const { warnings: _w, facts: _f, ...rest } = none(a) as Record<string, unknown>; return rest } })
    expect(older.out.match(/ {3}registry {2}not in this answer/g)).toHaveLength(3)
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
    expect(calls[0].body.params.arguments).toEqual({ address: 'npmjs.com/package/crossenv', minPeople: 1, minAgeDays: 0 })
    expect(out).toContain('Its policy: at least 1 person trusts it, counted from their first minute.  {"minPeople":1,"minAgeDays":0}')
  })

  it('reads as a screen recording and runs with plain node', async () => {
    const { out } = await runDemo()
    expect(out).not.toMatch(/Error|at .*\.ts:\d+|undefined|null/)
    expect(out.split('\n').length).toBeLessThan(50)
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
    expect(pkg.scripts['demo:install']).toBe('node --experimental-strip-types --no-warnings scripts/demo-install.ts')
    const src = readFileSync('scripts/demo-install.ts', 'utf8')
    expect(src).not.toMatch(/^import /m)
    // Nothing is installed and no address is requested: the only fetch is the MCP call.
    expect(src.match(/fetch\(/g)).toHaveLength(1)
    expect(src).not.toMatch(/child_process|execSync|spawn|npm install|claude mcp add/)
  })
})
