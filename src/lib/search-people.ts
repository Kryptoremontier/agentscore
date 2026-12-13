/**
 * People next to a name in the search (⌘K), Etap 12g. The same reader and the same counts as the People
 * block (`components/profile/AgentPeople.tsx`): the attestation entries of each subject
 * (`fetchAttestationsForSubjects`), then `summarizeAttesters` / `summarizeAgainst` and the wallets on both
 * sides. Never a backing score, never an amount.
 *
 * A failed read is `null` for every id (the search then draws no line), never "nobody" and never 0.
 */
import { fetchAttestationsForSubjects, type AttestedEntry } from './attestation-reader'
import { summarizeAttesters, summarizeAgainst, bothSidesOf } from './agent-profile'
import { searchPeopleLine } from './people-copy'

export interface SearchPeople {
  for: number
  against: number
  bothSides: number
}

/** The People block's counts for one subject's entries. */
export function searchPeopleOf(entries: readonly AttestedEntry[], now: number = Date.now()): SearchPeople {
  return {
    for: summarizeAttesters(entries, now).length,
    against: summarizeAgainst(entries, now).length,
    bothSides: bothSidesOf(entries).length,
  }
}

/** The line beside a name; null (a read that failed or has not answered) = no line. */
export function searchPeopleText(p: SearchPeople | null | undefined): string | null {
  return p ? searchPeopleLine(p.for, p.against, p.bothSides) : null
}

/** One read for every id on the list. Null = the read failed: no id gets a line. */
export async function fetchSearchPeople(
  ids: readonly string[],
  read: typeof fetchAttestationsForSubjects = fetchAttestationsForSubjects,
): Promise<Map<string, SearchPeople> | null> {
  if (ids.length === 0) return new Map()
  try {
    const bySubject = await read(ids)
    const out = new Map<string, SearchPeople>()
    for (const id of ids) {
      const entries = bySubject.get(id)
      if (entries) out.set(id, searchPeopleOf(entries))
    }
    return out
  } catch {
    return null
  }
}
