/**
 * Etap 5a commit 2 — one way to vouch, and backing isn't called trust. Source guards (no DOM in
 * vitest); the harness counts the attest CTAs in the rendered DOM (tests/e2e/screenshots.spec.ts
 * oneAttestCta, on every modal and profile shot at both viewports).
 */
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { BACKING_IS_NOT_VOUCHING } from '../people-copy'

const SRC = path.join(__dirname, '..', '..')
const read = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
/** Code only — comments may name what was removed. */
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = path.join(dir, f)
  if (statSync(p).isDirectory()) return f === '__tests__' ? [] : files(p)
  return /\.(ts|tsx)$/.test(f) ? [p] : []
})

describe('backing is not called trust', () => {
  it('the profile\'s fake "Trust Agent" (a 2 s timeout that never staked) is gone; backing is "See backing" in its own block (Etap 12)', () => {
    expect(existsSync(path.join(SRC, 'components/trust/TrustButton.tsx'))).toBe(false)
    const profile = code('app/agents/[id]/page.tsx')
    expect(profile).not.toMatch(/Trust Agent|TrustButton|Buy \/ Sell/)
    expect(profile).toMatch(/<BackThisAgentSection>/)
    expect(profile).toMatch(/href=\{`\/agents\?open=\$\{agentId\}&back=1`\}/)
    expect(profile).toMatch(/\{SEE_BACKING\}/)
  })

  it('the profile block says what backing is; the modal draws the backing lines (Etap 12)', () => {
    expect(BACKING_IS_NOT_VOUCHING).toBe('Put tTRUST behind this agent. Capital on the agent itself. It never changes the tier.')
    expect(read('components/profile/BackThisAgentSection.tsx')).toMatch(/\{BACKING_EXPLAINER\}/)
    const modal = read('app/agents/agents-client.tsx')
    expect(modal).toMatch(/<BackingLines\s/)
    expect(modal).not.toMatch(/Backing is not (attesting|vouching)/) // the copy lives in lib/people-copy.ts only
    // The profile's link lands on the modal's backing lines.
    expect(modal).toMatch(/openBackOnSelect\.current = searchParams\.get\('back'\) === '1'/)
    expect(modal).toMatch(/data-testid="row-backing"/)
  })

  it('no "Bonding Curve Economics" promise ("your shares increase in value") renders anywhere', () => {
    const hits = files(SRC).filter((f) => /Bonding Curve Economics|shares increase in value|realize gains/.test(readFileSync(f, 'utf8')))
    expect(hits.map((f) => path.relative(SRC, f))).toEqual([])
  })
})

describe('one primary attest CTA per page', () => {
  it('the profile mounts no attest button of its own — only the Attested section (desktop) and the sticky bar (phone)', () => {
    const profile = code('app/agents/[id]/page.tsx')
    expect(profile).not.toMatch(/AttestButton|action=\{/)
    expect(profile.match(/<AttestStickyBar /g)).toHaveLength(1) // one card for both tiers (Etap 18)
  })

  it('each slot renders only at its viewport — never both in the DOM', () => {
    const bar = read('components/attest/AttestStickyBar.tsx')
    expect(bar).toMatch(/const desktop = useMediaQuery\(DESKTOP_QUERY\)\n\s*if \(desktop !== false\) return null/)
    // The desktop slot is under the people, the same pair on every card (Etap 18).
    const people = read('components/profile/AgentPeople.tsx')
    expect(people).toMatch(/if \(desktop !== true\) return null\n\s*return \(\n\s*<div[^>]*>\n\s*<p[^>]*>\{mapAsk\(agentName\)\}<\/p>\n\s*<AttestButton [^>]*label=\{ITEM_TRUST_CTA\} both /)
    // No CSS-only hiding of an attest CTA left (that keeps two in the DOM).
    for (const f of ['components/attest/AttestStickyBar.tsx', 'components/profile/AgentPeople.tsx', 'components/trust/PeopleBlock.tsx']) {
      expect(read(f), f).not.toMatch(/md:hidden|hidden md:/)
    }
  })

  it('the phone\'s bar (Etap 12f, 18): "Used react? Did it work?", then Trust and Against; an opaque ground, on the bottom nav', () => {
    const bar = read('components/attest/AttestStickyBar.tsx')
    expect(bar).toMatch(/\{mapAsk\(agentName\)\}/)
    expect(bar).toMatch(/<AttestButton [^>]*label=\{ITEM_TRUST_CTA\} both compact /)
    expect(bar).toMatch(/style=\{\{ bottom: 'var\(--bottom-nav-height\)', background: SAY_BAR_GROUND \}\}/)
    expect(bar).toMatch(/export const SAY_BAR_GROUND = '#[0-9A-Fa-f]{6}'/) // six hex digits: no alpha, nothing shows through
    expect(code('components/attest/AttestStickyBar.tsx')).not.toMatch(/rgba\(|backdrop-filter|backdropFilter|8B5CF6|139,92,246/)
    expect(bar).toMatch(/setProperty\('--say-bar-height'/)
  })
})
