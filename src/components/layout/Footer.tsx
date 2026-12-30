/**
 * The footer (Etap 8b): the brand and one short line, then columns under mono headers — START (the
 * four ways in that stood under the home page's map, 2026-12-30), BUILD (Docs, GitHub, llms.txt, MCP) and CONNECT (X, Discord). The contracts and the testnet note
 * stay in the bottom bar. A server component: hover states are CSS; the only JavaScript is the
 * "Report a bug" button's modal.
 *
 * Etap 9, one job: a third group, MORE FROM AGENTSCORE — every page the nav's "More" used to
 * reach (components/layout/nav-items.ts FOOTER_MORE). The nav is three places; these stay one
 * scroll away on every page.
 *
 * CONNECT has no "Atlas thread" link: no URL for it exists in the repo, and a link is never
 * guessed. Discord is Intuition's server (its #ecosystem channel, as /docs says), labelled so.
 */

import Link from 'next/link'
import { ExternalLink } from 'lucide-react'
import { FOOTER_BRAND, HOW_TITLE, LANDING_CTA_CHECK, LANDING_DOOR_ASK_FIRST, LANDING_DOOR_BUILDER } from '@/lib/people-copy'
import { ASK_FIRST_HREF } from '@/lib/gate-docs'
import { BUILDER_DOOR_HREF } from '@/components/check/CheckShare'
import { FOOTER_MORE, FOOTER_MORE_HEADING, HOW_IT_WORKS_HREF } from './nav-items'
import { ReportBugLink } from './ReportBugLink'

const CURRENT_YEAR = new Date().getFullYear()

export const FOOTER_COLUMNS = [
  {
    // One line each for who built an agent (Etap 9) and who is building one (Etap 13), after the two general ones.
    heading: 'Start',
    items: [
      { label: LANDING_CTA_CHECK, href: '/check' },
      { label: HOW_TITLE, href: HOW_IT_WORKS_HREF },
      { label: LANDING_DOOR_BUILDER, href: BUILDER_DOOR_HREF },
      { label: LANDING_DOOR_ASK_FIRST, href: ASK_FIRST_HREF },
    ],
  },
  {
    heading: 'Build',
    items: [
      { label: 'Docs', href: '/docs' },
      { label: 'GitHub', href: 'https://github.com/Kryptoremontier/agentscore', external: true },
      { label: 'llms.txt', href: '/llms.txt' },
      { label: 'MCP', href: '/docs#api' },
    ],
  },
  {
    heading: 'Connect',
    items: [
      { label: 'X', href: 'https://x.com/AgentScoreApp', external: true },
      { label: 'Discord (Intuition #ecosystem)', href: 'https://discord.gg/0xintuition', external: true },
    ],
  },
] as const

const LINK = 'group inline-flex items-center gap-1.5 text-sm text-[#7A838D] hover:text-white transition-colors'

export function Footer() {
  return (
    // z-0: its own stacking context, under the page's (PageBackground's z-10). Without it the
    // footer's inner z-10 tied with the page's and, coming later, painted over an open agent modal
    // whenever the footer was in view — which a short list makes likely (Etap 9).
    <footer className="four-sizes relative z-0 overflow-hidden" data-testid="site-footer">
      <div className="h-px w-full bg-gradient-to-r from-transparent via-accent/50 to-transparent" />
      <div className="absolute inset-0 bg-[#0C0E11]" />

      {/* Etap 12b: on the phone the fixed bottom nav sits over the end of every page; the footer keeps
          the nav's whole height (safe-area inset included) free under its last line, and (Etap 12f) the
          height of the Trust / Against bar above it while an agent page or modal draws one. */}
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-[calc(var(--bottom-nav-height)+var(--say-bar-height,0px))] md:pb-0">
        <div className="py-6 md:py-14 grid grid-cols-2 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.7fr)_minmax(0,0.8fr)_minmax(0,1.1fr)_minmax(0,1.5fr)] gap-x-6 gap-y-5 md:gap-8">
          <div className="col-span-2 md:col-span-1 flex flex-wrap items-center gap-x-4 gap-y-1 md:flex-col md:items-start md:gap-4">
            <Link href="/" className="inline-flex items-center gap-2.5 w-fit">
              <span aria-hidden className="inline-block w-3 h-3 bg-accent" />
              <span className="font-display font-black uppercase tracking-[-0.02em] text-base text-white">AgentScore</span>
            </Link>
            <p className="text-sm text-[#7A838D] max-w-xs">{FOOTER_BRAND}</p>
          </div>

          {FOOTER_COLUMNS.map((col) => (
            <div key={col.heading} className={col.heading === 'Start' ? 'col-span-2 md:col-span-1' : ''} data-testid={`footer-${col.heading.toLowerCase()}`}>
              <h4 className="eyebrow text-[#B5BDC6]">{col.heading}</h4>
              <ul className="mt-2 flex flex-col gap-1.5 md:mt-4 md:gap-2.5">
                {col.items.map((item) => (
                  <li key={item.label}>
                    {'external' in item && item.external ? (
                      <a href={item.href} target="_blank" rel="noopener noreferrer" className={LINK}>
                        {item.label}
                        <ExternalLink aria-hidden className="w-3 h-3 opacity-0 group-hover:opacity-60 transition-opacity" />
                      </a>
                    ) : (
                      <Link href={item.href} className={LINK}>{item.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* Etap 9: everything the nav's "More" held — the nav itself is three places. Two columns of links. */}
          <nav aria-label={FOOTER_MORE_HEADING} className="col-span-2 md:col-span-1" data-testid="footer-more">
            <h4 className="eyebrow text-[#B5BDC6]">{FOOTER_MORE_HEADING}</h4>
            <ul className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 md:mt-4 md:gap-y-2.5">
              {FOOTER_MORE.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className={LINK}>{item.label}</Link>
                </li>
              ))}
              <li><ReportBugLink className={LINK} /></li>
            </ul>
          </nav>
        </div>

        <div className="h-px w-full bg-white/5" />

        <div className="py-4 md:py-6 flex flex-col sm:flex-row items-center justify-between gap-1 sm:gap-3 text-xs text-[#7A838D]">
          <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-4">
            <span>© {CURRENT_YEAR} AgentScore</span>
            <span className="flex items-center gap-2">
              <span>Contracts:</span>
              <a href="https://testnet.explorer.intuition.systems/address/0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">FeeProxy ↗</a>
              <span className="opacity-40">|</span>
              <a href="https://testnet.explorer.intuition.systems/address/0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">MultiVault ↗</a>
            </span>
          </div>
          <span data-testid="footer-last-line">Testnet. Not financial advice.</span>
        </div>
      </div>
    </footer>
  )
}
