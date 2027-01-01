/** Etap 19 A: the pages of the agent's door: /docs for a builder, /gate under both policies, an agent's page in its first HTML. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { COMMAND_SAYS } from '../tool-command'
import { otherPolicyQuery, policySide } from '../gate-page'
import { GATE_POLICIES } from '../gate-docs'
import { DOCS_COPY } from '../people-copy'

const gateAnswerFor = vi.hoisted(() => vi.fn())
vi.mock('../gate-answer', () => ({ gateAnswerFor }))
beforeEach(() => gateAnswerFor.mockReset().mockImplementation(async (q: string, policy: unknown) => ({ q, policy })))

const src = (f: string) => readFileSync(`src/${f}`, 'utf8')

describe('/docs: five steps for a builder', () => {
  const docs = src('app/docs/page.tsx')
  it('in the order a builder needs them: the server, the line, REST, the two policies, the fields', () => {
    const ids = [...docs.matchAll(/<Step n=\{(\d)\} id=(?:\{(\w+)\}|"([\w-]+)")/g)].map((m) => [Number(m[1]), m[2] ?? m[3]])
    expect(ids).toEqual([[1, 'ASK_FIRST_ANCHOR'], [2, 'rules-file'], [3, 'rest'], [4, 'policies'], [5, 'GATE_ANSWER_ANCHOR']])
  })
  it('nothing of the older product is on it: no register, stake, evaluators, fee model; one link to the archive holds them', () => {
    const words = docs.replace(/\/\*[\s\S]*?\*\//g, '') + JSON.stringify(DOCS_COPY)
    expect(words).not.toMatch(/stake on|fee model|bonding curve|Ethereum|Platform Documentation/i)
    expect(docs).toContain('/archive/docs')
    expect(existsSync('src/app/archive/docs/page.tsx')).toBe(true)
  })
  it('the older anchors lead to the archive, and only the ones that moved', () => {
    const moved = src('components/docs/MovedTabs.tsx')
    expect(moved).toMatch(/\/archive\/docs/)
    expect(moved).not.toMatch(/fetch\(/)
  })
  it('both policies, each with the question it answers', () => {
    expect(GATE_POLICIES.map((p) => [p.id, p.question])).toEqual([['people', 'Do people say it works?'], ['warnings', 'Does its registry warn about it?']])
    expect(docs).toMatch(/GATE_POLICIES\.map/)
    expect(src('components/gate/GatePolicies.tsx')).toMatch(/GATE_POLICIES\.map/)
    expect(JSON.stringify(GATE_POLICIES)).not.toMatch(/\bsafe/i)
  })
})

describe('/gate: one thing under both policies', () => {
  it('the other of the two: registry facts beside any policy on people, the default beside registry facts', () => {
    for (const people of ['', 'minPeople=1&area=AI', 'denyOn=archived']) expect([policySide(people), otherPolicyQuery(people)], people).toEqual(['people', 'policy=warnings'])
    expect([policySide('policy=warnings'), otherPolicyQuery('policy=warnings&maxPeopleAgainst=0')]).toEqual(['warnings', ''])
  })
  it('each is the gate\'s own answer under its own policy', async () => {
    const { readGateForPage, readOtherForPage } = await import('../gate-page-data')
    const read = await readGateForPage({ q: 'npmjs.com/package/viem' })
    if (read.status !== 'asked') throw new Error(read.status)
    await readOtherForPage(read)
    expect(gateAnswerFor.mock.calls.map((c) => [c[0], c[1]])).toEqual([['npmjs.com/package/viem', { minTier: 'trusted' }], ['npmjs.com/package/viem', { policy: 'warnings' }]])
  })
  it('a command leads to its tool\'s page with the policy kept; one that names nothing is refused without its text', async () => {
    const { readGateForPage } = await import('../gate-page-data')
    expect(await readGateForPage({ q: 'npx -y @playwright/mcp@latest --token planted', policy: 'warnings' })).toEqual({ status: 'named', address: 'npmjs.com/package/@playwright/mcp', policyQuery: 'policy=warnings' })
    expect(await readGateForPage({ q: 'node /home/me/planted.js' })).toEqual({ status: 'refused', q: '', error: COMMAND_SAYS.own })
    expect(gateAnswerFor).not.toHaveBeenCalled()
  })
})

describe('/agents/:id: the name and the people are in the first HTML', () => {
  const page = src('app/agents/[id]/page.tsx')
  const client = src('app/agents/[id]/agent-detail-client.tsx')
  it('the server reads the card every surface shares, waits four seconds at most, and a failed read is the older page', () => {
    expect(page).not.toMatch(/^'use client'/)
    expect(page).toMatch(/FIRST_HTML_WAIT_MS = 4_000/)
    expect(page).toMatch(/checkCard\(id\)\.catch\(\(\) => null\)/)
    expect(page).toMatch(/<AgentDetail first=\{card \? encodeForCache\(card\) : null\} \/>/)
    expect(client).toMatch(/if \(loading && first\) return <FirstCard encoded=\{first\} \/>/)
  })
  it('people that were not read are said as not read, never as nobody', () => {
    expect(client).toMatch(/const read = card\.attesters !== null && card\.against !== null/)
    expect(client).toMatch(/count=\{read \? \{ for: card\.attesters!\.length, against: card\.against!\.length \} : null\}/)
  })
})
