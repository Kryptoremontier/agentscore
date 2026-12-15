/**
 * When people spoke (Etap 14c): the first and the newest statement still standing on an item's or an
 * agent's entries, either side. For the list's "New here" and "Newest statement" only: no rule reads it.
 * Pure: no I/O. Its own file so the tiles and the list read it without importing a category.
 */

import type { AttestedEntry } from './attestation-reader'

/** The first and the newest statement still standing on these entries (either side), epoch ms. */
export function statementTimes(entries: readonly Pick<AttestedEntry, 'attesterStakes' | 'againstStakes'>[] | null | undefined): { first: number | null; last: number | null } {
  let first: number | null = null
  let last: number | null = null
  for (const e of entries ?? []) {
    for (const p of [...(e.attesterStakes ?? []), ...(e.againstStakes ?? [])]) {
      if (typeof p?.since !== 'number') continue
      first = first === null ? p.since : Math.min(first, p.since)
      last = last === null ? p.since : Math.max(last, p.since)
    }
  }
  return { first, last }
}

