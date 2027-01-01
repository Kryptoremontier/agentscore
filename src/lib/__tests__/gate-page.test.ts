/**
 * Etap 13, run B — the /gate page: the decision, live. The page shows what an agent hears: the
 * same function, the same endpoint, the same policy parameters. A read that fails is UNKNOWN with
 * the read's error, never the answer from before. The policy is always on the page, in plain
 * words, its age rule included.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  GATE_PAGE_FETCH_TIMEOUT_MS, GATE_PAGE_POLL_SECONDS, GATE_POLICY_PARAMS, GATE_Q_MAX,
  gateApiPath, gateImagePath, gatePagePath, gatePageQuery, gateViewDecision, gateViewOf, gateViewOfError, type GateView,
} from '../gate-page'
import { INTERNAL_HEADER } from '../gate-calls'
import { INTERNAL_HEADER_NAME } from '../gate-internal'
import * as copy from '../people-copy'
import { parseGatePolicy, statedPolicy, type GateAnswer } from '../trust-gate'

const SRC = path.join(__dirname, '..', '..')
const read = (f: string) => readFileSync(path.join(SRC, f), 'utf8')

// The page's read is the one function REST and MCP answer with (lib/gate-answer.ts, Etap 17 run B):
// the gate's decision, then its labels and what its registry says.
const trustGateFor = vi.fn()
vi.mock('../gate-answer', () => ({ gateAnswerFor: (...a: unknown[]) => trustGateFor(...a) }))

const answerOf = (decision: GateAnswer['decision']): GateAnswer => ({
  decision,
  reason: `the gate's own reason for ${decision}`,
  policy: { minPeople: 1, minAgeDays: 7 },
  meta: { dataAgeSeconds: 4, dataReadAt: '2026-12-09T08:00:00.000Z' },
  summary: 'the summary',
  signal: decision === 'unknown' ? 'unknown' : 'trusted',
  people: [],
  peopleMore: 0,
  sayUrl: 'https://example.test/check/x',
  peopleYouTrust: null,
  subject: null,
  agentId: null,
  usage: null,
} as unknown as GateAnswer)

beforeEach(() => { trustGateFor.mockReset() })

describe('what the page was asked', () => {
  it('the policy parameters are exactly the endpoint\'s', () => {
    expect([...GATE_POLICY_PARAMS]).toEqual(['minTier', 'minPeople', 'area', 'minPeopleITrust', 'trustedWallets', 'minAgeDays', 'maxPeopleAgainst', 'denyOn', 'policy'])
    const route = read('lib/gate-route.ts')
    for (const name of GATE_POLICY_PARAMS) expect(route, name).toContain(`'${name}'`)
    expect(GATE_Q_MAX).toBe(2048)
  })

  it('keeps q and the policy as given, and nothing else from the address', () => {
    const asked = gatePageQuery({ q: '  github.com/owner/repo ', minPeople: '2', area: 'AI / Coding', minAgeDays: '0', utm_source: 'x', ref: 'y' })
    expect(asked.q).toBe('github.com/owner/repo')
    expect(asked.policyQuery).toBe('minPeople=2&area=AI+%2F+Coding&minAgeDays=0')
    expect(asked.input).toEqual({ minTier: null, minPeople: '2', area: 'AI / Coding', minPeopleITrust: null, trustedWallets: [], minAgeDays: '0', maxPeopleAgainst: null, denyOn: null, policy: null })
  })

  it('every trustedWallets value is kept, repeated or not', () => {
    const asked = gatePageQuery({ q: 'Luda', minPeopleITrust: '1', trustedWallets: ['0xA', '0xB,0xC'] })
    expect(asked.input.trustedWallets).toEqual(['0xA', '0xB,0xC'])
    expect(asked.policyQuery).toBe('minPeopleITrust=1&trustedWallets=0xA&trustedWallets=0xB%2C0xC')
  })

  it('no q: nothing', () => {
    expect(gatePageQuery({}).q).toBe('')
    expect(gatePageQuery({ q: ['', 'x'] }).q).toBe('')
  })

  it('the page, its JSON twin and its link preview carry the same question', () => {
    const q = 'github.com/intuition-box/ARP?skill=arp'
    expect(gatePagePath(q, 'minPeople=1')).toBe('/gate?q=github.com/intuition-box/ARP%3Fskill%3Darp&minPeople=1')
    expect(gateApiPath(q, 'minPeople=1')).toBe('/api/v1/gate?q=github.com/intuition-box/ARP%3Fskill%3Darp&minPeople=1')
    expect(gateImagePath(q, 'minPeople=1')).toBe('/gate/og?q=github.com/intuition-box/ARP%3Fskill%3Darp&minPeople=1')
    expect(gatePagePath('Luda')).toBe('/gate?q=Luda')
    // What the address says is what the endpoint reads back.
    const back = new URL(`https://x.test${gateApiPath(q, 'minPeople=1')}`).searchParams
    expect(back.get('q')).toBe(q)
    expect(back.get('minPeople')).toBe('1')
  })
})

describe('one read of the gate', () => {
  it('a whole answer is the answer', () => {
    for (const decision of ['allow', 'deny', 'unknown'] as const) {
      const view = gateViewOf(200, { success: true, data: answerOf(decision) })
      expect(view.status).toBe('answer')
      expect(gateViewDecision(view)).toBe(decision)
    }
  })

  it('anything else is a failed read with its error, and the page prints UNKNOWN', () => {
    const now = Date.parse('2026-12-09T08:41:44.000Z')
    const failed: Array<[number, unknown, string]> = [
      [503, { success: false, error: 'The indexer could not be read.' }, 'The indexer could not be read.'],
      [500, null, 'the gate answered HTTP 500'],
      [200, null, 'the gate answered HTTP 200'],
      [200, { success: true, data: null }, 'the gate answered HTTP 200'],
      [200, { success: true, data: { decision: 'allow' } }, 'the gate answered HTTP 200'], // half an answer is no answer
      [200, { success: true, data: { ...answerOf('allow'), decision: 'yes' } }, 'the gate answered HTTP 200'],
      [200, { success: false, data: answerOf('allow') }, 'the gate answered HTTP 200'],
      [429, { success: false, error: 'Too many requests.' }, 'Too many requests.'],
    ]
    for (const [status, body, error] of failed) {
      const view = gateViewOf(status, body, now)
      expect(view, JSON.stringify(body)).toEqual({ status: 'failed', error, at: '2026-12-09T08:41:44.000Z' })
      expect(gateViewDecision(view)).toBe('unknown')
    }
  })

  it('a read that threw or ran out of time is a failed read too', () => {
    const timeout = Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })
    expect(gateViewOfError(timeout, 0)).toEqual({ status: 'failed', error: `no answer within ${GATE_PAGE_FETCH_TIMEOUT_MS / 1000} s`, at: '1970-01-01T00:00:00.000Z' })
    expect(gateViewOfError(new TypeError('Failed to fetch'), 0)).toMatchObject({ status: 'failed', error: 'Failed to fetch' })
    expect(gateViewOfError('nope', 0)).toMatchObject({ status: 'failed', error: 'the request failed' })
    expect(gateViewDecision(gateViewOfError(timeout))).toBe('unknown')
  })

  it('a failed read after an allow is UNKNOWN: the view holds one read and nothing of the one before', () => {
    let view: GateView = gateViewOf(200, { success: true, data: answerOf('allow') })
    expect(gateViewDecision(view)).toBe('allow')
    view = gateViewOf(503, { success: false, error: 'down' })
    expect(gateViewDecision(view)).toBe('unknown')
    expect(view).not.toHaveProperty('answer')
  })

  it('the page asks every 10 to 15 seconds and gives a read 10 s', () => {
    expect(GATE_PAGE_POLL_SECONDS).toBeGreaterThanOrEqual(10)
    expect(GATE_PAGE_POLL_SECONDS).toBeLessThanOrEqual(15)
    expect(GATE_PAGE_FETCH_TIMEOUT_MS).toBeLessThan(GATE_PAGE_POLL_SECONDS * 1000)
  })
})

describe('the page\'s first read, on the server', () => {
  const readGateForPage = async (...a: Parameters<typeof import('../gate-page-data').readGateForPage>) =>
    (await import('../gate-page-data')).readGateForPage(...a)

  it('no q: nothing is asked', async () => {
    expect(await readGateForPage({})).toEqual({ status: 'empty' })
    expect(trustGateFor).not.toHaveBeenCalled()
  })

  it('a policy the endpoint refuses is refused here with the same sentence, and nothing is asked', async () => {
    const both = { q: 'Luda', minTier: 'trusted', minPeople: '1' }
    const parsed = parseGatePolicy({ minTier: 'trusted', minPeople: '1' })
    expect(parsed.ok).toBe(false)
    expect(await readGateForPage(both)).toEqual({ status: 'refused', q: 'Luda', error: (parsed as { error: string }).error })
    const bad = await readGateForPage({ q: 'Luda', minPeopleITrust: '1', trustedWallets: 'not-a-wallet' })
    expect(bad.status).toBe('refused')
    const long = await readGateForPage({ q: 'x'.repeat(GATE_Q_MAX + 1) })
    expect(long).toMatchObject({ status: 'refused', error: 'q is too long (2048 characters at most)' })
    expect(trustGateFor).not.toHaveBeenCalled()
  })

  it('an answer: the gate\'s own function, under the policy of the address, stated as the gate states it', async () => {
    trustGateFor.mockResolvedValue(answerOf('allow'))
    const wallet = '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41'
    const got = await readGateForPage({ q: 'github.com/owner/repo', minPeopleITrust: '1', trustedWallets: wallet, minAgeDays: '0' })
    const parsed = parseGatePolicy({ minPeopleITrust: '1', trustedWallets: [wallet], minAgeDays: '0' })
    if (!parsed.ok) throw new Error('the policy parses')
    expect(trustGateFor).toHaveBeenCalledWith('github.com/owner/repo', parsed.policy, { trustedWallets: parsed.trustedWallets, denyOn: null })
    expect(got).toEqual({
      status: 'asked', q: 'github.com/owner/repo', policyQuery: `minPeopleITrust=1&trustedWallets=${wallet}&minAgeDays=0`,
      policy: statedPolicy(parsed.policy, parsed.trustedWallets), view: { status: 'answer', answer: answerOf('allow') },
    })
    if (got.status === 'asked') expect(got.policy).toMatchObject({ minPeopleITrust: 1, minAgeDays: 0, trustedWallets: 1 })
  })

  it('denyOn (Etap 17, run B): the caller\'s own rule, handed to the gate and stated back; a bad value is refused', async () => {
    trustGateFor.mockResolvedValue(answerOf('deny'))
    const got = await readGateForPage({ q: 'npmjs.com/package/request', minPeople: '1', denyOn: 'deprecated,archived' })
    expect(trustGateFor.mock.calls[0][2]).toMatchObject({ denyOn: ['deprecated', 'archived'] })
    expect(got).toMatchObject({ status: 'asked', policyQuery: 'minPeople=1&denyOn=deprecated%2Carchived', policy: { minPeople: 1, denyOn: ['deprecated', 'archived'] } })
    trustGateFor.mockClear()
    const bad = await readGateForPage({ q: 'npmjs.com/package/request', denyOn: 'unloved' })
    expect(bad.status).toBe('refused')
    expect(trustGateFor).not.toHaveBeenCalled()
    expect(copy.gatePolicyWords({ minPeople: 1, minAgeDays: 7, denyOn: ['deprecated', 'archived'] })).toMatch(/Denied when its registry says it is deprecated or archived\.$/)
  })

  it('no policy in the address: the default one, stated', async () => {
    trustGateFor.mockResolvedValue(answerOf('deny'))
    const got = await readGateForPage({ q: 'Luda' })
    expect(got).toMatchObject({ status: 'asked', policyQuery: '', policy: { minTier: 'trusted', minAgeDays: 7 } })
  })

  it('a read that throws is a failed read with its error: never an answer', async () => {
    trustGateFor.mockRejectedValue(new Error('indexer: HTTP 502'))
    const got = await readGateForPage({ q: 'Luda', minPeople: '1' }, () => Date.parse('2026-12-09T09:00:00.000Z'))
    expect(got).toMatchObject({ status: 'asked', view: { status: 'failed', error: 'indexer: HTTP 502', at: '2026-12-09T09:00:00.000Z' } })
    if (got.status === 'asked') expect(gateViewDecision(got.view)).toBe('unknown')
  })

  it('our own page is not an outside call: the server read counts nothing', () => {
    expect(read('lib/gate-page-data.ts')).not.toMatch(/gate-calls|recordGateCall/)
  })
})

describe('the policy in plain words', () => {
  const words = copy.gatePolicyWords
  it('the tier policies', () => {
    // Etap 11: a Disputed one is never Established or Verified, and the policy's words say so.
    expect(words({ minTier: 'trusted', minAgeDays: 7 })).toBe('Established or above. Never Disputed.')
    expect(words({ minTier: 'verified', minAgeDays: 7 })).toBe('Verified. Never Disputed.')
    // The other side under a people policy: the caller's limit when set; otherwise never Disputed (Etap 12).
    expect(words({ minPeople: 1, minAgeDays: 7 })).not.toMatch(/against/)
    expect(words({ minPeople: 1, minAgeDays: 7 })).toMatch(/Never Disputed\.$/)
    expect(words({ minPeople: 1, minAgeDays: 7, maxPeopleAgainst: 0 })).not.toMatch(/Disputed/)
    expect(words({ minPeople: 1, minAgeDays: 7, maxPeopleAgainst: 0 })).toMatch(/Nobody who counts is against it\.$/)
    expect(words({ minPeople: 2, minAgeDays: 7, maxPeopleAgainst: 1 })).toMatch(/No more than 1 person against it\.$/)
  })
  it('people, with the age rule every time', () => {
    expect(words({ minPeople: 1, minAgeDays: 7 })).toBe('At least 1 person trusts it, each for 7 days or more. Never Disputed.')
    expect(words({ minPeople: 3, area: 'AI / Coding', minAgeDays: 7 })).toBe('At least 3 people trust it for AI / Coding, each for 7 days or more. Never Disputed.')
    expect(words({ minPeople: 2, minAgeDays: 1 })).toBe('At least 2 people trust it, each for 1 day or more. Never Disputed.')
    expect(words({ minPeople: 2, minAgeDays: 30 })).toBe('At least 2 people trust it, each for 30 days or more. Never Disputed.')
    expect(words({ minPeople: 1, minAgeDays: 0 })).toBe('At least 1 person trusts it, counted from their first minute. Never Disputed.')
  })
  it('the people this caller trusts', () => {
    expect(words({ minPeopleITrust: 1, trustedWallets: 1, minAgeDays: 0 }))
      .toBe('At least 1 of the people this caller trusts (1 wallet) trusts it, counted from their first minute. Never Disputed.')
    expect(words({ minPeopleITrust: 2, trustedWallets: 12, area: 'DeFi', minAgeDays: 7 }))
      .toBe('At least 2 of the people this caller trusts (12 wallets) trust it for DeFi, each for 7 days or more. Never Disputed.')
  })
  it('every policy the gate can state has its words', () => {
    for (const input of [{}, { minTier: 'verified' }, { minPeople: '2' }, { minPeople: '2', minAgeDays: '0' }, { minPeopleITrust: '1', trustedWallets: ['0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41'] }]) {
      const parsed = parseGatePolicy(input)
      if (!parsed.ok) throw new Error(parsed.error)
      const stated = statedPolicy(parsed.policy, parsed.trustedWallets)
      const said = words(stated)
      expect(said).toMatch(/\.$/)
      // The age rule is in the words whenever the policy is about people.
      if (!('minTier' in stated)) expect(said).toMatch(stated.minAgeDays === 0 ? /first minute/ : new RegExp(`${stated.minAgeDays} days? or more`))
    }
  })
  it('the decision words, the age and the failure', () => {
    expect(copy.GATE_PAGE_DECISION).toEqual({ allow: 'ALLOW', deny: 'DENY', unknown: 'UNKNOWN' })
    expect(copy.gatePageAge(8)).toBe('Data read 8 s ago')
    expect(copy.gatePageAge(75)).toBe('Data read 1 min ago')
    expect(copy.gatePageAge(7300)).toBe('Data read 2 h ago')
    expect(copy.GATE_PAGE_FAILED).toMatch(/no answer/)
    expect(copy.GATE_PAGE_FAILED).toMatch(/not the last answer/)
    expect(copy.gateImageAge('2026-12-09T08:36:12.000Z', 'Updated 5 min ago')).toBe('Updated 5 min ago · 2026-12-09 08:36 UTC')
  })
})

describe('the page itself', () => {
  const live = read('components/gate/GateLive.tsx')
  // Etap 19 A: one read of the endpoint is a hook, used once per policy.
  const reader = read('components/gate/use-gate-view.ts')
  const page = read('app/gate/page.tsx')
  const og = read('app/gate/og/route.tsx')

  it('reads the endpoint an agent asks, marked as our own page, with a cap on the wait', () => {
    expect(INTERNAL_HEADER).toBe(INTERNAL_HEADER_NAME)
    expect(live).toMatch(/gateApiPath\(q, policyQuery\)/)
    expect(reader).toMatch(/headers: \{ \[INTERNAL_HEADER_NAME\]: '1' \}/)
    expect(reader).toMatch(/AbortSignal\.timeout\(GATE_PAGE_FETCH_TIMEOUT_MS\)/)
    expect(reader).toMatch(/setInterval\(tick, GATE_PAGE_POLL_SECONDS \* 1000\)/)
  })

  it('whatever a read comes to replaces the view: there is no branch that keeps the answer from before', () => {
    expect(reader).toMatch(/next = gateViewOf\(res\.status,/)
    expect(reader).toMatch(/next = gateViewOfError\(err\)/)
    expect(reader.match(/setView\(/g)).toHaveLength(1)
    expect(live).not.toMatch(/setView\(/)
    expect(reader).toMatch(/if \(alive\.current\) setView\(next\)/)
    // People, the ARP line and the Trust button are drawn from the answer on the page, never from an older one.
    expect(live + reader).not.toMatch(/useRef<Gate(View|Answer)/)
    expect(live + reader).not.toMatch(/last(Answer|View|Good)/i)
  })

  it('a failed read prints the failure and its error; the decision word is the view\'s', () => {
    expect(live).toMatch(/const decision = gateViewDecision\(view\)/)
    expect(live).toMatch(/GATE_PAGE_DECISION\[decision\]/)
    expect(live).toMatch(/data-testid="gate-error"/)
    expect(live).toMatch(/GATE_PAGE_FAILED/)
    expect(live).toMatch(/gatePageFailedAt\(/)
  })

  it('the reason and the summary are the gate\'s own; the page writes no decision of its own', () => {
    expect(live).toMatch(/\{answer\.reason\}/)
    expect(live).toMatch(/\{answer\.summary\}/)
    expect(live).not.toMatch(/decision === 'allow' \?/)
  })

  it('the policy is on the page in every state, its age rule with it', () => {
    const policyAt = live.indexOf('data-testid="gate-policy-words"')
    expect(policyAt).toBeGreaterThan(0)
    // Outside every `answer &&` block: drawn for a failed read too.
    expect(live.slice(0, policyAt)).not.toMatch(/\{answer && \(/)
    expect(live).toMatch(/data-min-age-days=\{policy\.minAgeDays\}/)
    expect(live).toMatch(/\{gatePolicyWords\(policy\)\}/)
  })

  it('a tab in the background asks nothing, and asks at once when it is looked at again', () => {
    expect(reader).toMatch(/if \(document\.hidden\) \{ setPaused\(true\); return \}/)
    expect(reader).toMatch(/addEventListener\('visibilitychange'/)
    expect(live).toMatch(/let cancelled = false/)
  })

  it('"Trust" opens the existing dialog; an item is trusted by its address and says it is not affiliated', () => {
    expect(live).toMatch(/import \{ AttestButton \} from '@\/components\/attest\/AttestButton'/)
    expect(live).toMatch(/itemOfAddress\(subject\.address\)/)
    expect(live).toMatch(/item=\{\{ address: item\.address, atomUri: item\.atomUri \}\}/)
    expect(live).toMatch(/\{ITEM_NOT_AFFILIATED\}/)
    expect(live).not.toMatch(/writeContract|useWriteContract|sendTransaction/)
  })

  it('what agents report is its own line with ARP\'s link, outside the decision', () => {
    expect(live).toMatch(/data-testid="gate-usage"/)
    expect(live).toMatch(/href=\{ARP_URL\}/)
    expect(live).toMatch(/\{arpReportSentence\(answer\.usage\)\}/)
  })

  it('no money on the page: no price, no value, no amount', () => {
    for (const text of [live, page, og]) expect(text).not.toMatch(/tTRUST|price|\bvalue(Wei|Usd)\b|putIn|weiToFloat|previewRedeem/)
  })

  it('a new question keeps the caller\'s policy; the page is read per request', () => {
    expect(page).toMatch(/export const dynamic = 'force-dynamic'/)
    expect(page).toMatch(/<form action="\/gate" method="get"/)
    expect(page).toMatch(/type="hidden" name=\{name\} value=\{value\}/)
    expect(page).toMatch(/images = \[\{ url: gateImagePath\(q, policyQuery\)/)
  })

  it('the link preview is drawn per request from the same read, with the decision and the data\'s age', () => {
    expect(og).toMatch(/export const dynamic = 'force-dynamic'/)
    expect(og).toMatch(/'cache-control': 'no-store'/)
    expect(og).toMatch(/readGateForPage\(sp\)/)
    expect(og).toMatch(/GATE_PAGE_DECISION\[decision\]/)
    expect(og).toMatch(/gateImageAge\(answer\.meta\.dataReadAt, updatedAgoLabel\(answer\.meta\.dataAgeSeconds\)\)/)
    expect(og).toMatch(/answer \? answer\.summary : GATE_PAGE_FAILED/)
  })

  it('the words are in the copy; none of the words kept off agent screens is on this page', () => {
    const banned = new RegExp(copy.WORDS_NOT_ON_AGENT_SCREENS.map((w) => {
      const stem = w.replace(' ', '\\s+')
      return /e$/.test(w) ? `\\b${stem.slice(0, -1)}(e|es|ed|ing)\\b` : `\\b${stem}(s|ed|ing)?\\b`
    }).join('|'), 'i')
    const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/import[\s\S]*?from '[^']+'/g, '')
    for (const text of [live, page, og]) {
      const strings = strip(text).match(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|>[^<>{}\n]+</g) ?? []
      expect(strings.filter((s) => banned.test(s))).toEqual([])
    }
  })

  it('the gate\'s own modules still have their own words; the page\'s plumbing has none', () => {
    for (const f of ['lib/trust-gate.ts', 'lib/gate-any-id.ts', 'lib/gate-route.ts', 'lib/gate-docs.ts', 'lib/gate-page.ts', 'lib/gate-page-data.ts', 'lib/gate-internal.ts']) {
      expect(read(f), f).not.toMatch(/people-copy/)
    }
  })
})
