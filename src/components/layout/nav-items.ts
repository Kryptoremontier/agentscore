/**
 * The app's navigation, in one place (REPO_MAP §7 rule 4).
 *
 * Etap 12, one product (plan §8 "Menu po zmianie"):
 *   "Start": Check before you use · The map (Etap 16, run 1d) · Trust what you use · For developers (PRIMARY_NAV);
 *   "More": Trust contexts (MORE_NAV; People joins it in Etap 14);
 *   "Admin" for the admin wallet (ADMIN_NAV), gated where it is rendered.
 * Skills, Claims, Evaluators, Leaderboard, IntuForge, Register an agent, Register a skill and Create
 * claim left the menu and the footer group. The footer has one "Archive" link to a page listing every
 * frozen section (ARCHIVE_HREF, lib/people-copy.ts ARCHIVE_SECTIONS). No route is removed: /skills,
 * /register and /leaderboard redirect (next.config.js FROZEN_REDIRECTS); the others still work.
 * The phone: the first three as bottom tabs, plus a "More" sheet with For developers and the same list.
 * A tab prints one word (Check · Map · Trust · More), its full name is its accessible name.
 */

import { SearchCheck, HandHeart, Code2, Trophy, ShieldAlert, Bug, Coins, Settings, UserRound, HelpCircle, Waypoints, type LucideIcon } from 'lucide-react'
import {
  DOMAINS_TITLE, NAV_CHECK, NAV_TRUST, NAV_DEVELOPERS, NAV_CHECK_SHORT, NAV_TRUST_SHORT, NAV_MAP_SHORT, ARCHIVE_TITLE, NAV_YOU, HOW_TITLE, NAV_MAP,
} from '@/lib/people-copy'

export interface NavItem {
  href: string
  label: string
  /** What the phone's bottom tab prints (Etap 12b); `label` stays the tab's accessible name. */
  shortLabel?: string
  icon: LucideIcon
  color: string
  badge?: string
  /** Etap 14: shown only with a wallet connected ("You"). */
  wallet?: boolean
  /** Etap 14: active on this path only, not on the paths under it ("You" is /profile, not a person's record). */
  exact?: boolean
  /** Run 1d: under More on the phone, where there is room for three tabs; in Start on a wider screen. */
  phoneMore?: boolean
}

/** Etap 14 Run B: How it works is its own page, the questions people ask (it was the landing's section). */
export const HOW_IT_WORKS_HREF = '/how'

/** The active item's colour — the accent (Etap 6b, globals.css --accent), whatever the item's own colour. */
export const ACCENT = 'rgb(var(--accent))'

export const PRIMARY_NAV: readonly NavItem[] = [
  { href: '/check', label: NAV_CHECK, shortLabel: NAV_CHECK_SHORT, icon: SearchCheck, color: '#C8963C' },
  { href: '/map', label: NAV_MAP, shortLabel: NAV_MAP_SHORT, icon: Waypoints, color: '#C8963C' },
  { href: '/agents', label: NAV_TRUST, shortLabel: NAV_TRUST_SHORT, icon: HandHeart, color: '#2ECC71' },
  { href: '/docs', label: NAV_DEVELOPERS, icon: Code2, color: '#38B6FF', phoneMore: true },
]

/** The phone's bottom tabs, beside More. */
export const PHONE_TABS: readonly NavItem[] = PRIMARY_NAV.filter((i) => !i.phoneMore)

export const START_LABEL = 'Start'
export const MORE_LABEL = 'More'
export const ADMIN_LABEL = 'Admin'

/**
 * Under "More" (Etap 12): Trust contexts. Etap 14 (the owner's map, docs/SITE_MAP.md): You, with a
 * wallet connected: what you said and everything you hold (/profile).
 */
export const MORE_NAV: readonly NavItem[] = [
  { href: '/domains', label: DOMAINS_TITLE, icon: Trophy, color: '#8B5CF6' },
  { href: HOW_IT_WORKS_HREF, label: HOW_TITLE, icon: HelpCircle, color: '#C8963C' },
  { href: '/profile', label: NAV_YOU, icon: UserRound, color: '#C8963C', wallet: true, exact: true },
]

/** More's items for this viewer: "You" only with a wallet connected. */
export function moreNavFor(connected: boolean): readonly NavItem[] {
  return MORE_NAV.filter((i) => !i.wallet || connected)
}

/** The phone's More sheet: what has no tab there, then the same list. */
export function phoneMoreFor(connected: boolean): readonly NavItem[] {
  return [...PRIMARY_NAV.filter((i) => i.phoneMore), ...moreNavFor(connected)]
}

/** Is this item the current page? An `exact` item only on its own path. */
export function isItemActive(item: Pick<NavItem, 'href' | 'exact'>, pathname: string, search = ''): boolean {
  return item.exact ? pathname === item.href : isNavActive(item.href, pathname, search)
}

/** The admin wallet's pages (rendered only for it; the pages themselves sit behind AdminGuard). */
export const ADMIN_NAV: readonly NavItem[] = [
  { href: '/admin/predicates', label: 'Predicates', icon: ShieldAlert, color: '#C8963C' },
  { href: '/admin/feedback', label: 'Bug Reports', icon: Bug, color: '#EF4444' },
  { href: '/admin/fees', label: 'Fees', icon: Coins, color: '#C8963C' },
  { href: '/admin/setup', label: 'Setup', icon: Settings, color: '#C8963C' },
]

/** Is the current page one of More's? Then the sidebar opens More, so the page's item is visible. */
export function isUnderMore(pathname: string, search = ''): boolean {
  return MORE_NAV.some((i) => isItemActive(i, pathname, search))
}

/** Where a viewer's "More" open/closed choice is kept (this browser only). */
export const MORE_OPEN_KEY = 'agentscore.nav.more-open'

/** The viewer's remembered choice; null when none (or storage is unavailable). */
export function readMoreOpen(storage: Pick<Storage, 'getItem'> | null | undefined): boolean | null {
  try {
    const v = storage?.getItem(MORE_OPEN_KEY)
    return v === '1' ? true : v === '0' ? false : null
  } catch {
    return null
  }
}

export function writeMoreOpen(storage: Pick<Storage, 'setItem'> | null | undefined, open: boolean): void {
  try { storage?.setItem(MORE_OPEN_KEY, open ? '1' : '0') } catch { /* private mode: not remembered */ }
}

/** Browser storage, or null where there is none (server, blocked storage). */
export function viewerStorage(): Storage | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null } catch { return null }
}

export const FOOTER_MORE_HEADING = 'More from AgentScore'

/** The page that lists every frozen section, one line and one link each (Etap 12). */
export const ARCHIVE_HREF = '/archive'

/**
 * The footer group (Etap 12): How it works, Trust contexts and the one "Archive" link. The frozen
 * sections (Skills, Claims, Evaluators, Leaderboard, IntuForge, Register an agent, Register a skill,
 * Create claim) are on the Archive page, not here.
 */
export const FOOTER_MORE: ReadonlyArray<{ href: string; label: string }> = [
  { href: HOW_IT_WORKS_HREF, label: HOW_TITLE },
  { href: '/domains', label: DOMAINS_TITLE },
  { href: ARCHIVE_HREF, label: ARCHIVE_TITLE },
]

/**
 * Is this nav item the current page? Query-string items (`/register?tab=skill`) match their own query only.
 */
export function isNavActive(href: string, pathname: string, search = ''): boolean {
  const [path, query] = href.split('?')
  if (query) return pathname === path && new URLSearchParams(search).toString().includes(query)
  if (path === '/register' && new URLSearchParams(search).get('tab') === 'skill') return false
  return pathname === path || (path !== '/' && pathname.startsWith(`${path}/`))
}
