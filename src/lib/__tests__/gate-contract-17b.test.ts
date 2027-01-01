/**
 * Etap 17, run B — additions only. The gate's answers from before this run, replayed.
 *
 * `fixtures/gate-before-etap17b.json` was written by THIS test on the code before the run
 * (`WRITE_17B_GOLDEN=1`, on merge commit 898a80d, where no registry was read): the gate's own
 * decision for the same addresses, the same people, the same policies and the same clock. Nothing
 * in it is typed by hand. Today the same decisions go through the one step this run added
 * (lib/gate-facts.ts withGateFacts), with the registries' recorded answers as the network, and the
 * test walks every leaf of the file and compares today's value at the same path.
 *
 * One thing was meant to change, and it is listed by name: for a name npm keeps with a security
 * placeholder (crossenv), `decision` is "deny" and `reason` is the registry's words, under every
 * policy. Every other field of that answer, and every field of every other answer, keeps its value.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { decideTrustGate, nothingGateAnswer, unknownGateAnswer, parseGatePolicy, GATE_NOBODY, type GatePolicy, type GateDecision } from '../trust-gate'
import { aggregateAttestations, type RawAttestation } from '../attestation-reader'
import { contextByName } from '../trust-contexts'

const GOLDEN = join(__dirname, 'fixtures', 'gate-before-etap17b.json')
const NOW = Date.UTC(2026, 11, 29, 8, 0)
const DAY = 24 * 60 * 60 * 1000
const META = { dataAgeSeconds: 7, dataReadAt: new Date(NOW - 7000).toISOString() }
const E16 = 10n ** 16n
const W = (i: number) => `0x${i.toString(16).padStart(40, '0')}`
const ID = `0x${'ab'.repeat(32)}`

/** The placeholder: the one address whose decision this run changes. */
const HOLD = 'npmjs.com/package/crossenv'
/** The owner's five packages, a server with no registry behind it, and a registry agent. */
const SUBJECTS: Record<string, { kind: 'item' | 'agent'; address: string | null }> = {
  [HOLD]: { kind: 'item', address: HOLD },
  'npmjs.com/package/loadsh': { kind: 'item', address: 'npmjs.com/package/loadsh' },
  'npmjs.com/package/@modelcontextprotocol/server-github': { kind: 'item', address: 'npmjs.com/package/@modelcontextprotocol/server-github' },
  'npmjs.com/package/request': { kind: 'item', address: 'npmjs.com/package/request' },
  'npmjs.com/package/@playwright/mcp': { kind: 'item', address: 'npmjs.com/package/@playwright/mcp' },
  'mcp.linear.app': { kind: 'item', address: 'mcp.linear.app' },
  'a registry agent': { kind: 'agent', address: null },
}

type Pos = [wallet: string, daysAgo: number, wei?: bigint]
const positions = (list: Pos[]) => list.map(([wallet, daysAgo, wei = 4n * E16]) => ({ wallet, shares: wei, putInWei: wei, since: NOW - daysAgo * DAY }))
const raw = (context: string, trust: Pos[], against: Pos[] = []): RawAttestation => ({
  tripleId: `t-${context}`, agentId: ID, agentName: 'x', domainTermId: contextByName(context)!.termId,
  supportPositions: positions(trust), opposePositions: positions(against),
})

/** Who has spoken: nobody (no atom), nobody (an atom), people who count, people who do not yet, both sides, Disputed, and a failed read. */
const PEOPLE: Record<string, RawAttestation[] | 'no-atom' | 'unread'> = {
  noAtom: 'no-atom',
  unread: 'unread',
  nobody: [],
  verified: [raw('AI / Coding', [[W(1), 30], [W(2), 30], [W(3), 12]])],
  established: [raw('AI / Coding', [[W(4), 30]]), raw('Safety / Identity', [[W(5), 9]])],
  pending: [raw('AI / Coding', [[W(6), 2]])],
  mixed: [raw('AI / Coding', [[W(7), 30], [W(8), 30], [W(9), 30]], [[W(10), 30]])],
  disputed: [raw('AI / Coding', [[W(11), 30]], [[W(12), 30], [W(13), 30]])],
}

const POLICIES: Record<string, Record<string, unknown>> = {
  default: {},
  onePerson: { minPeople: 1 },
  firstMinute: { minPeople: 1, minAgeDays: 0 },
  twoInContext: { minPeople: 2, area: 'AI / Coding' },
  nobodyAgainst: { minPeople: 1, maxPeopleAgainst: 0 },
  circle: { minPeopleITrust: 1, trustedWallets: [W(1), W(4), W(12)] },
}

const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? `${x}n` : x)))

/** The gate's own decision, as the code before this run made it: people, a policy, a clock. */
function decisions(): Record<string, Record<string, Record<string, GateDecision>>> {
  const out: Record<string, Record<string, Record<string, GateDecision>>> = {}
  for (const [name, subject] of Object.entries(SUBJECTS)) {
    out[name] = {}
    for (const [who, people] of Object.entries(PEOPLE)) {
      // An agent always has its atom: "no atom" is an item's answer.
      if (people === 'no-atom' && subject.kind === 'agent') continue
      out[name][who] = {}
      for (const [p, input] of Object.entries(POLICIES)) {
        const parsed = parseGatePolicy(input)
        if (!parsed.ok) throw new Error(parsed.error)
        const policy = parsed.policy as GatePolicy
        const ctx = { about: { kind: subject.kind, name, address: subject.address, atom: people !== 'no-atom' }, id: people === 'no-atom' ? null : ID, trustedWallets: parsed.trustedWallets }
        out[name][who][p] = people === 'no-atom' ? nothingGateAnswer(GATE_NOBODY, policy, META, ctx as never)
          : people === 'unread' ? unknownGateAnswer('The indexer did not answer.', policy, META, ctx as never)
            : decideTrustGate({ status: 'found', attested: aggregateAttestations(people) }, policy, META, NOW, ctx as never)
      }
    }
  }
  return out
}

function changedLeaves(before: unknown, now: unknown, path = '$'): string[] {
  if (before === null || typeof before !== 'object') return Object.is(before, now) ? [] : [path]
  if (Array.isArray(before)) {
    if (!Array.isArray(now) || now.length !== before.length) return [path]
    return before.flatMap((v, i) => changedLeaves(v, now[i], `${path}[${i}]`))
  }
  if (now === null || typeof now !== 'object') return [path]
  return Object.entries(before as Record<string, unknown>).flatMap(([k, v]) => changedLeaves(v, (now as Record<string, unknown>)[k], `${path}|${k}`))
}

const WRITING = process.env.WRITE_17B_GOLDEN === '1'

describe('Etap 17, run B: every older field keeps its value', () => {
  it.runIf(WRITING)('writes the golden file (only on the code before the run)', () => {
    // One line per subject and people: every answer whole, the file a third of its indented size.
    const all = plain(decisions()) as Record<string, Record<string, unknown>>
    const lines = Object.entries(all).map(([name, byPeople]) => ` ${JSON.stringify(name)}: {\n${Object.entries(byPeople).map(([who, a]) => `  ${JSON.stringify(who)}: ${JSON.stringify(a)}`).join(',\n')}\n }`)
    writeFileSync(GOLDEN, `{\n${lines.join(',\n')}\n}\n`)
  })

  it('the golden file holds every decision, every signal and all seven subjects', () => {
    const before = JSON.parse(readFileSync(GOLDEN, 'utf8')) as ReturnType<typeof decisions>
    expect(Object.keys(before)).toEqual(Object.keys(SUBJECTS))
    const all = Object.values(before).flatMap((s) => Object.values(s).flatMap((p) => Object.values(p)))
    expect(all).toHaveLength((Object.keys(SUBJECTS).length * Object.keys(PEOPLE).length - 1) * Object.keys(POLICIES).length)
    expect([...new Set(all.map((a) => a.decision))].sort()).toEqual(['allow', 'deny', 'unknown'])
    expect([...new Set(all.map((a) => a.signal))].sort()).toEqual(['disputed', 'mixed', 'none', 'pending', 'trusted', 'unknown'])
    // The placeholder had answers of every kind before: people could make it an allow.
    expect([...new Set(Object.values(before[HOLD]).flatMap((p) => Object.values(p)).map((a) => a.decision))].sort()).toEqual(['allow', 'deny', 'unknown'])
  })

  it('the code that decides still decides the same: the golden file is what it emits today', () => {
    const before = JSON.parse(readFileSync(GOLDEN, 'utf8'))
    expect(changedLeaves(before, plain(decisions()))).toEqual([])
  })

  describe.skipIf(WRITING)('with what its registry says added', () => {
    type Today = Record<string, Record<string, Record<string, Record<string, unknown>>>>
    let today: Today
    beforeEach(async () => {
      const { withGateFacts } = await import('../gate-facts')
      const { recordedDeps, calls } = await import('./registry-recorded')
      const { resetGithubPauseForTests } = await import('../registry-docs')
      resetGithubPauseForTests()
      calls.length = 0
      const deps = recordedDeps()
      const now: Today = {}
      for (const [name, byPeople] of Object.entries(decisions())) {
        now[name] = {}
        for (const [who, byPolicy] of Object.entries(byPeople)) {
          now[name][who] = {}
          for (const [p, decision] of Object.entries(byPolicy)) now[name][who][p] = plain(await withGateFacts(decision, null, deps)) as Record<string, unknown>
        }
      }
      today = now
    })

    it('every leaf recorded before the run has the same value today, except the two named for the placeholder and the named warning', () => {
      const before = JSON.parse(readFileSync(GOLDEN, 'utf8'))
      const changed = changedLeaves(before, today)
      // The exception, by name: `decision` and `reason` of the security placeholder. Nothing else, anywhere.
      // Etap 19 A, the owner's ask: where its registry warns, `reason` names the first warning. It keeps every word it had and adds one sentence.
      const at = (root: unknown, path: string) => path.split('|').slice(1).reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], root)
      const named = (path: string) => {
        if (!path.endsWith('|reason')) return false
        const answer = at(today, path.slice(0, -'|reason'.length)) as { warnings: string[] }
        return answer.warnings.length > 0 && at(today, path) === `${at(before, path)} Warning: ${answer.warnings[0]}`
      }
      const allowed = (path: string) => (path.startsWith(`$|${HOLD}|`) && /\|(decision|reason)$/.test(path)) || named(path)
      expect(changed.filter(named).length).toBeGreaterThan(0)
      expect(changed.filter((path) => !allowed(path))).toEqual([])
      // Every `reason` of the placeholder changed; its `decision` changed wherever it was not already a deny.
      const answers = Object.entries(before[HOLD] as Record<string, Record<string, { decision: string }>>).flatMap(([who, byPolicy]) => Object.entries(byPolicy).map(([p, a]) => ({ path: `$|${HOLD}|${who}|${p}`, was: a.decision })))
      expect(changed.filter((c) => c.startsWith(`$|${HOLD}|`) && c.endsWith('|reason')).sort()).toEqual(answers.map((a) => `${a.path}|reason`).sort())
      expect(changed.filter((c) => c.endsWith('|decision')).sort()).toEqual(answers.filter((a) => a.was !== 'deny').map((a) => `${a.path}|decision`).sort())
    })

    it('the placeholder is a deny under every policy, whatever people said, and its other fields are the people\'s', async () => {
      const { SECURITY_HOLD_REASON } = await import('../gate-facts')
      const before = JSON.parse(readFileSync(GOLDEN, 'utf8'))
      for (const [who, byPolicy] of Object.entries(today[HOLD])) {
        for (const [p, answer] of Object.entries(byPolicy)) {
          expect(answer, `${who}/${p}`).toMatchObject({ decision: 'deny', reason: SECURITY_HOLD_REASON, facts: { securityHold: true } })
          for (const key of ['tier', 'peopleVouching', 'peoplePending', 'signal', 'summary', 'people', 'peopleAgainst', 'disputed', 'policy']) {
            expect(answer[key], `${who}/${p}/${key}`).toEqual(before[HOLD][who][p][key])
          }
        }
      }
    })

    it('the additions stand after every key an answer had, on every answer', () => {
      const before = JSON.parse(readFileSync(GOLDEN, 'utf8'))
      for (const [name, byPeople] of Object.entries(today)) {
        for (const [who, byPolicy] of Object.entries(byPeople)) {
          for (const [p, answer] of Object.entries(byPolicy)) {
            expect(Object.keys(answer), `${name}/${who}/${p}`).toEqual([...Object.keys(before[name][who][p]), 'facts', 'warnings', 'related'])
          }
        }
      }
    })

    it('a registry\'s facts are the address\'s own: the same for every policy and whoever has spoken', () => {
      for (const [name, byPeople] of Object.entries(today)) {
        const blocks = new Set(Object.values(byPeople).flatMap((byPolicy) => Object.values(byPolicy).map((a) => JSON.stringify([a.facts, a.warnings, a.related]))))
        expect(blocks.size, name).toBe(1)
      }
      expect(today['a registry agent'].verified.default).toMatchObject({ facts: { status: 'none' }, warnings: [], related: null })
      expect(today['mcp.linear.app'].verified.default).toMatchObject({ facts: { status: 'none' }, warnings: [], related: null })
      expect((today['npmjs.com/package/request'].nobody.default.warnings as string[]).length).toBeGreaterThan(0)
    })
  })
})
