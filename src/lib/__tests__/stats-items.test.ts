/**
 * Etap 10b commit 6 — /api/v1/stats gets `items` and `itemsWithPeople`. `items` = everything the
 * list holds (the listed agents, the seed list, the tool atoms people trust by address);
 * `itemsWithPeople` = the ones with at least one person who counts, or will once their position is
 * 7 days old. People, never money; one rule for an agent and a tool. Additions only.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { itemCountsWithAgents, tierCountsOf } from '../north-star'
import type { AgentsPagePayload, PagePart } from '../agents-page-types'
import type { ItemsRead } from '../item-tiles'
import type { AttestedEntry } from '../attestation-reader'
import type { AgentListAtom } from '../agent-list'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import { SEED_ENTRIES } from '../seed-items'
import { itemOfAddress } from '../item-address'
import { DUST_FLOOR_WEI } from '../agent-tier'

const SRC = path.join(__dirname, '..', '..')
const NOW = Date.UTC(2026, 11, 6)
const DAY = 86_400_000
const OLD = NOW - 30 * DAY
const WEI = 4n * 10n ** 16n
const id = (c: string) => `0x${c.repeat(64)}`
const LUDA = id('a'), DACKIE = id('b'), OPEN_CLAW = id('c')
const ARP = itemOfAddress('github.com/intuition-box/ARP')
const LEFT_PAD = itemOfAddress('npmjs.com/package/left-pad')

const entry = (subject: string, people: Array<[string, bigint, number]>): AttestedEntry => ({
  agentId: subject, agentName: subject, domain: CANONICAL_DOMAINS_REGISTRY[0], distinctAttesters: people.length, attesters: people.map(([w]) => w),
  attesterStakes: people.map(([wallet, wei, since]) => ({ wallet, shares: wei, putInWei: wei, since })),
  totalStake: people.reduce((a, [, w]) => a + w, 0n), opposeStake: 0n, againstStakes: [], distinctAgainst: 0, bothSides: [], positionCount: people.length, score: 10,
})
const ok = <T,>(value: T): PagePart<T> => ({ status: 'ok', value, dataReadAt: new Date(NOW).toISOString(), dataAgeSeconds: 0, complete: true, staleAfterSeconds: 165 })

function page(over: Partial<{ attestations: Record<string, AttestedEntry[]> | null; truncated: boolean | null; ids: string[] }> = {}): AgentsPagePayload {
  const ids = over.ids ?? [LUDA, DACKIE, OPEN_CLAW]
  return {
    agentScore: ok({
      rows: ids.map((term_id) => ({ term_id, label: term_id }) as unknown as AgentListAtom), junk: 0, fetched: ids.length, total: ids.length,
      truncated: over.truncated === undefined ? false : over.truncated,
      attestations: over.attestations === undefined ? {
        // Luda: one person who counts. Dackie: one person, 2 days old (waiting). OPEN CLAW: a dust amount only.
        [LUDA]: [entry(LUDA, [['0xA1', WEI, OLD]])],
        [DACKIE]: [entry(DACKIE, [['0xB2', WEI, NOW - 2 * DAY]])],
        [OPEN_CLAW]: [entry(OPEN_CLAW, [['0xC3', DUST_FLOOR_WEI - 1n, OLD]])],
      } : over.attestations,
    }),
    cohort: ok({ cards: [], total: 0, truncated: false }),
    cohortAttestations: ok({}),
  }
}

function items(attestations: Record<string, AttestedEntry[]> = {}, extra: ItemsRead['items'] = []): ItemsRead {
  return {
    items: [...SEED_ENTRIES.map((s) => ({ id: s.item.atomId, address: s.address, kind: s.item.kind, group: s.group, atom: false })), ...extra],
    attestations,
  }
}
const leftPad = { id: LEFT_PAD.atomId, address: LEFT_PAD.address, kind: LEFT_PAD.kind, group: null, atom: true }

describe('items and itemsWithPeople', () => {
  it('today\'s shape: the listed agents and the 45 seeds; two agents have a person who counts or will', () => {
    expect(itemCountsWithAgents(page(), items(), NOW)).toEqual({ items: 3 + 45, itemsWithPeople: 2, itemsEstablished: 0, itemsVerified: 0 })
  })

  it('a seeded tool and an unseeded one somebody trusted are counted like an agent: counted or waiting, not dust', () => {
    const read = items({
      [ARP.atomId]: [entry(ARP.atomId, [['0xD4', WEI, NOW - DAY]])],              // waiting out the 7 days
      [LEFT_PAD.atomId]: [entry(LEFT_PAD.atomId, [['0xE5', WEI, OLD], ['0xF6', WEI, OLD]])], // two people: still one item
      [SEED_ENTRIES[0].item.atomId]: [entry(SEED_ENTRIES[0].item.atomId, [['0xA7', DUST_FLOOR_WEI - 1n, OLD]])], // dust only
    }, [leftPad])
    expect(itemCountsWithAgents(page(), read, NOW)).toMatchObject({ items: 3 + 45 + 1, itemsWithPeople: 2 + 2 })
  })

  it('people, never money: a large amount from one wallet is one person, and an item is counted once', () => {
    const whale = items({ [ARP.atomId]: [entry(ARP.atomId, [['0xD4', 1000n * WEI, OLD]])] })
    expect(itemCountsWithAgents(page(), whale, NOW)?.itemsWithPeople).toBe(3)
  })

  it('an atom that is both a listed agent and a tool is one item', () => {
    const both = page({ ids: [LUDA, DACKIE, OPEN_CLAW, ARP.atomId], attestations: { [LUDA]: [], [DACKIE]: [], [OPEN_CLAW]: [], [ARP.atomId]: [entry(ARP.atomId, [['0xD4', WEI, OLD]])] } })
    expect(itemCountsWithAgents(both, items({ [ARP.atomId]: [entry(ARP.atomId, [['0xD4', WEI, OLD]])] }), NOW)).toMatchObject({ items: 4 + 44, itemsWithPeople: 1 })
  })

  it('half a list is not a count: any unread part → null, never 0 and never the half that was read', () => {
    expect(itemCountsWithAgents(page(), null, NOW)).toBeNull()
    expect(itemCountsWithAgents(null, items(), NOW)).toBeNull()
    expect(itemCountsWithAgents(page({ attestations: null }), items(), NOW)).toBeNull()
    expect(itemCountsWithAgents(page({ truncated: true }), items(), NOW)).toBeNull()
    expect(itemCountsWithAgents({ ...page(), cohortAttestations: { status: 'failed' } }, items(), NOW)).toBeNull()
  })

  it('the tier fields keep their meaning: listed agents only, whatever people say about a tool', () => {
    const before = tierCountsOf(page())
    expect(before).toEqual({ established: 0, verified: 0 })
    // Three people on a tool would make it Verified by the rule; the agents' counts do not move.
    const three: Array<[string, bigint, number]> = [['0x1', WEI, OLD], ['0x2', WEI, OLD], ['0x3', WEI, OLD]]
    expect(itemCountsWithAgents(page(), items({ [ARP.atomId]: [entry(ARP.atomId, three)] }), NOW)?.itemsWithPeople).toBe(3)
    expect(tierCountsOf(page())).toEqual(before)
  })
})

describe('wiring', () => {
  const src = readFileSync(path.join(SRC, 'lib/north-star.ts'), 'utf8')
  it('/stats reads the items under the tier cap; unread → both fields null with parts.items "failed"', () => {
    expect(src).toMatch(/within\(unknownOnFailure\('items', loadItems\(\)\), TIERS_READ_CAP_MS\)/)
    expect(src).toMatch(/items: itemCounts \? itemCounts\.items : null,/)
    expect(src).toMatch(/itemsWithPeople: itemCounts \? itemCounts\.itemsWithPeople : null,/)
    expect(src).toMatch(/items: status\(itemCounts !== null\),/)
    expect(src).toMatch(/if \(!itemCounts\) recordLiveRead\('item-counts', false\)/)
  })
  it('the machine surfaces describe the two fields; none of them imports the screen copy', () => {
    const llms = readFileSync(path.join(SRC, 'app/llms.txt/route.ts'), 'utf8')
    const mcp = readFileSync(path.join(SRC, 'app/api/mcp/[transport]/route.ts'), 'utf8')
    for (const text of [llms, mcp]) {
      expect(text).toMatch(/itemsWithPeople/)
      expect(text).not.toMatch(/people-copy/)
    }
    expect(src).not.toMatch(/people-copy/)
  })
  it('no against side yet (Etap 11): the stats carry no such field', () => {
    expect(src).not.toMatch(/peopleAgainst|itemsDisputed/)
  })
})
