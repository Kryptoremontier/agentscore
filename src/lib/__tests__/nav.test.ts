/**
 * The nav. Etap 12, one product (plan §8), and The map (Etap 16, run 1d): "Start": Check before you use ·
 * The map · Trust what you use · For developers; "More": Trust contexts; "Admin" for the admin wallet. The phone: the first three as
 * bottom tabs, plus a "More" sheet with For developers and the same list. The footer group keeps How it works, Trust
 * contexts and one "Archive" link to every frozen section. No route returns 404: /skills, /register
 * and /leaderboard redirect, the other frozen routes still work.
 */
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  PRIMARY_NAV, PHONE_TABS, phoneMoreFor, MORE_NAV, ADMIN_NAV, START_LABEL, MORE_LABEL, MORE_OPEN_KEY, FOOTER_MORE, FOOTER_MORE_HEADING, HOW_IT_WORKS_HREF,
  ARCHIVE_HREF, isNavActive, isItemActive, moreNavFor, isUnderMore, readMoreOpen, writeMoreOpen,
} from '../../components/layout/nav-items'
import { ARCHIVE_SECTIONS, ARCHIVE_TITLE, WORDS_NOT_ON_AGENT_SCREENS } from '../people-copy'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextConfig = require('../../../next.config.js') as { redirects: () => Promise<Array<{ source: string; destination: string; permanent: boolean; missing?: Array<{ type: string; key: string }> }>> }
import { Footer, FOOTER_COLUMNS } from '../../components/layout/Footer'

const SRC = path.join(__dirname, '..', '..')
const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

describe('the nav model', () => {
  it('"Start": four places, in order: Check before you use · The map · Trust what you use · For developers', () => {
    expect(START_LABEL).toBe('Start')
    expect(PRIMARY_NAV.map((i) => [i.label, i.href])).toEqual([
      ['Check before you use', '/check'], ['The map', '/map'], ['Trust what you use', '/agents'], ['For developers', '/docs'],
    ])
  })

  it('"More": Trust contexts, How it works, and You with a wallet connected (Etap 14); none is in Start', () => {
    expect(MORE_LABEL).toBe('More')
    expect(MORE_NAV.map((i) => i.label)).toEqual(['Trust contexts', 'How it works', 'You'])
    expect(moreNavFor(false).map((i) => i.label)).toEqual(['Trust contexts', 'How it works'])
    expect(moreNavFor(true).map((i) => [i.label, i.href])).toEqual([['Trust contexts', '/domains'], ['How it works', '/how'], ['You', '/profile']])
    // "You" is the connected wallet's page, not every person's record under it.
    const you = MORE_NAV.find((i) => i.label === 'You')!
    expect(isItemActive(you, '/profile')).toBe(true)
    expect(isItemActive(you, '/profile/0x139219107C1eBE569f543C581b3B807Cf6740006')).toBe(false)
    expect(MORE_NAV.find((i) => i.label === 'Trust contexts')?.href).toBe('/domains')
    expect(new Set(MORE_NAV.map((i) => i.href)).size).toBe(MORE_NAV.length)
    expect(MORE_NAV.filter((i) => PRIMARY_NAV.some((p) => p.href === i.href))).toEqual([])
  })

  it('"Admin": predicates, bug reports, fees and setup', () => {
    expect(ADMIN_NAV.map((i) => [i.label, i.href])).toEqual([
      ['Predicates', '/admin/predicates'], ['Bug Reports', '/admin/feedback'], ['Fees', '/admin/fees'], ['Setup', '/admin/setup'],
    ])
    const pageOf = (h: string) => path.join(SRC, 'app', h, 'page.tsx')
    expect(ADMIN_NAV.filter((i) => !existsSync(pageOf(i.href)))).toEqual([])
  })

  it('More opens on its own pages (so the page is visible), not on the three, the landing or a frozen page', () => {
    expect(isUnderMore('/domains')).toBe(true)
    expect(isUnderMore('/explore/intuforge/abc')).toBe(false)
    expect(isUnderMore('/claims')).toBe(false)
    expect(isUnderMore('/agents')).toBe(false)
    expect(isUnderMore('/')).toBe(false)
  })

  it('remembered per viewer: read and written in this browser, never throwing', () => {
    const box = new Map<string, string>()
    const storage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v) } }
    expect(readMoreOpen(storage)).toBeNull()
    writeMoreOpen(storage, true)
    expect(box.get(MORE_OPEN_KEY)).toBe('1')
    expect(readMoreOpen(storage)).toBe(true)
    writeMoreOpen(storage, false)
    expect(readMoreOpen(storage)).toBe(false)
    const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(readMoreOpen(blocked)).toBeNull()
    expect(() => writeMoreOpen(blocked, true)).not.toThrow()
    expect(readMoreOpen(null)).toBeNull()
  })

  it('"More from AgentScore": Trust contexts and one "Archive" link; no frozen section', () => {
    expect(FOOTER_MORE_HEADING).toBe('More from AgentScore')
    expect(FOOTER_MORE.map((i) => [i.label, i.href])).toEqual([
      ['Trust contexts', '/domains'], [ARCHIVE_TITLE, ARCHIVE_HREF],
    ])
    expect(ARCHIVE_HREF).toBe('/archive')
    // How it works is in the footer once: under Start (2026-12-30).
    expect(FOOTER_COLUMNS.flatMap((c) => c.items.map((i): string => i.href)).filter((href) => href === HOW_IT_WORKS_HREF)).toHaveLength(1)
  })

  const FROZEN = ['/skills', '/claims', '/explore/intuforge', '/evaluators', '/leaderboard', '/register', '/register?tab=skill', '/claims?create=true']

  it('the frozen sections left the menu and the footer group', () => {
    const linked = new Set([...PRIMARY_NAV, ...MORE_NAV, ...FOOTER_MORE].map((i) => i.href))
    expect(FROZEN.filter((h) => linked.has(h))).toEqual([])
  })

  it('no route returns 404: every page the old menu linked is still linked, or listed on /archive, or redirected', async () => {
    const redirects = await nextConfig.redirects()
    const redirected = new Map(redirects.map((r) => [r.source, r]))
    const linked = new Set([...PRIMARY_NAV, ...MORE_NAV, ...FOOTER_MORE, ...ARCHIVE_SECTIONS].map((i) => i.href))
    const OLD = ['/agents', HOW_IT_WORKS_HREF, '/skills', '/domains', '/claims', '/explore/intuforge', '/evaluators', '/leaderboard', '/docs', '/register', '/register?tab=skill', '/claims?create=true', '/check']
    expect(OLD.filter((h) => !linked.has(h) && !redirected.has(h.split('?')[0]))).toEqual([])
    // The three redirects the brief names, temporary (the owner may keep today's menu).
    expect(redirects.map((r) => [r.source, r.destination, r.permanent])).toEqual([
      ['/skills', '/agents?kind=skill', false], ['/register', '/check', false], ['/leaderboard', '/agents', false],
    ])
    // A skill position opens at /skills?open=<id> (My Profile): that one is not redirected, so it stays redeemable.
    expect(redirected.get('/skills')?.missing).toEqual([{ type: 'query', key: 'open' }])
    expect(code('components/profile/PnLTab.tsx')).toMatch(/\/skills\?open=\$\{encodeURIComponent\(pos\.vaultTermId\)\}/)
    // Every redirect lands on a page that exists; every route that is not redirected still has its page.
    const pageOf = (h: string) => path.join(SRC, 'app', h === '/' ? '' : h, 'page.tsx')
    for (const r of redirects) expect(existsSync(pageOf(r.destination.split('?')[0])), r.destination).toBe(true)
    for (const h of ['/claims', '/evaluators', '/explore/intuforge', '/skills']) expect(existsSync(pageOf(h)), h).toBe(true)
    expect(code('components/layout/Sidebar.tsx')).toMatch(/href="\/profile"/)
    expect(code('components/wallet/WalletButton.tsx')).toMatch(/href="\/profile"/) // the phone's way to My Profile: the top bar
  })

  it('the Archive page lists every frozen section, one line and one link each', () => {
    const names = ARCHIVE_SECTIONS.map((s) => s.name)
    expect(names).toEqual(['Skills', 'Declared topics', 'Claims', 'Create claim', 'Evaluators', 'Leaderboard', 'IntuForge', 'Older documentation', 'Register an agent or a skill'])
    for (const s of ARCHIVE_SECTIONS) {
      expect(s.line.length, s.name).toBeGreaterThan(0)
      expect(s.href.startsWith('/'), s.name).toBe(true)
      for (const w of WORDS_NOT_ON_AGENT_SCREENS) expect(`${s.line} ${s.link}`.toLowerCase(), `${s.name}: ${w}`).not.toContain(w.toLowerCase())
    }
    const page = code('app/archive/page.tsx')
    expect(page).toMatch(/ARCHIVE_SECTIONS\.map/)
    expect(page).toMatch(/data-testid="archive-section"/)
  })

  it('every link points at a page that exists', () => {
    const hrefs = [...PRIMARY_NAV, ...MORE_NAV, ...FOOTER_MORE, ...ARCHIVE_SECTIONS].map((i) => i.href.split(/[?#]/)[0] || '/')
    const pageOf = (h: string) => path.join(SRC, 'app', h === '/' ? '' : h, 'page.tsx')
    expect(hrefs.filter((h) => !existsSync(pageOf(h)))).toEqual([])
    expect(code('components/landing/HowItWorks.tsx')).toMatch(/id="how-it-works"/)
  })

  it('active: the page itself and its sub-pages', () => {
    expect(isNavActive('/agents', '/agents')).toBe(true)
    expect(isNavActive('/agents', '/agents/0xabc')).toBe(true)
    expect(isNavActive('/agents', '/agentsfoo')).toBe(false)
    // Etap 14 Run B: How it works is its own page, /how (it was the landing's section).
    expect(HOW_IT_WORKS_HREF).toBe('/how')
    expect(isNavActive(HOW_IT_WORKS_HREF, '/how')).toBe(true)
    expect(isNavActive(HOW_IT_WORKS_HREF, '/')).toBe(false)
    expect(isNavActive(HOW_IT_WORKS_HREF, '/agents')).toBe(false)
    expect(isNavActive('/check', '/check/0xabc')).toBe(true)
    expect(isNavActive('/docs', '/domains')).toBe(false)
  })
})

describe('the surfaces render it', () => {
  it('top bar: logo, search, wallet — no Create Claim, no Register', () => {
    const bar = code('components/layout/Navbar.tsx')
    expect(bar).not.toMatch(/Create Claim|RegisterDropdown|href="\/register|claims\?create/)
    expect(bar).toMatch(/<WalletButton \/>/)
  })
  it('sidebar: Start (the three), More (collapsible, remembered), Admin (gated)', () => {
    const side = code('components/layout/Sidebar.tsx')
    expect(side).toMatch(/<GroupLabel label=\{START_LABEL\} first \/>\s*\{PRIMARY_NAV\.map/)
    expect(side).toMatch(/aria-expanded=\{moreOpen\}/)
    expect(side).toMatch(/\{moreOpen && \([\s\S]*moreNavFor\(mounted && !!address\)\.map/)
    expect(side).toMatch(/readMoreOpen\(viewerStorage\(\)\)/)
    expect(side).toMatch(/writeMoreOpen\(viewerStorage\(\), !open\)/)
    expect(side).toMatch(/\{isAdmin && \([\s\S]*ADMIN_NAV\.map/)
    expect(side).toMatch(/const isAdmin = mounted && isAdminWallet\(address\)/)
    // Order on screen: Start, then More, then Admin.
    expect(side.indexOf('PRIMARY_NAV.map')).toBeLessThan(side.indexOf('moreNavFor('))
    expect(side.indexOf('moreNavFor(')).toBeLessThan(side.indexOf('ADMIN_NAV.map'))
  })
  it('phone: the three tabs plus "More", a sheet with For developers and the same list (Admin only for the admin wallet)', () => {
    const mobile = code('components/layout/MobileNav.tsx')
    expect(mobile).toMatch(/grid grid-cols-4 h-\[var\(--bottom-nav-row\)\]/)
    expect(mobile).toMatch(/\{PHONE_TABS\.map\(tab => \{/)
    expect(mobile).toMatch(/data-testid="bottom-nav-more"/)
    expect(mobile).toMatch(/\{ label: MORE_LABEL, items: phoneMoreFor\(mounted && !!address\) \}/)
    expect(mobile).toMatch(/\.\.\.\(isAdmin \? \[\{ label: ADMIN_LABEL, items: ADMIN_NAV \}\] : \[\]\)/)
    expect(mobile).toMatch(/const isAdmin = mounted && isAdminWallet\(address\)/)
  })
  it('footer: the group, on every page (the root layout), each link an <a>; Report a bug is there too', () => {
    const html = renderToStaticMarkup(createElement(Footer))
    expect(html).toContain('data-testid="footer-more"')
    expect(html).toContain(`>${FOOTER_MORE_HEADING}</h4>`)
    const group = html.slice(html.indexOf('data-testid="footer-more"'))
    for (const item of FOOTER_MORE) expect(group, item.label).toContain(`href="${item.href.replace(/&/g, '&amp;')}"`)
    for (const label of ['Skills', 'Claims', 'Evaluators', 'Leaderboard', 'IntuForge', 'Register a skill', 'Create claim']) expect(group).not.toContain(`>${label}</a>`)
    expect(group).toContain(`href="/archive">${ARCHIVE_TITLE}</a>`)
    expect(group).toContain('data-testid="report-bug"')
    // Its own stacking context under the page's: an open agent modal is never under the footer.
    expect(html).toMatch(/<footer class="[^"]*relative z-0 overflow-hidden"/)
    // The two older groups are still there.
    expect(html).toMatch(/>Build<\/h4>[\s\S]*>Connect<\/h4>/)
    expect(code('app/layout.tsx')).toMatch(/<Footer \/>/)
  })
})

/**
 * Etap 12b, the phone: one word per bottom tab, the end of every page above the nav, and no button
 * floating over the page.
 */
describe('the phone (Etap 12b)', () => {
  const mobile = code('components/layout/MobileNav.tsx')
  const css = readFileSync(path.join(SRC, 'app', 'globals.css'), 'utf8')

  it('the bottom tabs print one word each: Check · Map · Trust · More', () => {
    expect(PHONE_TABS.map((i) => i.shortLabel)).toEqual(['Check', 'Map', 'Trust'])
    expect(phoneMoreFor(false).map((i) => i.label)).toEqual(['For developers', 'Trust contexts', 'How it works'])
    expect(phoneMoreFor(true).map((i) => i.label)).toEqual(['For developers', 'Trust contexts', 'How it works', 'You'])
    expect(MORE_LABEL).toBe('More')
    for (const w of [...PHONE_TABS.map((i) => i.shortLabel ?? ''), MORE_LABEL]) expect(w, w).toMatch(/^\S+$/)
    expect(mobile).toMatch(/\{tab\.shortLabel \?\? tab\.label\}/)
    expect(mobile).toMatch(/whitespace-nowrap/)
  })

  it('the full name stays the tab\'s accessible name, and contains the word on screen', () => {
    expect(mobile).toMatch(/aria-label=\{tab\.label\}/)
    for (const i of PHONE_TABS) expect(i.label.toLowerCase(), i.label).toContain((i.shortLabel ?? '').toLowerCase())
  })

  it('the side menu keeps the full names', () => {
    const side = code('components/layout/Sidebar.tsx')
    expect(side).not.toMatch(/shortLabel/)
    expect(PRIMARY_NAV.map((i) => i.label)).toEqual(['Check before you use', 'The map', 'Trust what you use', 'For developers'])
  })

  it('the footer keeps the nav\'s whole height free under its last line, on the phone only', () => {
    expect(css).toMatch(/--bottom-nav-row: 4rem;/)
    expect(css).toMatch(/--bottom-nav-height: calc\(var\(--bottom-nav-row\) \+ 1px \+ env\(safe-area-inset-bottom, 0px\)\);/)
    // The nav is the row, a 1px top border and the safe-area inset: what the footer's padding adds up to.
    expect(mobile).toMatch(/borderTop: '1px solid/)
    expect(mobile).toMatch(/paddingBottom: 'env\(safe-area-inset-bottom\)'/)
    expect(mobile).toMatch(/className="fixed bottom-0 left-0 right-0 md:hidden z-40"/)
    const html = renderToStaticMarkup(createElement(Footer))
    // Etap 12f: plus the phone's Trust / Against bar while one is on the page (its height, published by the bar).
    expect(html).toMatch(/class="[^"]*pb-\[calc\(var\(--bottom-nav-height\)\+var\(--say-bar-height,0px\)\)\] md:pb-0[^"]*"/)
    // The last line is inside the padded block, after everything else in the footer.
    const last = html.indexOf('data-testid="footer-last-line"')
    expect(last).toBeGreaterThan(html.indexOf('pb-[calc(var(--bottom-nav-height)'))
    expect(html.slice(last)).not.toMatch(/<a /)
  })

  it('no button floats over the page: the "back to top" button is gone', () => {
    expect(existsSync(path.join(SRC, 'components', 'shared', 'ScrollToTop.tsx'))).toBe(false)
    expect(readFileSync(path.join(SRC, 'app', 'layout.tsx'), 'utf8')).not.toMatch(/ScrollToTop/)
  })
})
