/**
 * Etap 5a commit 4 — the attested row and the profile header at 390 px. Source guards (no DOM in
 * vitest); the harness measures the rendered page at 390 px: no text overlaps inside ATTESTED, no
 * domain name cut, nothing past the viewport, no sideways scroll (tests/e2e/screenshots.spec.ts
 * peopleTextNoOverlap / profileFitsPhone / modalFitsPhone), and the modal's title clears the
 * header at normal scroll (modalTitleClearsHeader).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const read = (f: string) => readFileSync(path.join(__dirname, '..', '..', f), 'utf8')

describe('the People block on a phone (Etap 12f: it replaced the attested row)', () => {
  const block = read('components/trust/PeopleBlock.tsx')

  it('a trust context\'s name wraps (never truncated), and its line icon never shrinks into the text', () => {
    expect(block).toMatch(/<ContextIcon label=\{group\.label\} className="w-4 h-4 mt-0\.5 flex-shrink-0 text-accent" \/>/)
    expect(block).toMatch(/<span className="break-words" data-testid="people-context">\{group\.label\}<\/span>/)
    expect(block).not.toMatch(/className="[^"]*\btruncate\b/)
  })

  it('a person\'s line wraps as a sentence: name · side · day, nothing cut', () => {
    expect(block).toMatch(/<li className="text-sm leading-6 text-\[#B5BDC6\] break-words" data-testid="side-person"/)
  })

  it('no emoji as an icon: the trust contexts\' line icons only', () => {
    expect(block).not.toMatch(/\.emoji\b/)
  })
})

describe('the profile header on a phone', () => {
  it('the name block can shrink and wrap (a long name + the tier chip pushed OPEN CLAW\'s page to 577 px)', () => {
    const header = read('components/agents/AgentHeader.tsx')
    expect(header).toMatch(/<div className="min-w-0 flex-1">\s*<div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2">/)
    // Etap 6b: the display rhythm on the h1 (font-extrabold tracking-display leading-display) — still wraps.
    expect(header).toMatch(/<h1 className="text-2xl sm:text-3xl break-words min-w-0 font-extrabold tracking-display leading-display">/)
  })
})

describe('the harness: full-height modal PNGs are not covered by fixed chrome', () => {
  it('unfixModal hides fixed/sticky elements outside the modal and their descendants (transitions off) and restores them before the checks', () => {
    const spec = readFileSync(path.join(__dirname, '../../../tests/e2e/screenshots.spec.ts'), 'utf8')
    expect(spec).toContain("'[data-shot-hidden], [data-shot-hidden] * { visibility: hidden !important; transition: none !important; }'")
    expect(spec).toMatch(/__restoreShotChrome\?\.\(\)\)\n/)
    expect(spec).toMatch(/check: modalTitleClearsHeader/)
    expect(spec).toMatch(/await profileFitsPhone\(page, project\)/)
    expect(spec).toMatch(/await peopleTextNoOverlap\(modal\)/)
  })
})
