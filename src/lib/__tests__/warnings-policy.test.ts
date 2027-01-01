/**
 * Etap 19 A: `policy=warnings`, decided on the registries' recorded answers (fixtures/registry-recorded.json). The
 * question it answers is "does its registry warn about it?": it asks for no people, it never says more than what was
 * read, and a source that did not answer is never an `allow`.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { resetGithubPauseForTests } from '../registry-docs'
import { GATE_FACTS_NOT_READ, decideTrustGate, parseGatePolicy, type GateAnswer } from '../trust-gate'
import { SECURITY_HOLD_REASON, withGateFacts } from '../gate-facts'
import { network, npm, recordedDeps as deps } from './registry-recorded'

beforeEach(() => resetGithubPauseForTests())

type Decided = Pick<GateAnswer, 'decision' | 'reason' | 'subject' | 'policy'> & Partial<GateAnswer>
/** What the people's step leaves under this policy: nobody denied it, and its registry is still to be read. */
const open = (address: string, over: Partial<Decided> = {}): Decided => ({
  decision: 'unknown', reason: GATE_FACTS_NOT_READ, policy: { policy: 'warnings', minAgeDays: 7 } as GateAnswer['policy'], signal: 'none', peopleVouching: 0,
  summary: 'Nobody has said anything about this yet.', subject: { kind: 'item', name: address, address, atom: false } as GateAnswer['subject'], ...over,
})
const ask = (address: string, over: Partial<Decided> = {}, d = deps()) => withGateFacts(open(address, over), null, d)

describe('the decision is the registry\'s', () => {
  it('@playwright/mcp: an allow that says what was read, that nobody has spoken, and that no people were asked for', async () => {
    const a = await ask(npm('@playwright/mcp'))
    expect(a.decision).toBe('allow')
    expect(a.reason).toBe('No warnings from npm, GitHub, OSV. Nobody has said if it works. Your policy asks for no people.')
  })
  it('people spoke: their own sentence stands in its place', async () => {
    expect((await ask(npm('@playwright/mcp'), { signal: 'trusted', summary: '1 person trusts it for AI / Coding.' })).reason)
      .toBe('No warnings from npm, GitHub, OSV. 1 person trusts it for AI / Coding. Your policy asks for no people.')
  })
  it('a placeholder, a deprecated package, an archived repository and an advisory are each a deny, in the registry\'s words', async () => {
    expect(await ask(npm('crossenv'))).toMatchObject({ decision: 'deny', reason: SECURITY_HOLD_REASON })
    const loadsh = await ask(npm('loadsh'))
    expect(loadsh.decision).toBe('deny')
    expect(loadsh.reason).toBe(`${loadsh.warnings[0]} Your policy (policy=warnings) denies a deprecated package.`)
    expect(loadsh.reason).toContain('npm says: "This is a typosquat on the popular Lodash package.')
    for (const name of ['@modelcontextprotocol/server-github', 'request']) expect((await ask(npm(name))).decision, name).toBe('deny')
  })
  it('a source that applies and did not answer: unknown, never an allow; npm down, OSV down', async () => {
    for (const down of [['registry.npmjs.org'], ['api.osv.dev']]) {
      const a = await ask(npm('@playwright/mcp'), {}, deps(network({ down })))
      expect(a.decision, down[0]).toBe('unknown')
      expect(a.reason).toMatch(/^Couldn’t read .* right now, and your policy \(policy=warnings\) is decided on what it says\. This is not a yes/)
    }
  })
  it('nothing stands behind a website, a server\'s URL or an agent: an allow that opens with "nothing was checked"', async () => {
    const a = await ask('mcp.example.com')
    expect(a.decision).toBe('allow')
    expect(a.reason).toMatch(/Nothing was checked\. Nobody has said if it works\. Your policy asks for no people\.$/)
    expect(a.reason).not.toMatch(/No warnings/)
  })
  it('people were not read, or they denied it: the registry changes neither', async () => {
    expect((await ask(npm('@playwright/mcp'), { peopleVouching: null as never })).decision).toBe('unknown')
    expect(await ask(npm('@playwright/mcp'), { decision: 'deny', reason: 'Disputed: …' })).toMatchObject({ decision: 'deny', reason: 'Disputed: …' })
  })
  it('the word "safe" is in none of its answers', async () => {
    for (const a of [npm('@playwright/mcp'), npm('loadsh'), npm('crossenv'), npm('request'), 'mcp.example.com']) expect((await ask(a)).reason, a).not.toMatch(/\bsafe/i)
  })
})

describe('the policy as a caller writes it', () => {
  it('one name; not beside a policy on people; maxPeopleAgainst may go with it; minPeople=0 is still refused', () => {
    expect(parseGatePolicy({ policy: 'warnings' })).toMatchObject({ ok: true, policy: { policy: 'warnings' } })
    expect(parseGatePolicy({ policy: 'warnings', maxPeopleAgainst: '0' })).toMatchObject({ ok: true, policy: { policy: 'warnings', maxPeopleAgainst: 0 } })
    for (const extra of [{ minTier: 'trusted' }, { minPeople: 1 }, { minPeopleITrust: 1, trustedWallets: ['0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41'] }]) {
      expect(parseGatePolicy({ policy: 'warnings', ...extra })).toMatchObject({ ok: false, error: expect.stringContaining('asks for no people') })
    }
    for (const extra of [{ area: 'AI / Coding' }, { minAgeDays: 0 }]) expect(parseGatePolicy({ policy: 'warnings', ...extra }).ok, JSON.stringify(extra)).toBe(false)
    expect(parseGatePolicy({ policy: 'Warnings' }).ok).toBe(false)
    expect(parseGatePolicy({ minPeople: 0 }).ok).toBe(false)
    expect(parseGatePolicy({})).toMatchObject({ ok: true, policy: { minTier: 'trusted' } })
  })
  it('the people\'s step alone can never be an allow under it', () => {
    // No facts are read in lib/trust-gate.ts: what it answers is `unknown` until they are beside it.
    expect(GATE_FACTS_NOT_READ).toMatch(/this is not a yes/)
    expect(decideTrustGate.toString()).not.toMatch(/factsOf|withGateFacts/)
  })
})
