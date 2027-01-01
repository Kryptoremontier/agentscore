/**
 * Etap 7 — the trust gate's example answer on /llms.txt, SKILL.md and /docs is a real response
 * (captured by scripts/capture-gate-example.ts into lib/gate-example.ts), never hand-typed, and
 * the code still emits it: the same decision for the same live-shaped attestations.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { EXAMPLE_GATE, GATE_ADDRESS_EXAMPLES, GATE_ID_EXAMPLES, GATE_SNIPPET } from '../gate-example'
import { TRUST_GATE_EXAMPLE_URL } from '../site'
import { decideTrustGate, parseGatePolicy, gateAreaLabels, GATE_NOBODY } from '../trust-gate'
import { aggregateAttestations } from '../attestation-reader'

const DACKIE = '0x45078ae569def2264355f77e592028dd6f1f5d6373c204fe82bf3141ab1861fb'
const CRYPTO = '0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42'

describe('the captured example', () => {
  it('is Captain Dackie under minPeople 1 in Crypto / Onchain, a real REST answer with its data age', () => {
    expect(EXAMPLE_GATE.request).toBe(`/api/v1/agents/${DACKIE}/gate?minPeople=1&area=Crypto%20%2F%20Onchain`)
    expect(EXAMPLE_GATE.answer.success).toBe(true)
    expect(EXAMPLE_GATE.answer.data.meta).toEqual({ dataAgeSeconds: EXAMPLE_GATE.answer.meta.dataAgeSeconds, dataReadAt: EXAMPLE_GATE.answer.meta.dataReadAt })
  })

  it('is what the gate emits for the attestations behind it (one person, 0.0099 tTRUST in Crypto / Onchain, since September)', () => {
    const q = new URLSearchParams(EXAMPLE_GATE.request.split('?')[1])
    const parsed = parseGatePolicy({ minPeople: q.get('minPeople'), area: q.get('area') })
    if (!parsed.ok) throw new Error(parsed.error)
    const [person] = EXAMPLE_GATE.answer.data.people
    const attested = aggregateAttestations([{
      tripleId: '0xe8565630aee28d221ca6e33461ca76faaa2e20e8865b0e9be2fbd8875186f906', agentId: DACKIE, agentName: 'Captain Dackie', domainTermId: CRYPTO,
      supportPositions: [{ wallet: person.wallet, shares: 9_900_000_000_000_000n, putInWei: 9_900_000_000_000_000n, since: Date.parse(person.since) }], opposePositions: [],
    }])
    // Etap 9: the answer also says which agent it is about (agentId). Etap 13: the people are named by the
    // resolver after the decision (ENS, lib/gate-any-id.ts), so the pure answer is compared with the name set.
    // Run B: what agents report (ARP) is the resolver's own block beside the decision, never part of it.
    // Etap 14c and 14e: the labels (what it is, what it says it does, the atoms of the contexts named) are read
    // after the decision and stand after every older key; they are no part of the decision either.
    // Etap 17, run B: what its registry says (facts, warnings, related) is read after the decision too, and stands
    // after every older key. An agent of the registry has no registry address: nothing to ask, and no warning.
    const { agentId, usage, kind, category, categoryStatus, areaLabels, facts, warnings, related, ...decision } = EXAMPLE_GATE.answer.data
    expect(Object.keys(EXAMPLE_GATE.answer.data).slice(-7)).toEqual(['kind', 'category', 'categoryStatus', 'areaLabels', 'facts', 'warnings', 'related'])
    expect(facts.status).toBe('none')
    expect(warnings).toEqual([])
    expect(related).toBeNull()
    expect(kind).toBe('agent')
    expect(['declared', 'none', 'unread']).toContain(categoryStatus)
    expect(category === null || typeof category.id === 'string').toBe(true)
    expect(areaLabels).toEqual(gateAreaLabels(decision))
    expect(areaLabels).toEqual([{ area: 'Crypto / Onchain', onChainLabel: 'Crypto / Onchain', termId: CRYPTO }])
    expect(agentId).toBe(DACKIE)
    expect(usage).toEqual({ source: 'arp', worked: expect.any(Number), failed: expect.any(Number), topReason: usage.topReason, readAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT/) })
    const emitted = decideTrustGate(
      { status: 'found', attested }, parsed.policy, EXAMPLE_GATE.answer.data.meta, Date.parse(EXAMPLE_GATE.answer.data.meta.dataReadAt),
      { about: { kind: 'agent', name: 'Captain Dackie', address: null, atom: true }, id: DACKIE },
    )
    // Etap 14h: `first100` is a mark put on each person after the decision; the decision's own people have none.
    expect(emitted.people.every((p) => !('first100' in p))).toBe(true)
    expect(person.first100).toBe(1)
    // Etap 17: the same for `buildsAgentScore`: it says who is speaking, after the decision. This one is the builder.
    expect(emitted.people.every((p) => !('buildsAgentScore' in p))).toBe(true)
    expect(person.buildsAgentScore).toBe(true)
    const withoutMark = { ...decision, people: decision.people.map(({ first100: _mark, buildsAgentScore: _builder, ...p }) => p) }
    expect({ ...emitted, people: emitted.people.map((p) => ({ ...p, name: person.name })) }).toEqual(withoutMark)
  })

  it('has people in it: a summary, a signal, the person by name and wallet, where to say so; nothing about money', () => {
    const d = EXAMPLE_GATE.answer.data
    expect(d.signal).toBe('trusted')
    expect(d.summary).toBe('1 person trusts it for Crypto / Onchain.')
    expect(d.people).toHaveLength(1)
    expect(d.people[0]).toMatchObject({ side: 'trust', context: 'Crypto / Onchain', counts: true, countsFrom: null })
    expect(d.people[0].wallet).toMatch(/^0x[0-9a-fA-F]{40}$/)
    expect(d.sayUrl).toBe(`https://agentscore-gilt.vercel.app/check/${DACKIE}?for=crypto-onchain`)
    expect(d.subject).toEqual({ kind: 'agent', name: 'Captain Dackie', address: null, atom: true })
    expect(Object.keys(d.people[0]).join(' ')).not.toMatch(/price|value|worth|shares|tTrust/i)
  })

  it('is the generated module, not a hand edit', () => {
    expect(readFileSync('src/lib/gate-example.ts', 'utf8')).toMatch(/^\/\*\*\n \* GENERATED by scripts\/capture-gate-example\.ts/)
  })
})

describe('every surface shows that answer', () => {
  it('/llms.txt', async () => {
    const { GET } = await import('@/app/llms.txt/route')
    const text = await (await GET()).text()
    expect(text).toContain(`Real answer (GET ${EXAMPLE_GATE.request}):\n${JSON.stringify(EXAMPLE_GATE.answer)}`)
    expect(text).toContain('should_i_trust')
    expect(text).toMatch(/"unknown" = the data couldn't be read right now\. It is not an allow/)
  })

  it('SKILL.md', () => {
    const skill = readFileSync('SKILL.md', 'utf8')
    expect(skill).toContain(`curl "https://agentscore-gilt.vercel.app${EXAMPLE_GATE.request}"`)
    expect(skill).toContain(JSON.stringify(EXAMPLE_GATE.answer, null, 2))
    expect(skill).toMatch(/treat it as no — do not pay or delegate/)
  })

  it('/docs renders it from the module (and the snippet from the example file)', () => {
    const docs = readFileSync('src/app/docs/page.tsx', 'utf8')
    expect(docs).toContain("import { EXAMPLE_GATE, GATE_ADDRESS_EXAMPLES, GATE_ID_EXAMPLES, GATE_SNIPPET } from '@/lib/gate-example'")
    expect(docs).toContain('{JSON.stringify(EXAMPLE_GATE.answer, null, 2)}')
    expect(docs).toContain('{GATE_SNIPPET}')
  })
})

describe('the snippet on /docs is examples/trust-gate.ts, byte for byte', () => {
  it('GATE_SNIPPET === examples/trust-gate.ts', () => {
    expect(GATE_SNIPPET).toBe(readFileSync('examples/trust-gate.ts', 'utf8'))
  })
})

describe('Etap 9 — any id: one real answer per id form, on every surface', () => {
  const byForm = Object.fromEntries(GATE_ID_EXAMPLES.map((ex) => [ex.form, ex]))

  it('the five forms the gate takes, each a captured answer under ?minPeople=1', () => {
    expect(GATE_ID_EXAMPLES.map((ex) => ex.form)).toEqual([
      'Intuition term id', 'ERC-8004 id (chain:token)', 'ERC-8004 id (CAIP)', 'exact name', 'wallet that registered the agent',
    ])
    for (const ex of GATE_ID_EXAMPLES) {
      expect(ex.request).toBe(`/api/v1/agents/${encodeURIComponent(ex.id)}/gate?minPeople=1`)
      expect(ex.data.policy).toEqual({ minPeople: 1, minAgeDays: 7 })
      expect(typeof ex.data.meta.dataAgeSeconds).toBe('number')
    }
  })

  it('the term id, both ERC-8004 forms and the exact name are one agent, with one answer', () => {
    const { meta: _m, ...byTerm } = byForm['Intuition term id'].data
    expect(byTerm).toMatchObject({ decision: 'allow', agentId: DACKIE })
    for (const form of ['ERC-8004 id (chain:token)', 'ERC-8004 id (CAIP)', 'exact name']) {
      const { meta: _meta, ...data } = byForm[form].data
      expect(data, form).toEqual(byTerm)
    }
    expect(byForm['ERC-8004 id (chain:token)'].id).toBe('8453:1380')
    expect(byForm['exact name'].id).toBe('Captain Dackie')
  })

  it('an id that fits more than one agent is shown as it answers: unknown, with candidates', () => {
    const wallet = byForm['wallet that registered the agent'].data as { decision: string; agentId: string | null; reason: string; candidates?: ReadonlyArray<{ id: string; name: string }> }
    if (wallet.decision === 'unknown') {
      expect(wallet.agentId).toBeNull()
      expect(wallet.candidates!.length).toBeGreaterThan(1)
      for (const c of wallet.candidates!) expect(wallet.reason).toContain(c.name)
    } else {
      expect(wallet.agentId).toMatch(/^0x[0-9a-f]{64}$/)
    }
  })

  it('/llms.txt, SKILL.md and /docs carry each one; all three link examples/trust-gate.ts', async () => {
    const { GET } = await import('@/app/llms.txt/route')
    const llms = await (await GET()).text()
    const skill = readFileSync('SKILL.md', 'utf8')
    for (const ex of GATE_ID_EXAMPLES) {
      expect(llms).toContain(`${ex.form}: GET ${ex.request}\n${JSON.stringify(ex.data)}`)
      expect(skill).toContain(`**${ex.form}**\n\n\`\`\`bash\ncurl "https://agentscore-gilt.vercel.app${ex.request}"\n\`\`\`\n\n\`\`\`json\n${JSON.stringify(ex.data)}\n\`\`\``)
    }
    const docs = readFileSync('src/app/docs/page.tsx', 'utf8')
    expect(docs).toContain('{GATE_ID_EXAMPLES.map((ex) => (')
    expect(docs).toContain('{`GET ${ex.request}\\n${JSON.stringify(ex.data)}`}')
    expect(TRUST_GATE_EXAMPLE_URL).toBe('https://github.com/Kryptoremontier/agentscore/blob/main/examples/trust-gate.ts')
    expect(llms).toContain(TRUST_GATE_EXAMPLE_URL)
    expect(skill).toContain(`[examples/trust-gate.ts](${TRUST_GATE_EXAMPLE_URL})`)
    expect(docs).toContain('<a href={TRUST_GATE_EXAMPLE_URL}')
    expect(readFileSync('examples/trust-gate.ts', 'utf8').length).toBeGreaterThan(0)
  })
})

describe('Etap 13 — an address: one real answer per kind of question, on every surface', () => {
  const REPO = 'github.com/intuition-box/ARP'
  const byWhat = (start: string) => GATE_ADDRESS_EXAMPLES.find((ex) => ex.what.startsWith(start))!.data

  it('the questions, each a captured answer of GET /api/v1/gate, none of them a failed read', () => {
    expect(GATE_ADDRESS_EXAMPLES.map((ex) => ex.request)).toEqual([
      `/api/v1/gate?q=${REPO}`,
      `/api/v1/gate?q=${REPO}&minPeople=1`,
      `/api/v1/gate?q=${REPO}&minPeople=1&minAgeDays=0`,
      expect.stringMatching(new RegExp(`^/api/v1/gate\\?q=${REPO}&minPeopleITrust=1&trustedWallets=0x[0-9a-fA-F]{40}&minAgeDays=0$`)),
      // Etap 11 — the caller's own limit on the other side.
      `/api/v1/gate?q=${REPO}&minPeople=1&minAgeDays=0&maxPeopleAgainst=0`,
      '/api/v1/gate?q=npmjs.com/package/mcp-handler',
      // Etap 17, run B — what its registry says: a security placeholder, and the caller's own rule on a deprecated package.
      '/api/v1/gate?q=npmjs.com/package/crossenv&minPeople=1&minAgeDays=0',
      '/api/v1/gate?q=npmjs.com/package/request&minPeople=1&minAgeDays=0&denyOn=deprecated',
      // Etap 19 A: the policy that asks for no people.
      '/api/v1/gate?q=npmjs.com/package/@playwright/mcp&policy=warnings',
    ])
    for (const ex of GATE_ADDRESS_EXAMPLES) {
      expect(ex.data.decision, ex.what).not.toBe('unknown')
      expect(ex.data.subject, ex.what).toMatchObject({ kind: 'item' })
      expect(typeof ex.data.meta.dataAgeSeconds).toBe('number')
    }
  })

  it('Etap 17, run B: every captured answer says what its registry says; a placeholder is a deny in the registry\'s words, and denyOn is stated back', () => {
    for (const ex of GATE_ADDRESS_EXAMPLES) {
      const d = ex.data as unknown as { facts: { status: string; unread: string[] }; warnings: string[]; related: unknown }
      expect(Object.keys(d).slice(-3), ex.what).toEqual(['facts', 'warnings', 'related'])
      // An example is never a read that failed: every source that was asked answered.
      expect(d.facts.status, ex.what).toBe('read')
      expect(d.facts.unread, ex.what).toEqual([])
      expect(JSON.stringify(d)).not.toMatch(/\bsafe\b/i)
    }
    const held = byWhat('a name npm keeps') as unknown as { decision: string; reason: string; facts: { securityHold: boolean }; warnings: string[]; policy: unknown; signal: string }
    expect(held.decision).toBe('deny')
    expect(held.reason).toMatch(/^npm says: "security holding package"\./)
    expect(held.facts.securityHold).toBe(true)
    expect(held.warnings[0]).toMatch(/^npm says: "security holding package"\./)
    // The policy is the caller's, stated back as asked; nobody has spoken, and the signal still says only that.
    expect(held.policy).toEqual({ minPeople: 1, minAgeDays: 0 })
    expect(held.signal).toBe('none')
    const old = byWhat('a deprecated package') as unknown as { decision: string; reason: string; policy: unknown; facts: { deprecated: { source: string; message: string }; repository: { confirmed: boolean } }; related: { address: string; relation: string } }
    expect(old.policy).toEqual({ minPeople: 1, minAgeDays: 0, denyOn: ['deprecated'] })
    expect(old.decision).toBe('deny')
    expect(old.reason).toMatch(/^Deprecated\. npm says: "request has been deprecated.*Your rule \(denyOn=deprecated\) denies a deprecated package\.$/)
    expect(old.facts.deprecated.source).toBe('npm')
    expect(old.facts.repository.confirmed).toBe(true)
    expect(old.related).toMatchObject({ address: 'github.com/request/request', relation: 'repository' })
    // A package nobody warns about: an empty list, and still a deny, because nobody has spoken.
    const quiet = byWhat('an npm package nobody') as unknown as { decision: string; warnings: string[]; reason: string }
    expect(quiet.warnings).toEqual([])
    expect(quiet.decision).toBe('deny')
    expect(quiet.reason).toBe('Nobody has said anything about this yet.')
  })

  it('Etap 11: every captured answer carries the other side, and the limit is in the policy and the reason', () => {
    for (const ex of GATE_ADDRESS_EXAMPLES) {
      const d = ex.data as unknown as Record<string, unknown>
      for (const key of ['disputed', 'peopleAgainst', 'peopleAgainstPending', 'areasAgainst']) expect(d, `${ex.what}: ${key}`).toHaveProperty(key)
      for (const person of (d.people as Array<{ side: string }>) ?? []) expect(['trust', 'against']).toContain(person.side)
    }
    const limited = GATE_ADDRESS_EXAMPLES.find((ex) => ex.what.endsWith('nobody against it'))!.data as unknown as
      { policy: Record<string, unknown>; reason: string; peopleAgainst: number; decision: string }
    expect(limited.policy).toEqual({ minPeople: 1, minAgeDays: 0, maxPeopleAgainst: 0 })
    expect(limited.reason).toMatch(/your policy allows at most 0\./)
    // The limit decides by the people against who count, whatever the day of the capture.
    if (limited.peopleAgainst > 0) expect(limited.decision).toBe('deny')
  })

  it('every answer states the age rule it applied; the default is 7 days', () => {
    expect(byWhat('a GitHub repository').policy).toEqual({ minTier: 'trusted', minAgeDays: 7 })
    expect(byWhat('the same repository: at least 1 person').policy).toEqual({ minPeople: 1, minAgeDays: 7 })
    expect(byWhat('the same repository: everyone counts').policy).toEqual({ minPeople: 1, minAgeDays: 0 })
    for (const ex of GATE_ADDRESS_EXAMPLES) {
      const d = ex.data as { decision: string; signal: string; reason: string; policy: { minAgeDays: number } }
      if (d.signal === 'none') continue
      expect(d.reason, ex.what).toMatch(d.policy.minAgeDays === 0 ? /Everyone counts from their first minute \(minAgeDays 0\)/ : /for 7 days/)
    }
  })

  it('an answer with someone pending counts them only under minAgeDays 0, and says so', () => {
    const seven = byWhat('the same repository: at least 1 person') as { peopleVouching: number; peoplePending: number; decision: string }
    const zero = byWhat('the same repository: everyone counts') as { peopleVouching: number; peoplePending: number; decision: string; reason: string }
    expect(zero.peopleVouching).toBe(seven.peopleVouching + seven.peoplePending)
    expect(zero.peoplePending).toBe(0)
    if (seven.peoplePending > 0) expect(zero.reason).toMatch(/including \d+ who ha(s|ve) trusted it for less than 7 days/)
  })

  it('the people I trust: the answer names them; the policy states how many wallets were asked about, not the list', () => {
    const ex = GATE_ADDRESS_EXAMPLES.find((e) => e.what === 'the people I trust')!
    const asked = new URLSearchParams(ex.request.split('?')[1]).get('trustedWallets')!.split(',').map((w) => w.toLowerCase())
    const circle = ex.data as {
      policy: { minPeopleITrust: number; trustedWallets: number }; peopleYouTrust: { count: number; people: ReadonlyArray<{ wallet: string }> } | null; decision: string
    }
    expect(circle.policy).toMatchObject({ minPeopleITrust: 1, trustedWallets: asked.length })
    expect(circle.peopleYouTrust).not.toBeNull()
    expect(circle.peopleYouTrust!.people).toHaveLength(circle.peopleYouTrust!.count)
    for (const p of circle.peopleYouTrust!.people) expect(asked).toContain(p.wallet.toLowerCase())
    expect(circle.decision).toBe(circle.peopleYouTrust!.count >= 1 ? 'allow' : 'deny')
  })

  it('an address with no atom: deny, signal none, the plain sentence, and a place to say so', () => {
    expect(byWhat('an npm package')).toMatchObject({
      decision: 'deny', signal: 'none', reason: GATE_NOBODY, summary: GATE_NOBODY, people: [], peopleMore: 0, agentId: null,
      subject: { kind: 'item', address: 'npmjs.com/package/mcp-handler', atom: false },
      sayUrl: 'https://agentscore-gilt.vercel.app/check?q=npmjs.com/package/mcp-handler',
    })
  })

  it('no answer has a price or a position value in it', () => {
    const keys = (v: unknown): string[] => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...keys(x)]) : [])
    for (const ex of [...GATE_ADDRESS_EXAMPLES, ...GATE_ID_EXAMPLES]) {
      expect(keys(ex.data).join(' '), ex.request).not.toMatch(/price|value|worth|pnl|shares|redeem|market|profit/i)
    }
  })

  it('/llms.txt, SKILL.md and /docs carry each one', async () => {
    const { GET } = await import('@/app/llms.txt/route')
    const llms = await (await GET()).text()
    const skill = readFileSync('SKILL.md', 'utf8')
    for (const ex of GATE_ADDRESS_EXAMPLES) {
      expect(llms).toContain(`${ex.what}: GET ${ex.request}\n${JSON.stringify(ex.data)}`)
      expect(skill).toContain(`curl "https://agentscore-gilt.vercel.app${ex.request}"`)
      expect(skill).toContain(JSON.stringify(ex.data))
    }
    const docs = readFileSync('src/app/docs/page.tsx', 'utf8')
    expect(docs).toContain("import { EXAMPLE_GATE, GATE_ADDRESS_EXAMPLES, GATE_ID_EXAMPLES, GATE_SNIPPET } from '@/lib/gate-example'")
    expect(docs).toContain('{GATE_ADDRESS_EXAMPLES.map((ex) => (')
  })
})
