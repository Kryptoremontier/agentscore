/**
 * Etap 9 commit 6 — two doors, honest emptiness.
 * 1. The hero: a second door under the buttons, "Built an agent? Get your trust link →", to /check
 *    in builder mode (the found card opens on its builder block).
 * 2. /agents: "People trust these (N)", then "Not trusted yet (M)" collapsed; the header's counts
 *    stay the full totals.
 * 3. Card and modal: Backing is under "Details" — no second headline number beside "N people trust it".
 * (§04's contexts are in landing-story.test.ts.)
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Hero } from '../../components/landing/Hero'
import { Footer } from '../../components/layout/Footer'
import { homeMapsOf } from '../map-home'
import { CheckBox } from '../../components/check/CheckBox'
import { BuilderDoor } from '../../components/check/BuilderDoor'
import { AgentDetails } from '../../components/profile/AgentDetails'
import { BUILDER_DOOR_HREF, BUILDER_ANCHOR } from '../../components/check/CheckShare'
import { trustSections } from '../agent-list'
import {
  LANDING_DOOR_BUILDER, LANDING_CTA_CHECK, HOW_TITLE, CHECK_BUILDER_NOTE, CHECK_BUILDER_REGISTER,
  agentsTrustedHeading, agentsUntrustedHeading, AGENTS_TRUSTED_NONE, DETAILS_HEADING,
} from '../people-copy'

// The hero's field to the map (Etap 16) asks for the router; there is none in a static render.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }))

const SRC = path.join(__dirname, '..', '..')
const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

describe('1 — the two builder doors: in the footer since 2026-12-30', () => {
  const hero = renderToStaticMarkup(createElement(Hero, { maps: homeMapsOf([]) }))
  const html = renderToStaticMarkup(createElement(Footer))
  const linkOf = (label: string) => html.match(new RegExp(`<a[^>]*href="([^"]*)"[^>]*>${label.replace(/\?/g, '\\?')}<`))
  it('"Built an agent? Get your trust link", after the two general ways in, to /check in builder mode', () => {
    expect(LANDING_DOOR_BUILDER).toBe('Built an agent? Get your trust link')
    expect(BUILDER_DOOR_HREF).toBe('/check?builder=1')
    expect(linkOf(LANDING_DOOR_BUILDER)![1]).toBe('/check?builder=1')
    const at = (text: string) => html.indexOf(text)
    expect(at(LANDING_CTA_CHECK)).toBeLessThan(at(HOW_TITLE))
    expect(at(HOW_TITLE)).toBeLessThan(at(LANDING_DOOR_BUILDER))
    // The first screen: the map's field is the primary button, one more under the map, and neither door.
    expect(hero.match(/class="btn-primary/g)).toHaveLength(1)
    expect(hero.match(/class="btn-secondary/g)).toHaveLength(1)
    expect(hero).not.toContain(LANDING_DOOR_BUILDER)
  })

  it('under it, one line for someone building an agent: "Make it ask first", to that block of /docs', async () => {
    const { LANDING_DOOR_ASK_FIRST } = await import('../people-copy')
    const { ASK_FIRST_HREF, ASK_FIRST_ANCHOR } = await import('../gate-docs')
    expect(LANDING_DOOR_ASK_FIRST).toBe('Building an agent? Make it ask first')
    expect(ASK_FIRST_HREF).toBe('/docs#ask-first')
    expect(linkOf(LANDING_DOOR_ASK_FIRST)![1]).toBe('/docs#ask-first')
    expect(hero).not.toContain(LANDING_DOOR_ASK_FIRST)
    expect(html.indexOf(LANDING_DOOR_BUILDER)).toBeLessThan(html.indexOf(LANDING_DOOR_ASK_FIRST))
    // /docs opens the API & MCP tab on that anchor and has the block it names.
    const docs = code('app/docs/page.tsx')
    expect(docs).toMatch(/if \(hash === ASK_FIRST_ANCHOR \|\| hash === GATE_ANSWER_ANCHOR \|\| hash === LIVE_GATE_ANCHOR\) \{ setActiveTab\('api'\); setScrollTo\(hash\) \}/)
    expect(docs).toMatch(/<div id=\{ASK_FIRST_ANCHOR\}[^>]*>Make your agent ask first<\/div>/)
    expect(ASK_FIRST_ANCHOR).toBe('ask-first')
  })

  it('/check in builder mode: says what to do, keeps the mode through the search, and offers registering', () => {
    const box = (builder: boolean) => renderToStaticMarkup(createElement(CheckBox, { q: '', builder }))
    expect(box(true)).toContain('<input type="hidden" name="builder" value="1"/>')
    expect(box(false)).not.toContain('name="builder"')
    const page = code('app/check/page.tsx')
    expect(page).toMatch(/const builder = searchParams\.builder !== undefined/)
    expect(page).toMatch(/\{builder && \(\s*<p[^>]*data-testid="check-builder-note">\s*\{CHECK_BUILDER_NOTE\}/)
    // Etap 12: /register sends to /check, so the note points at the box above, not at a link to itself.
    expect(page).toMatch(/\{CHECK_BUILDER_NOTE\} \{CHECK_BUILDER_REGISTER\}/)
    expect(page).not.toMatch(/href="\/register"/)
    expect(CHECK_BUILDER_NOTE).toBe('Find your agent. Its card has the trust link and a badge for your README.')
    expect(CHECK_BUILDER_REGISTER).toBe('Not listed yet? Type its address above: a GitHub repository, an npm or PyPI package.')
  })

  it('the found card opens on its builder block', () => {
    expect(BUILDER_ANCHOR).toBe('builder')
    expect(code('app/check/page.tsx')).toMatch(/redirect\(checkPermalink\(lookup\.resolution\.id\) \+ \(ask \? `\?for=\$\{ask\.slug\}` : ''\) \+ \(builder \? `#\$\{BUILDER_ANCHOR\}` : ''\)\)/)
    const door = renderToStaticMarkup(createElement(BuilderDoor, { id: '0x' + 'ab'.repeat(32), name: 'Luda', people: 2, initialSlug: 'social' }))
    // Etap 18: the row is the anchor, and a link that names it opens it (CardRow).
    expect(door).not.toContain('id="builder"')
    expect(code('components/check/CheckResultCard.tsx')).toMatch(/<CardRow title=\{CARD_ROW\.builder\} testId="row-builder" id=\{BUILDER_ANCHOR\}>/)
    const row = code('components/trust/CardRow.tsx')
    expect(row).toMatch(/window\.location\.hash !== `#\$\{id\}`\) return\s*el\.open = true\s*el\.scrollIntoView/)
  })
})

describe('2 — /agents in two sections', () => {
  const row = (name: string, people: number | null) => ({ name, vouch: people === null ? null : { people, stakeWei: 0n } })

  it('who people trust, then the rest — each in the order it came in', () => {
    const sorted = [row('Luda', 2), row('Dackie', 1), row('Open Claw', 0), row('Talaria', 0)]
    const s = trustSections(sorted)!
    expect(s.trusted.map((r) => r.name)).toEqual(['Luda', 'Dackie'])
    expect(s.untrusted.map((r) => r.name)).toEqual(['Open Claw', 'Talaria'])
    expect(s.trusted.length + s.untrusted.length).toBe(sorted.length) // nothing dropped
  })

  it('a row whose trust was not read is neither: the list stays one list (no "Not trusted yet" claim)', () => {
    expect(trustSections([row('Luda', 2), row('Unread', null)])).toBeNull()
    expect(trustSections([])).toEqual({ trusted: [], untrusted: [] })
  })

  it('the headings carry the counts', () => {
    // Etap 10b: three sections — whatever somebody has spoken about, the tools people use, the registry.
    expect(agentsTrustedHeading(3)).toBe('People have spoken (3)')
    expect(agentsUntrustedHeading(269)).toBe('Registry agents: nobody has spoken yet (269)')
    expect(AGENTS_TRUSTED_NONE).toBe('Nobody has spoken in this view yet. Open one below and be the first.')
  })

  const client = code('app/agents/agents-client.tsx')
  it('the page: trusted first, the rest collapsed until asked for — or until someone searches or filters', () => {
    expect(client).toMatch(/const sections = trustSections\(sorted\)/)
    expect(client).toMatch(/const \[untrustedShown, setUntrustedShown\] = useState<boolean \| null>\(null\)/)
    expect(client).toMatch(/const untrustedOpen = untrustedShown \?\? \(searchTerm\.trim\(\) !== '' \|\| qualityFilter !== 'all'\)/)
    expect(client).toMatch(/data-testid="agents-trusted"[\s\S]*agentsTrustedHeading\(sections\.trusted\.length \+ itemGroups\.spoken\.length\)[\s\S]*renderRows\(sections\.trusted\)/)
    expect(client).toMatch(/data-testid="agents-untrusted"[\s\S]*aria-expanded=\{untrustedOpen\}[\s\S]*agentsUntrustedHeading\(sections\.untrusted\.length\)/)
    expect(client).toMatch(/\{untrustedOpen && \(\s*<div id="agents-untrusted-rows">\s*\{renderRows\(sections\.untrusted\.slice\(0, shownCount\)\)\}/)
    // The trusted section before the untrusted one.
    expect(client.indexOf('data-testid="agents-trusted"')).toBeLessThan(client.indexOf('data-testid="agents-untrusted"'))
  })

  it('the header\'s counts stay the full totals: the results line and the tabs never read the sections', () => {
    expect(client).toMatch(/agentResultsLine\(sorted\.length, listRows\.sourceCount\)/)
    const status = client.slice(client.indexOf('data-testid="agents-status"') - 1500, client.indexOf('data-testid="agents-status"') + 1500)
    expect(status).not.toMatch(/sections\.|trustSections/)
    expect(client.match(/sections\.(trusted|untrusted)\.length/g)!.length).toBeGreaterThan(3)
    expect(code('lib/agent-list.ts')).toMatch(/if \(sorted\.some\(\(e\) => !e\.vouch\)\) return null/)
  })
})

describe('3 — Backing under "Details"', () => {
  it('Details is closed by default; the backing score is inside it', () => {
    const closed = renderToStaticMarkup(createElement(AgentDetails, { termId: '0x1', backing: createElement('span', null, 'Backing score 58') }))
    expect(closed).toContain(DETAILS_HEADING)
    expect(closed).toContain('aria-expanded="false"')
    expect(closed).not.toContain('Backing score 58')
    expect(code('components/profile/AgentDetails.tsx')).toMatch(/\{\(?open[\s\S]*\{backing && \([\s\S]*data-testid="details-backing"[\s\S]*<AtomIdLine/)
  })

  it('the stat row (modal and profile) has no backing score beside the people boxes', () => {
    const row = code('components/profile/ProfileStatRow.tsx')
    expect(row).not.toMatch(/BackingScore|\{backing\}|backing\?:/)
    expect(row).toMatch(/data-testid="backers-line"/) // the muted sentence stays: who backs it, in words
    for (const f of ['app/agents/agents-client.tsx', 'app/agents/[id]/page.tsx']) expect(code(f)).not.toMatch(/<ProfileStatRow[^>]*backing=/)
  })

  it('the /check card: the header is the name alone; Backing is in a closed row', () => {
    const card = code('components/check/CheckResultCard.tsx')
    const header = card.slice(card.indexOf('data-testid="check-name"') - 400, card.indexOf('<CardRows'))
    expect(header).not.toMatch(/BackingScore|term="backing"/)
    expect(card).toMatch(/<CardRow [\s\S]*<BackingScore value=\{card\.backing\} tip=\{card\.backingTip\} \/><Explainer term="backing" \/>/)
    expect(card).not.toMatch(/startOpen/)
  })

  it('the /agents card: the header is name, tier and origin; Backing is in the Details row under the people line', () => {
    const client = code('app/agents/agents-client.tsx')
    const full = client.slice(client.indexOf('data-card="full"'), client.indexOf('── LIST VIEW') > 0 ? client.indexOf('── LIST VIEW') : undefined)
    const header = full.slice(0, full.indexOf('<CardAttesterLine'))
    expect(header).not.toMatch(/\{backing\}/)
    expect(full).toMatch(/data-testid="card-details">\s*<span[^>]*>\{DETAILS_HEADING\}<\/span>\s*\{backing\}/)
  })
})
