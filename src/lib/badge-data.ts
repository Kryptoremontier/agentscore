/**
 * The badge's read (Etap 9; the drawing is lib/badge.ts): the /check lookup, nothing else. Any id
 * the /check box takes that names exactly one agent. A failed read — the list, or who trusts this
 * agent — is `unknown`, never numbers.
 *
 * Etap 10b — the id may be an address (an item). Nobody behind it, atom or not, is an invitation,
 * never "0 people". An address a fixed host says does not exist is `not-found`; one the host could
 * not be asked about is `unknown`.
 */

import { checkLookup } from './check-data'
import type { BadgeState } from './badge'

export async function badgeState(raw: string): Promise<BadgeState> {
  const { resolution, card, address } = await checkLookup(raw).catch(() => ({ resolution: { status: 'unread' as const }, card: null, address: null }))
  if (address) return address.status === 'no-atom' ? { kind: 'invite' } : address.status === 'unchecked' || address.status === 'unread' ? { kind: 'unknown' } : { kind: 'not-found' }
  if (resolution.status === 'choose') return { kind: 'ambiguous' }
  if (resolution.status === 'not-found' || resolution.status === 'empty') return { kind: 'not-found' }
  if (resolution.status === 'unread' || !card || !card.attesters || !card.tier) return { kind: 'unknown' }
  if (card.attesters.length === 0) return { kind: 'invite' }
  return { kind: 'ok', tier: card.tier.tier, people: card.attesters.length, readAt: card.dataReadAt }
}
