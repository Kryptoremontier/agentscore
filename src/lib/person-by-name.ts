/**
 * Server: whose name is it (Etap 16). A name ending in .eth is a person, never a tool; the wallet is
 * the indexer's account with exactly that label, letter case folded (the same labels
 * lib/person-names-server.ts reads the other way round). Two wallets with one label, or a read that
 * failed, is its own answer: never a guess, because the answer is a person's record.
 */

import { getAddress, isAddress } from 'viem'
import { gqlRequest } from './gql-pager'
import { ensNameOf, ilikeExact } from './item-address'

export type PersonByName =
  | { status: 'found'; wallet: `0x${string}`; name: string }
  | { status: 'unknown' }
  | { status: 'several' }
  | { status: 'unread' }

const BY_LABEL = `query WalletOfName($label: String!) { accounts(where: { label: { _ilike: $label } }, limit: 5) { id label } }`

export async function walletOfName(name: string): Promise<PersonByName> {
  try {
    const { accounts } = await gqlRequest<{ accounts: Array<{ id: string; label: string | null }> }>(BY_LABEL, { label: ilikeExact(name) })
    const same = accounts.filter((a) => isAddress(a.id, { strict: false }) && a.label?.trim().toLowerCase() === name.toLowerCase())
    const wallets = [...new Set(same.map((a) => getAddress(a.id)))]
    if (wallets.length === 0) return { status: 'unknown' }
    return wallets.length > 1 ? { status: 'several' } : { status: 'found', wallet: wallets[0], name: same[0].label!.trim() }
  } catch {
    return { status: 'unread' }
  }
}

/** The ENS name in a path segment, percent-encoded or not; null = it holds none. */
export function nameInPath(segment: string): string | null {
  try {
    return ensNameOf(decodeURIComponent(segment))
  } catch {
    return ensNameOf(segment)
  }
}
