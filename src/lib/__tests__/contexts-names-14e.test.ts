/**
 * Etap 14e — a trust context has a name that is shown and an atom with its own label. The gate's
 * `area` takes either, in any letter case, and answers with the shown name plus `areaLabels`. Since
 * Etap 14l the two are one name for every context, and the plain word four of them were is still
 * taken by `area` (`formerNames`); the
 * dialog's picker puts the contexts people already chose first and chooses nothing; no screen and no
 * document for agents types how many contexts there are.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { decideTrustGate, parseGatePolicy, gateAreaLabels, GATE_AREAS, GATE_AREAS_WORDS } from '../trust-gate'
import { withGateLabels } from '../gate-labels'
import { aggregateAttestations, type RawAttestation } from '../attestation-reader'
import { TRUST_CONTEXTS, contextByName, contextBySlug, contextByTermId, pickerOrder, spokenContexts } from '../trust-contexts'
import { CANONICAL_DOMAINS_REGISTRY, FORMER_CONTEXT_ATOMS } from '../canonical-domains'
import { CONTEXT_WHEN, contextWhen, CONTEXTS_PAGE_PURPOSE, HOW_QUESTIONS } from '../people-copy'
import { mapSkillToBucket } from '../skill-domain-map'
import { GATE_AREA_LABELS_FIELDS, GATE_AREA_LABELS_MEANING } from '../gate-docs'

const ROOT = join(__dirname, '..', '..', '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const NOW = Date.UTC(2026, 11, 15, 12, 0)
const DAY = 24 * 60 * 60 * 1000
const META = { dataAgeSeconds: 7, dataReadAt: new Date(NOW - 7000).toISOString() }
const W = (i: number) => `0x${i.toString(16).padStart(40, '0')}`
/** Payments / Commerce: its document's atom since Etap 14l. */
const PAYMENT = '0x529d4af3e9a9c78572ef1cd509ed21e10e5cb9c6cbf90e4c3f2ef66542d36300'
const AI = '0x0caa623ae3f31ffaa9bf4e27acd1c25d1f7fe3a141145fd77c82cd21b4f59226'
const ABOUT: NonNullable<Parameters<typeof decideTrustGate>[4]> & { id: string } = { about: { kind: 'item', name: 'github.com/acme/pay', address: 'github.com/acme/pay', atom: true }, id: '0x' + 'b'.repeat(64) }
const stake = (wallet: string, daysAgo: number) => ({ wallet, shares: 4n * 10n ** 16n, putInWei: 4n * 10n ** 16n, since: NOW - daysAgo * DAY })
const raw = (termId: string, trust: number[], against: number[] = []): RawAttestation => ({
  tripleId: `t-${termId.slice(0, 10)}`, agentId: ABOUT.id, agentName: 'pay', domainTermId: termId,
  supportPositions: trust.map((i) => stake(W(i), 30)), opposePositions: against.map((i) => stake(W(i), 30)),
})
const policyOf = (input: Record<string, unknown>) => {
  const p = parseGatePolicy(input)
  if (!p.ok) throw new Error(p.error)
  return p.policy
}
const decide = (rows: RawAttestation[], input: Record<string, unknown>) =>
  decideTrustGate({ status: 'found', attested: aggregateAttestations(rows) }, policyOf(input), META, NOW, ABOUT)

describe('the gate\'s area: the shown name or the atom\'s label, in any letter case', () => {
  it.each([
    'Payments / Commerce', 'payments / commerce', 'PAYMENTS / COMMERCE', '  Payments / Commerce  ',
    'payment', 'Payment', 'PAYMENT', ' payment ',
  ])('area=%j is Payments / Commerce', (area) => {
    expect(policyOf({ minPeople: '1', area })).toMatchObject({ minPeople: 1, area: 'Payments / Commerce' })
  })
  it('each of the four by its former plain word, every context by its name in another letter case', () => {
    for (const f of FORMER_CONTEXT_ATOMS) expect(policyOf({ minPeople: '1', area: f.word.toUpperCase() })).toMatchObject({ area: f.now })
    for (const c of TRUST_CONTEXTS) {
      expect(policyOf({ minPeople: '1', area: c.onChainLabel.toUpperCase() })).toMatchObject({ area: c.label })
      expect(policyOf({ minPeople: '1', area: c.label.toLowerCase() })).toMatchObject({ area: c.label })
    }
  })
  it('any other name is refused with the list, never guessed: not a part of a name, not a plural, not a slug', () => {
    for (const area of ['payments', 'Payments', 'commerce', 'payments-commerce', 'design / creative / x', 'Finance', 'pay']) {
      const r = parseGatePolicy({ minPeople: '1', area })
      expect(r.ok, area).toBe(false)
      if (!r.ok) expect(r.error).toBe(`Unknown area ${JSON.stringify(area)}. Areas: ${GATE_AREAS_WORDS}.`)
    }
  })
  it('both names give the same answer, key for key, and the answer uses the shown name', () => {
    const rows = [raw(PAYMENT, [1, 2], [3]), raw(AI, [1])]
    const shown = decide(rows, { minPeople: '2', area: 'Payments / Commerce' })
    const onChain = decide(rows, { minPeople: '2', area: 'payment' })
    expect(onChain).toEqual(shown)
    expect(shown.decision).toBe('allow')
    expect(shown.policy).toMatchObject({ area: 'Payments / Commerce' })
    expect(shown.areas).toContainEqual({ area: 'Payments / Commerce', people: 2, tTrust: '0.08' })
    expect(shown.areasAgainst).toEqual([{ area: 'Payments / Commerce', people: 1 }])
    expect(shown.people.filter((p) => p.context === 'Payments / Commerce').map((p) => p.side).sort()).toEqual(['against', 'trust', 'trust'])
    expect(JSON.stringify(shown)).not.toMatch(/"payment"/)
    // The area narrows the count: the person in AI / Coding is not one of the two.
    expect(decide(rows, { minPeople: '3', area: 'payment' }).decision).toBe('deny')
    expect(decide(rows, { minPeople: '3' }).decision).toBe('deny') // two distinct people in all, whatever the context
  })
})

describe('areaLabels: every context an answer names, with its atom', () => {
  it('the policy\'s area, the areas on both sides and the people\'s contexts, in the registry\'s order', () => {
    const rows = [raw(PAYMENT, [1], [3]), raw(AI, [2])]
    const d = decide(rows, { minPeople: '1' })
    expect(gateAreaLabels(d)).toEqual([
      { area: 'AI / Coding', onChainLabel: 'AI / Coding', termId: AI },
      { area: 'Payments / Commerce', onChainLabel: 'Payments / Commerce', termId: PAYMENT },
    ])
    // A policy that names an area nobody chose still gets that area's atom.
    const empty = decide(rows, { minPeople: '1', area: 'automation' })
    expect(empty.decision).toBe('deny')
    expect(gateAreaLabels(empty).map((a) => a.onChainLabel)).toContain('Automation / Browser')
  })
  it('is an addition after every older key, and changes none of them', async () => {
    const d = decide([raw(PAYMENT, [1, 2])], { minPeople: '2', area: 'payment' })
    const answer = { ...d, agentId: ABOUT.id, usage: null }
    const labelled = await withGateLabels(answer)
    const keys = Object.keys(labelled)
    expect(keys.slice(0, Object.keys(answer).length)).toEqual(Object.keys(answer))
    expect(keys[keys.length - 1]).toBe('areaLabels')
    // Etap 14h: an entry of `people` gains `first100` after its older keys; every other key is the same value.
    const withoutMark = (list: unknown) => (list as Array<Record<string, unknown>>).map(({ first100: _mark, buildsAgentScore: _builder, ...older }) => older)
    for (const k of Object.keys(answer) as Array<keyof typeof answer>) {
      if (k === 'people') expect(withoutMark(labelled.people)).toEqual(answer.people)
      else expect(labelled[k]).toBe(answer[k])
    }
    for (const p of labelled.people as unknown as Array<Record<string, unknown>>) expect(Object.keys(p).slice(-2)).toEqual(['first100', 'buildsAgentScore'])
    expect(labelled.areaLabels).toEqual([{ area: 'Payments / Commerce', onChainLabel: 'Payments / Commerce', termId: PAYMENT }])
    // An item of `areas` keeps its three keys.
    expect(Object.keys(labelled.areas![0])).toEqual(['area', 'people', 'tTrust'])
  })
  it('the decision does not read it: the gate\'s own file builds the list from a finished answer', () => {
    const gate = read('src/lib/trust-gate.ts')
    const decideBody = gate.slice(gate.indexOf('export function decideTrustGate'))
    expect(decideBody).not.toMatch(/gateAreaLabels|onChainLabel/)
    expect(read('src/lib/gate-labels.ts')).toMatch(/return \{ \.\.\.marked, \.\.\.labels, areaLabels: gateAreaLabels\(answer\) \}/)
  })
  it('one sentence for llms.txt, SKILL.md, /docs and the MCP tool', async () => {
    expect(GATE_AREA_LABELS_FIELDS).toBe('areaLabels [{ area, onChainLabel, termId }]')
    expect(GATE_AREA_LABELS_MEANING).toMatch(/`area` takes the name in any letter case, and for four contexts also the plain word/)
    expect(GATE_AREA_LABELS_MEANING).toMatch(/It changes no count and no decision\.$/)
    const llms = await (await import('../../app/llms.txt/route')).GET()
    const text = await llms.text()
    expect(text).toContain(GATE_AREA_LABELS_MEANING.replace(/`/g, '"'))
    expect(text).toContain(GATE_AREAS_WORDS)
    const skill = read('SKILL.md')
    expect(skill).toContain(`- \`data.areaLabels\` (\`${GATE_AREA_LABELS_FIELDS}\`): ${GATE_AREA_LABELS_MEANING}`)
    expect(skill).toContain(`(${GATE_AREAS_WORDS})`)
    expect(read('src/app/docs/page.tsx')).toMatch(/<code>\{GATE_AREA_LABELS_FIELDS\}<\/code>: \{GATE_AREA_LABELS_MEANING[^<]*The trust contexts: <span[^>]*>\{GATE_AREAS_WORDS\}<\/span>/)
    // Etap 14f: the MCP description links to the list of fields; the list carries the sentence.
    expect((await import('../gate-docs')).GATE_ANSWER_FIELDS.find((f) => f.name === 'areaLabels')!.meaning).toBe(GATE_AREA_LABELS_MEANING)
  })
})

describe('a context\'s names (Etap 14l: one name, and a former word for four)', () => {
  it('contextByName: the name or a former word, without case; contextBySlug: either slug; the atom id finds it', () => {
    expect(contextByName('design')?.label).toBe('Design / Creative')
    expect(contextByName('DESIGN / creative')?.onChainLabel).toBe('Design / Creative')
    expect(contextByName('')).toBeNull()
    expect(contextByName(null)).toBeNull()
    expect(contextByName('TypeScript')).toBeNull()
    expect(contextBySlug('infrastructure-data')?.label).toBe('Infrastructure / Data')
    expect(contextBySlug('infrastructure')?.label).toBe('Infrastructure / Data')
    expect(contextBySlug('automation')?.slug).toBe('automation-browser')
    expect(contextByTermId(PAYMENT.toUpperCase().replace('0X', '0x'))?.label).toBe('Payments / Commerce')
    // The plain-word atom is not a context any more: nothing written there is read as one.
    for (const f of FORMER_CONTEXT_ATOMS) expect(contextByTermId(f.termId), f.word).toBeNull()
    for (const c of TRUST_CONTEXTS) {
      expect(contextByName(c.label)).toBe(c)
      expect(contextByName(c.onChainLabel)).toBe(c)
      expect(contextBySlug(c.slug)).toBe(c)
      for (const n of c.formerNames ?? []) expect(contextByName(n)).toBe(c)
    }
  })
  it('no "?" with a second name: the explainer is gone, and no list says "on Intuition:" or "on chain:"', () => {
    for (const c of CANONICAL_DOMAINS_REGISTRY) expect(c.onChainLabel, c.label).toBe(c.label)
    expect(() => read('src/components/trust/ContextOnChain.tsx')).toThrow()
    for (const f of ['src/components/trust/ContextRanking.tsx', 'src/components/attest/AttestButton.tsx', 'src/lib/how-questions.ts', 'src/lib/people-copy.ts']) {
      expect(read(f), f).not.toMatch(/ContextOnChain|CONTEXT_ON_CHAIN|contextWithOnChain/)
    }
    expect(GATE_AREAS_WORDS).not.toMatch(/on chain:|on Intuition:/)
    expect(GATE_AREAS_WORDS).toContain('Payments / Commerce (or payment)')
  })
  it('each of the four has its line; Entertainment gave creative work to Design / Creative', () => {
    expect(contextWhen('Design / Creative')).toBe('Choose this when it worked for you on design: interfaces, images, video, a brand or a site’s look.')
    expect(contextWhen('Payments / Commerce')).toBe('Choose this when it worked for you on taking or sending payments, invoices or checkout.')
    expect(contextWhen('Infrastructure / Data')).toBe('Choose this when it worked for you on cloud, databases, deploys or monitoring.')
    expect(contextWhen('Automation / Browser')).toBe('Choose this when it worked for you on browsing, scraping or running steps across apps for you.')
    expect(CONTEXT_WHEN.Entertainment).toBe('Choose this when it worked for you on music, games, films, shows or other things made for fun.')
    expect(CONTEXT_WHEN.Entertainment).not.toMatch(/creative|art\b|video/)
    const icons = read('src/components/trust/ContextIcon.tsx')
    for (const c of TRUST_CONTEXTS) expect(icons.includes(`'${c.label}':`) || icons.includes(`  ${c.label}:`), c.label).toBe(true)
  })
  it('skill-domain-map: the Design cluster is the design atom', () => {
    expect(mapSkillToBucket('Figma')).toMatchObject({ bucket: 'Design / Creative', status: 'canonical', termId: contextByName('design')!.termId })
  })
})

describe('the picker\'s order: what people already chose first, then the registry; nothing is chosen', () => {
  const entry = (label: string, trust: number, against = 0) => ({ domain: { label }, attesterStakes: Array(trust).fill(0), againstStakes: Array(against).fill(0) })
  it('nobody has spoken, or the read failed: the registry\'s order', () => {
    expect(pickerOrder(null)).toEqual([...TRUST_CONTEXTS])
    expect(pickerOrder([])).toEqual([...TRUST_CONTEXTS])
    expect(spokenContexts([])).toEqual([])
  })
  it('contexts with people first, most people first, either side; a tie in the registry\'s order', () => {
    const spoken = spokenContexts([entry('Social', 1), entry('Payments / Commerce', 2, 1), entry('AI / Coding', 1), entry('Energy', 0, 0), entry('Design / Creative', 0, 1)])
    expect(spoken).toEqual(['Payments / Commerce', 'AI / Coding', 'Social', 'Design / Creative'])
    const order = pickerOrder(spoken).map((c) => c.label)
    expect(order.slice(0, 4)).toEqual(spoken)
    expect(order.slice(4)).toEqual(TRUST_CONTEXTS.map((c) => c.label).filter((l) => !spoken.includes(l)))
    expect(order).toHaveLength(TRUST_CONTEXTS.length)
    expect(new Set(order).size).toBe(TRUST_CONTEXTS.length)
  })
  it('a name that is no context is left out, and a context named twice is listed once', () => {
    expect(pickerOrder(['TypeScript', 'payment', 'Payments / Commerce']).map((c) => c.label).slice(0, 2)).toEqual(['Payments / Commerce', 'Crypto / Onchain'])
  })
  it('the dialog: the order is decided once per opening, and no code chooses a context from it or from a category', () => {
    const dialog = read('src/components/attest/AttestButton.tsx')
    expect(dialog).toMatch(/const settle = \(spoken: string\[\] \| null\) => setPicker\(now => now \?\? pickerOrder\(spoken\)\)/)
    expect(dialog).toMatch(/setTimeout\(\(\) => \{ if \(!cancelled\) settle\(null\) \}, PICKER_ORDER_WAIT_MS\)/)
    expect(dialog).toMatch(/\.then\(e => \{ if \(!cancelled\) \{ setEntries\(e\); settle\(spokenContexts\(e\)\) \} \}\)/)
    expect(dialog).not.toMatch(/categor/i)
    expect(dialog).not.toMatch(/setDomain\(picker/)
    // Owner's decision 3: nothing hands the dialog a context from a declared category.
    for (const f of ['src/components/check/CheckResultCard.tsx', 'src/components/gate/GateLive.tsx', 'src/components/attest/AttestStickyBar.tsx', 'src/components/profile/AgentPeople.tsx']) {
      for (const m of read(f).matchAll(/preselect=\{([^}]*)\}/g)) expect(m[1], f).not.toMatch(/categor/i)
    }
  })
})

describe('no screen and no document for agents types how many contexts there are', () => {
  const TYPED = /\b(eight|twelve|8|12)\s+(canonical\s+|trust\s+)?(contexts?|buckets?|areas?)\b|\bthe (eight|twelve)\b|there are (eight|twelve|8|12)\b/i
  it('the copy: every string of people-copy.ts', async () => {
    const copy = await import('../people-copy')
    const strings: string[] = []
    const walk = (v: unknown, depth = 0) => {
      if (typeof v === 'string') strings.push(v)
      else if (typeof v === 'function' || v === null || depth > 5) return
      else if (Array.isArray(v)) v.forEach((x) => walk(x, depth + 1))
      else if (typeof v === 'object') Object.values(v as object).forEach((x) => walk(x, depth + 1))
    }
    walk(copy)
    expect(strings.length).toBeGreaterThan(300)
    for (const s of strings) expect(s).not.toMatch(TYPED)
    expect(CONTEXTS_PAGE_PURPOSE).toBe('The trust contexts. When you say something worked for you, you choose one of them.')
  })
  it('/how prints the registry\'s number, passed in: the template holds none', () => {
    const q = HOW_QUESTIONS.find((x) => x.id === 'trust-contexts')!
    expect(String(q.a)).not.toMatch(/\b(8|12|eight|twelve)\b/)
    expect(read('src/lib/how-questions.ts')).toMatch(/contextCount: TRUST_CONTEXTS\.length/)
  })
  it('the sources of the screens, llms.txt, /docs, SKILL.md, the thesis and CLAUDE.md', () => {
    const files = [
      'src/app/llms.txt/route.ts', 'src/app/docs/page.tsx', 'src/app/domains/page.tsx', 'src/app/how/page.tsx', 'SKILL.md',
      'src/components/trust/ContextsOverview.tsx', 'src/components/trust/ContextRanking.tsx', 'src/components/attest/AttestButton.tsx',
      'src/components/landing/TrustContexts.tsx', 'src/lib/how-questions.ts', 'src/lib/gate-docs.ts', 'docs/AGENTSCORE_CORE_THESIS.md',
    ]
    for (const f of files) expect(read(f).match(TYPED)?.[0] ?? null, f).toBeNull()
    // CLAUDE.md names the etap ("Twelve trust contexts (Etap 14e)") and "the first eight" (which they will always be); nothing else.
    // ("the twelve" there is the fixed list of categories of Etap 14c, another thing.)
    const claude = read('CLAUDE.md').replace('## Twelve trust contexts (Etap 14e)', '').replace(/the first eight/g, '')
    expect(claude.match(/\b(eight|twelve|8|12)\s+(canonical\s+|trust\s+)?(contexts?|buckets?|areas?)\b|\bthe eight\b/i)?.[0] ?? null).toBeNull()
    expect(GATE_AREAS).toHaveLength(CANONICAL_DOMAINS_REGISTRY.length)
  })
})
