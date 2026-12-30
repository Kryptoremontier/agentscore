/**
 * Etap 10b commit 5 — words for items: "Used it?" · "Trust: it worked for me" · "I've used this
 * myself." · the not-affiliated line. A badge with nobody behind it invites and never says
 * "0 people". "Rewards of being early" stays in the person's own dialog. All of it is written in
 * people-copy.ts.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as copy from '../people-copy'
import { badgeSvg, badgeLabel, badgeMessage, badgePath, badgeSnippets, BADGE_CACHE_OK, BADGE_CACHE_GREY } from '../badge'
import { itemCardOf, type CheckCard, type CheckResolution } from '../check-agent'
import { itemOfAddress } from '../item-address'
import { CANONICAL_DOMAINS_REGISTRY } from '../canonical-domains'
import type { AttestedEntry } from '../attestation-reader'
import { BuilderDoor } from '../../components/check/BuilderDoor'
import { SITE_URL } from '../site'

const SRC = path.join(__dirname, '..', '..')
const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
const ARP = itemOfAddress('github.com/intuition-box/ARP')
const SERVERS = itemOfAddress('github.com/modelcontextprotocol/servers')
const AGE = { dataAgeSeconds: 0, dataReadAt: '2026-12-06T12:00:00.000Z' }
const OLD = Date.UTC(2026, 10, 1)
const entry = (id: string, wallets: string[]): AttestedEntry => ({
  agentId: id, agentName: id, domain: CANONICAL_DOMAINS_REGISTRY[0], distinctAttesters: wallets.length, attesters: wallets,
  attesterStakes: wallets.map((wallet) => ({ wallet, shares: 4n * 10n ** 16n, putInWei: 4n * 10n ** 16n, since: OLD })),
  totalStake: BigInt(wallets.length) * 4n * 10n ** 16n, opposeStake: 0n, againstStakes: [], distinctAgainst: 0, bothSides: [], positionCount: wallets.length, score: 10,
})

type Lookup = { resolution: CheckResolution; card: CheckCard | null; address: unknown }
const checkLookup = vi.fn<(raw: string) => Promise<Lookup>>()
vi.mock('../check-data', () => ({ checkLookup: (raw: string) => checkLookup(raw) }))
beforeEach(() => checkLookup.mockReset())

async function badge(id: string) {
  const { GET } = await import('@/app/badge/[id]/route')
  const res = await GET(new Request(`http://localhost/badge/${id}`), { params: { id } })
  const svg = await res.text()
  return { svg, label: svg.match(/aria-label="([^"]*)"/)![1], state: svg.match(/data-state="([^"]*)"/)![1], cache: res.headers.get('cache-control') }
}

describe('the words', () => {
  it('are these, written once in the copy', () => {
    expect(copy.ITEM_USED_IT).toBe('Used it?')
    expect(copy.ITEM_TRUST_MEANS).toBe('Trust: it worked for me')
    expect(copy.USED_IT_MYSELF).toBe('I’ve used this myself.')
    expect(copy.ITEM_NOT_AFFILIATED).toBe('AgentScore is not affiliated with this tool or its makers.')
    expect(copy.ITEMS_NOT_AFFILIATED).toBe('AgentScore is not affiliated with these tools or their makers.')
    expect(copy.BADGE_INVITE_LABEL).toBe('Used it? Say so on AgentScore')
    expect(copy.ITEM_NOBODY).toBe('Nobody has said anything about this yet.')
  })

  it('the item surfaces print the copy\'s constants, not words of their own', () => {
    const literal = /'(Used it\?|Trust: it worked|I.ve used this|AgentScore is not affiliated|Nobody has said)[^']*'/
    for (const f of ['components/check/CheckResultCard.tsx', 'components/check/BuilderDoor.tsx', 'components/items/ItemTiles.tsx', 'components/attest/AttestButton.tsx', 'app/check/page.tsx', 'app/agents/agents-client.tsx', 'lib/badge.ts', 'lib/badge-data.ts']) {
      expect(code(f), f).not.toMatch(literal)
    }
    // The tiles have no text of their own at all: every word between tags is an expression.
    expect(code('components/items/ItemTiles.tsx').replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/>\s*[A-Za-z][^<>{}]*</)
  })

  it('every item card carries the fixed not-affiliated line, "Used it?" and what Trust means — with or without an atom', () => {
    const card = code('components/check/CheckResultCard.tsx')
    expect(card).toMatch(/\{item && <span data-testid="not-affiliated">\{ITEM_NOT_AFFILIATED\} <\/span>\}/)
    // Etap 18: the question names the tool, over the two buttons, on a desktop and on a phone.
    for (const f of ['components/profile/AgentPeople.tsx', 'components/attest/AttestStickyBar.tsx']) expect(code(f), f).toMatch(/\{mapAsk\(agentName\)\}<\/p>\s*<AttestButton /)
    expect(copy.mapAsk('react')).toBe('Used react? Did it work?')
    // What Trust means, and since Etap 11 what Against means, sit under the two buttons the card asks for (`both`).
    const buttons = code('components/attest/AttestButton.tsx')
    expect(buttons).toMatch(/data-testid="item-trust-means">\{TRUST_MEANS\}/)
    expect(buttons).toMatch(/data-testid="against-means">\{AGAINST_MEANS\}/)
    expect(copy.TRUST_MEANS).toBe(copy.ITEM_TRUST_MEANS)
    expect(copy.AGAINST_MEANS).toBe('Against: it didn’t work for me')
    // Name and address only: the card draws no picture for an item.
    expect(card.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/<img|<Image|favicon|logo/i)
    // And both pages that draw an item card draw this one.
    expect(code('app/check/page.tsx')).toMatch(/<CheckResultCard\s+encoded=\{encodeForCache\(card\)\}/)
  })

  it('an item nobody has spoken about: its page has no "Nobody trusts this agent yet" block (the card says it, in a tool\'s words)', () => {
    expect(code('app/check/[id]/page.tsx')).toMatch(/events=\{story === null \|\| \(story\.status === 'ok' && story\.events\.length === 0\) \? null/)
  })

  it('the trust dialog: the checkbox is required, in the copy\'s words', () => {
    const dialog = code('components/attest/AttestButton.tsx')
    expect(dialog).toMatch(/<span>\{USED_IT_MYSELF\}<\/span>/)
    expect(dialog).toMatch(/disabled=\{!domain \|\| !stakeWei \|\| !usedIt \|\|/)
  })
})

describe('a badge with nobody behind it invites', () => {
  it('"Used it? Say so on AgentScore" — no zero, no tier, no age; its own colour; cached like a read answer', async () => {
    checkLookup.mockResolvedValue({ resolution: { status: 'found', id: ARP.atomId }, card: itemCardOf(ARP, [], true, AGE), address: null })
    const { svg, label, state, cache } = await badge(`${encodeURIComponent(ARP.address)}.svg`)
    expect(checkLookup).toHaveBeenCalledWith('github.com/intuition-box/ARP')
    expect(label).toBe('Used it? Say so on AgentScore')
    expect(state).toBe('invite')
    expect(svg).toContain('>AgentScore</text>')
    expect(svg).toContain('>Used it? Say so</text>')
    expect(svg).not.toMatch(/>[^<]*\b0\b[^<]*<\/text>|people|person|Unverified|as of/)
    expect(svg).not.toContain('fill="#6b7280"')
    expect(cache).toBe(BADGE_CACHE_OK)
    expect(badgeMessage({ kind: 'invite' })).toBe(copy.BADGE_INVITE)
    expect(badgeLabel({ kind: 'invite' })).toBe(copy.BADGE_INVITE_LABEL)
    expect(badgeSvg({ kind: 'invite' })).not.toMatch(/<script|href=|url\(http/i)
  })

  it('an address with no atom yet: the same invitation (nothing is "not found" about a real address)', async () => {
    checkLookup.mockResolvedValue({
      resolution: { status: 'not-found', query: { kind: 'name', name: SERVERS.address } }, card: null,
      address: { status: 'no-atom', card: itemCardOf(SERVERS, [], false, AGE), checked: true },
    })
    expect((await badge(`${encodeURIComponent(SERVERS.address)}.svg`)).label).toBe('Used it? Say so on AgentScore')
  })

  it('from the first person on: the tier, the count and the read\'s time, as for any agent', async () => {
    checkLookup.mockResolvedValue({ resolution: { status: 'found', id: ARP.atomId }, card: itemCardOf(ARP, [entry(ARP.atomId, ['0xA1', '0xB2'])], true, AGE), address: null })
    expect((await badge(`${ARP.atomId}.svg`)).label).toBe('AgentScore · Established · 2 people trust it · as of 2026-12-06 12:00 UTC')
  })

  it('a typo is "not found"; a host that could not be asked, or a failed read, is "unknown" — neither invites', async () => {
    const notFound = { status: 'not-found' as const, query: { kind: 'name' as const, name: 'x' } }
    checkLookup.mockResolvedValue({ resolution: notFound, card: null, address: { status: 'missing', address: 'npmjs.com/package/nope', kind: 'npm', host: 'npm' } })
    expect(await badge('npmjs.com%2Fpackage%2Fnope.svg')).toMatchObject({ label: 'AgentScore · not found', cache: BADGE_CACHE_GREY })
    checkLookup.mockResolvedValue({ resolution: notFound, card: null, address: { status: 'unusable', input: 'github.com/acme', reason: 'github-not-a-repo' } })
    expect((await badge('github.com%2Facme.svg')).label).toBe('AgentScore · not found')
    checkLookup.mockResolvedValue({ resolution: notFound, card: null, address: { status: 'unchecked', address: 'github.com/a/b', kind: 'github-repo', host: 'github' } })
    expect((await badge('github.com%2Fa%2Fb.svg')).label).toBe('AgentScore · unknown')
    // Who trusts it could not be read: unknown, never an invitation that says "nobody".
    checkLookup.mockResolvedValue({ resolution: { status: 'found', id: ARP.atomId }, card: itemCardOf(ARP, null, true, AGE), address: null })
    expect((await badge(`${ARP.atomId}.svg`)).label).toBe('AgentScore · unknown')
  })

  it('an agent nobody trusts gets the invitation too: one rule for every badge', async () => {
    const agent: CheckCard = { ...itemCardOf(ARP, [], true, AGE), name: 'OPEN CLAW', origin: 'agentscore', item: undefined }
    checkLookup.mockResolvedValue({ resolution: { status: 'found', id: agent.id }, card: agent, address: null })
    expect((await badge(`${agent.id}.svg`)).label).toBe('Used it? Say so on AgentScore')
  })
})

describe('the builder block of an item', () => {
  const door = (people: number | null) => renderToStaticMarkup(createElement(BuilderDoor, { id: SERVERS.atomId, name: SERVERS.address, people, initialSlug: 'ai-coding', address: SERVERS.address }))

  it('the badge and its snippets are by address: they work before the atom exists', () => {
    expect(badgePath(SERVERS.address)).toBe('/badge/github.com%2Fmodelcontextprotocol%2Fservers.svg')
    const { markdown, html } = badgeSnippets(SITE_URL, SERVERS.atomId, SERVERS.address)
    expect(markdown).toBe(`[![AgentScore](${SITE_URL}/badge/github.com%2Fmodelcontextprotocol%2Fservers.svg)](${SITE_URL}/check?q=github.com/modelcontextprotocol/servers)`)
    expect(html).toContain(`href="${SITE_URL}/check?q=github.com/modelcontextprotocol/servers"`)
    const block = door(0)
    expect(block).toContain('data-testid="badge-snippets"')
    expect(block).toContain('src="/badge/github.com%2Fmodelcontextprotocol%2Fservers.svg"')
    expect(block).toContain(`alt="${copy.ITEM_BADGE_ALT}"`)
    // An agent's snippets are unchanged.
    expect(badgeSnippets(SITE_URL, ARP.atomId).markdown).toBe(`[![AgentScore](${SITE_URL}/badge/${ARP.atomId}.svg)](${SITE_URL}/check/${ARP.atomId})`)
  })

  it('at zero the note says the badge asks instead of showing a number; with people it does not', () => {
    expect(door(0)).toContain(copy.BADGE_NOTE_INVITE)
    expect(door(2)).not.toContain(copy.BADGE_NOTE_INVITE)
    expect(code('app/check/page.tsx')).not.toMatch(/badge=\{false\}/)
  })
})

describe('"Rewards of being early" is in the person\'s own dialog only', () => {
  it('never on an item\'s card, tile, badge or builder block', () => {
    const early = /EARLY_RULE|EARLY_RIGHT_AWAY|EARLY_AFTER_OTHERS|youdBeNth|EarlyTrustLines|rewardsOfBeingEarly|being early/i
    for (const f of ['components/check/CheckResultCard.tsx', 'components/check/BuilderDoor.tsx', 'components/check/CheckShare.tsx', 'components/items/ItemTiles.tsx', 'app/check/page.tsx', 'app/check/[id]/page.tsx', 'app/badge/[id]/route.ts', 'lib/badge.ts', 'lib/badge-data.ts', 'lib/item-tiles.ts', 'lib/items-list.ts', 'lib/seed-items.ts', 'lib/item-data.ts']) {
      expect(code(f), f).not.toMatch(early)
    }
    const block = renderToStaticMarkup(createElement(BuilderDoor, { id: ARP.atomId, name: ARP.address, people: 0, initialSlug: null, address: ARP.address }))
    expect(block).not.toMatch(/early/i)
    for (const state of [{ kind: 'invite' as const }, { kind: 'ok' as const, tier: 'trusted' as const, people: 2, readAt: AGE.dataReadAt }]) {
      expect(badgeSvg(state)).not.toMatch(/early/i)
    }
    // The one place that draws it is the trust dialog's own view.
    expect(code('components/attest/EarlyTrust.tsx')).toMatch(/EARLY_RULE/)
  })

  it('none of the item words is one of the words on no agent screen', () => {
    const words = [copy.ITEM_USED_IT, copy.ITEM_TRUST_MEANS, copy.USED_IT_MYSELF, copy.ITEM_NOT_AFFILIATED, copy.ITEMS_NOT_AFFILIATED, copy.BADGE_INVITE, copy.BADGE_INVITE_LABEL, copy.BADGE_NOTE_INVITE, copy.TOOLS_NOTE, copy.toolsHeading(3), copy.agentsTrustedHeading(3), copy.agentsUntrustedHeading(3), copy.ITEM_NOBODY, copy.ITEM_NOBODY_NOTE]
    for (const text of words) for (const w of copy.WORDS_NOT_ON_AGENT_SCREENS) expect(text.toLowerCase(), text).not.toMatch(new RegExp(`\\b${w.toLowerCase()}`))
    for (const text of words) expect(text, text).not.toMatch(/vouch|attest|\barea\b/i)
  })
})
