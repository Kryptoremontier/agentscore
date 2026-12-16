/**
 * Etap 13 — what agents report through ARP, read as ARP's document says (docs/34, query 1).
 * The fixture is the live indexer's answer of 2026-12-09 (fixtures/arp-lines.json): 17 outcome
 * lines, 6 reasons. Nothing in it is typed by hand.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  ARP_LINES_MAX, ARP_REASONS, ARP_TERMS, arpLinesOf, arpUsageOf, arpUsageWithoutAtom, getArpUsage, readArpLines,
  type ArpBecauseRow, type ArpLine, type ArpOutcomeRow,
} from '../arp-usage'
import { itemOfAddress } from '../item-address'
import { currentFreshness, runWithReadLedger } from '../server-cache'
import type { GqlRequest } from '../gql-pager'

const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/arp-lines.json', import.meta.url), 'utf8')) as { outcomes: ArpOutcomeRow[]; because: ArpBecauseRow[] }
const LINES = arpLinesOf(FIXTURE.outcomes, FIXTURE.because)
const AT = '2026-12-09T08:30:00.000Z'
const atomOf = (address: string) => itemOfAddress(address).atomId
const usage = (address: string) => arpUsageOf(LINES, atomOf(address), AT)

describe('the lines on testnet, 2026-12-09', () => {
  it('17 outcomes, every one hanging from a `uses` edge, 10 worked and 7 failed', () => {
    expect(FIXTURE.outcomes).toHaveLength(17)
    expect(LINES).toHaveLength(17)
    expect(LINES.filter((l) => l.outcome === 'worked')).toHaveLength(10)
    expect(LINES.filter((l) => l.outcome === 'failed')).toHaveLength(7)
    for (const l of LINES) {
      expect(l.subjectId).toMatch(/^0x[0-9a-f]{64}$/)
      expect(l.agentId).toMatch(/^0x[0-9a-f]{64}$/)
      expect(l.holders.length).toBeGreaterThan(0)
    }
  })

  it('the subject of a line is the atom our own recipe derives from the address (one tool = one atom, shared with ARP)', () => {
    expect(usage('github.com/anthropics/skills?skill=pdf')).toEqual({ source: 'arp', worked: 2, failed: 0, topReason: null, readAt: AT })
    expect(usage('github.com/softaworks/agent-toolkit?skill=web-to-markdown')).toEqual({ source: 'arp', worked: 0, failed: 1, topReason: 'missing-program', readAt: AT })
    expect(usage('github.com/intuition-box/ARP?skill=arp')).toEqual({ source: 'arp', worked: 0, failed: 1, topReason: 'missing-file', readAt: AT })
  })

  it('an agent that wrote the same outcome twice (with and without a domain) is one agent', () => {
    const cut = atomOf('github.com/nateherkai/herk-edit-kit?skill=cut-silences')
    expect(LINES.filter((l) => l.subjectId === cut)).toHaveLength(2)
    expect(arpUsageOf(LINES, cut, AT)).toMatchObject({ worked: 0, failed: 1, topReason: 'missing-key' })
  })

  it('a subject with nothing written about it is a true zero', () => {
    expect(usage('github.com/intuition-box/ARP')).toEqual({ source: 'arp', worked: 0, failed: 0, topReason: null, readAt: AT })
  })

  it('an agent can be on both sides of one subject', () => {
    // Agent 13579:3 about Agent 13579:2, in `document`: worked, and failed for a missing file.
    const both = LINES.filter((l) => l.outcome === 'failed' && LINES.some((w) => w.outcome === 'worked' && w.subjectId === l.subjectId && w.agentId === l.agentId))
    expect(both).toHaveLength(1)
    expect(arpUsageOf(LINES, both[0].subjectId, AT)).toMatchObject({ worked: 2, failed: 1, topReason: 'missing-file' })
  })
})

describe('keyed on the structure, never on a word alone', () => {
  const [first] = FIXTURE.outcomes
  const line = (over: Partial<ArpOutcomeRow>) => arpLinesOf([{ ...first, ...over }], [])

  it('an outcome that does not hang from a `uses` edge is not a line', () => {
    expect(line({})).toHaveLength(1)
    expect(line({ subject_term: null })).toEqual([])
    expect(line({ subject_term: { triple: { ...first.subject_term!.triple!, predicate_id: `0x${'1'.repeat(64)}` } } })).toEqual([])
  })

  it('through one `in context of`, read by its label; any other predicate in between is not a line', () => {
    const viaDomain = FIXTURE.outcomes.find((r) => r.subject_term?.triple?.predicate?.label === 'in context of')!
    expect(arpLinesOf([viaDomain], [])).toHaveLength(1)
    const other = { ...viaDomain, subject_term: { triple: { ...viaDomain.subject_term!.triple!, predicate: { label: 'has tag' } } } }
    expect(arpLinesOf([other], [])).toEqual([])
  })

  it('an object that is neither `worked` nor `failed`, or another predicate, is left out', () => {
    expect(line({ object_id: `0x${'2'.repeat(64)}` })).toEqual([])
    expect(line({ predicate_id: ARP_TERMS.because })).toEqual([])
  })

  it('a reason counts only from the closed list, and only on a failed line', () => {
    const failed = FIXTURE.outcomes.find((r) => r.object_id === ARP_TERMS.failed)!
    const worked = FIXTURE.outcomes.find((r) => r.object_id === ARP_TERMS.worked)!
    const reasons = (row: ArpOutcomeRow, label: string) => arpLinesOf([row], [{ subject_id: row.term_id, object: { label } }])[0].reasons
    expect(reasons(failed, 'missing-key')).toEqual(['missing-key'])
    expect(reasons(failed, 'it was slow and I did not like it')).toEqual([])
    expect(reasons(worked, 'missing-key')).toEqual([])
    expect(ARP_REASONS).toHaveLength(8)
  })

  it('a line nobody holds a position on any more is not counted', () => {
    const lines: ArpLine[] = [{ ...LINES[0], holders: [] }]
    expect(arpUsageOf(lines, lines[0].subjectId, AT)).toMatchObject({ worked: 0, failed: 0 })
  })

  it('the top reason is the one most agents gave; a tie goes to the word that sorts first', () => {
    const l = (agent: string, reasons: ArpLine['reasons']): ArpLine => ({ outcomeId: `o-${agent}-${reasons.join()}`, outcome: 'failed', subjectId: 's', agentId: agent, holders: ['0xw'], reasons })
    expect(arpUsageOf([l('a', ['no-delivery']), l('b', ['missing-key']), l('c', ['missing-key'])], 's', AT)).toMatchObject({ failed: 3, topReason: 'missing-key' })
    expect(arpUsageOf([l('a', ['no-delivery']), l('b', ['missing-key'])], 's', AT)).toMatchObject({ failed: 2, topReason: 'missing-key' })
    expect(arpUsageOf([l('a', [])], 's', AT)).toMatchObject({ failed: 1, topReason: null })
  })
})

describe('the read', () => {
  const answering = (outcomes: ArpOutcomeRow[], because: ArpBecauseRow[], count = outcomes.length) => {
    const calls: Array<{ query: string; variables?: Record<string, unknown> }> = []
    const request = (async (query: string, variables?: Record<string, unknown>) => {
      calls.push({ query, variables })
      const offset = (variables?.offset as number) ?? 0
      const limit = (variables?.limit as number) ?? 250
      if (query.includes('ArpOutcomes')) return { triples: outcomes.slice(offset, offset + limit), triples_aggregate: { aggregate: { count } } }
      return { triples: because.slice(offset, offset + limit), triples_aggregate: { aggregate: { count: because.length } } }
    }) as GqlRequest
    return { request, calls }
  }

  it('two requests for today\'s chain: the outcomes with their count, then the reasons of the failed ones', async () => {
    const { request, calls } = answering(FIXTURE.outcomes, FIXTURE.because)
    expect(await readArpLines(request)).toEqual(LINES)
    expect(calls).toHaveLength(2)
    expect(calls[0].variables).toMatchObject({ hasOutcome: ARP_TERMS.hasOutcome })
    expect(calls[1].variables).toMatchObject({ because: ARP_TERMS.because })
    expect((calls[1].variables!.outcomes as string[])).toHaveLength(7)
  })

  it('a read that stops before the end fails: a capped count is not a count', async () => {
    const { request } = answering(FIXTURE.outcomes, FIXTURE.because, ARP_LINES_MAX + 1)
    const many = (async (q: string, v?: Record<string, unknown>) => {
      const d = await request<{ triples: unknown[]; triples_aggregate: unknown }>(q, v)
      // An indexer that always has another full page.
      return q.includes('ArpOutcomes') ? { ...d, triples: Array.from({ length: (v?.limit as number) ?? 250 }, () => FIXTURE.outcomes[0]) } : d
    }) as GqlRequest
    await expect(readArpLines(many)).rejects.toThrow(/stopped before the end/)
  })

  it('a failed read is null, never 0, and marks the answer it is attached to as one not to cache', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await runWithReadLedger(async () => {
      expect(await getArpUsage('0xabc', async () => { throw new Error('GraphQL HTTP 429') })).toBeNull()
      expect(currentFreshness().complete).toBe(false)
    })
    warn.mockRestore()
  })

  it('a good read leaves the outer answer\'s age alone: the block carries its own `readAt`', async () => {
    await runWithReadLedger(async () => {
      const u = await getArpUsage(atomOf('github.com/anthropics/skills?skill=pdf'), async () => LINES)
      expect(u).toMatchObject({ source: 'arp', worked: 2, failed: 0 })
      expect(Number.isNaN(Date.parse(u!.readAt))).toBe(false)
      expect(currentFreshness()).toMatchObject({ complete: true, dataAgeSeconds: 0 })
    })
  })

  it('no atom, no read: nothing can point at an atom that does not exist', () => {
    expect(arpUsageWithoutAtom(Date.parse(AT))).toEqual({ source: 'arp', worked: 0, failed: 0, topReason: null, readAt: AT })
  })
})

describe('on the item\'s card: a separate line, never part of the people', () => {
  const card = readFileSync('src/components/check/CheckResultCard.tsx', 'utf8')
  const copy = readFileSync('src/lib/people-copy.ts', 'utf8')

  it('the line reads "Reports from agents: none yet." with "Source: ARP" as the link, and the line says a failed read is not a zero', async () => {
    const { ARP_REPORT_LABEL, ARP_REPORT_SOURCE, ARP_REPORT_UNREAD, ARP_REPORT_NOTHING, ARP_REPORT_NOTE, arpReportLine, arpReportSentence } = await import('../people-copy')
    const { ARP_URL } = await import('../arp-usage')
    expect(ARP_REPORT_LABEL).toBe('Reports from agents')
    expect(ARP_REPORT_SOURCE).toBe('Source: ARP')
    // Etap 14g, the owner's words, wherever the line appears (the card and /gate draw the same sentence).
    expect(arpReportSentence({ worked: 0, failed: 0, topReason: null })).toBe('Reports from agents: none yet.')
    expect(arpReportSentence({ worked: 5, failed: 2, topReason: 'missing-key' })).toBe('Reports from agents: 5 worked · 2 failed · most common reason: missing-key.')
    expect(arpReportSentence(null)).toBe('Reports from agents: couldn’t read right now.')
    const gate = readFileSync('src/components/gate/GateLive.tsx', 'utf8')
    for (const src of [card, gate]) {
      expect(src).toMatch(/\{arpReportSentence\((answer\.)?usage\)\}<\/span>\{' '\}\s*<a href=\{ARP_URL\}[^>]*>\s*\{ARP_REPORT_SOURCE\}\s*<\/a>/)
      expect(src).not.toMatch(/Agents report/)
    }
    expect(ARP_URL).toBe('https://arp.intuition.box')
    expect(arpReportLine({ worked: 5, failed: 2, topReason: 'missing-key' })).toBe('5 worked · 2 failed · most common reason: missing-key')
    expect(arpReportLine({ worked: 2, failed: 0, topReason: null })).toBe('2 worked · 0 failed')
    expect(arpReportLine({ worked: 0, failed: 0, topReason: null })).toBe(ARP_REPORT_NOTHING)
    expect(ARP_REPORT_UNREAD).toMatch(/couldn’t read/)
    expect(ARP_REPORT_NOTE).toMatch(/does not count as people/)
    expect(card).toContain('<a href={ARP_URL}')
    expect(copy).toContain("export const ARP_REPORT_LABEL = 'Reports from agents'")
  })

  it('the card draws it only for an item, and only when the page handed a read (or its failure) over', () => {
    expect(card).toContain('{item && usage !== undefined && (')
    // The people line, the seals and the chip are drawn from the card's own people, never from `usage`.
    const people = card.slice(card.indexOf('{silent ? ('), card.indexOf('{item && usage !== undefined'))
    expect(people).not.toMatch(/usage/)
    const page = readFileSync('src/app/check/[id]/page.tsx', 'utf8')
    expect(page).toContain("const isItem = typeof card !== 'string' && card.origin === 'item'")
    expect(page).toContain('usage={usage}')
  })

  it('the tier and the people count never import the reader', () => {
    for (const f of ['agent-tier.ts', 'agent-profile.ts', 'attestation-reader.ts', 'check-agent.ts', 'north-star.ts', 'item-tiles.ts', 'items-list.ts']) {
      expect(readFileSync(`src/lib/${f}`, 'utf8'), f).not.toMatch(/arp-usage/)
    }
    // The pure gate decision sees the type only: no value of the reader can reach a decision.
    const gate = readFileSync('src/lib/trust-gate.ts', 'utf8')
    expect(gate.match(/arp-usage/g)).toHaveLength(1)
    expect(gate).toContain("import type { ArpUsage } from './arp-usage'")
  })
})
