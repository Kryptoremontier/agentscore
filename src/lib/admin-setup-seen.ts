/**
 * /admin/setup, the contract's "last values seen" in Upstash (Etap 14h), server only. Until now
 * they lived in the browser, so a phone and a laptop each compared with something else.
 *
 * The routes of /admin/setup answer anyone (AdminGuard is a wallet check in the browser), and
 * "seen" dismisses a warning. So:
 *  - the FIRST values are stored by the read itself (there is nothing to dismiss yet);
 *  - after that, only a request signed by the admin wallet changes them: a plain message naming the
 *    values and a time (lib/admin-setup.ts `contractSeenMessage`), checked here against the values
 *    the contract answers NOW. A caller cannot store values of their own, an old signature is no
 *    good, and nobody else can silence a change.
 * A store that is not configured or does not answer is said as such; the page then uses the browser.
 * Three public numbers and a time: nothing secret is stored or returned.
 */

import { verifyMessage } from 'viem'
import { ADMIN_WALLET } from './constants'
import type { UpstashCommand } from './snapshot-store'
import { contractSeenMessage, contractSeenOf, CONTRACT_SEEN_SIGN_WINDOW_MS, type ContractSeen, type SetupContract, type SetupContractSeen } from './admin-setup'

/** One key per network: testnet's values are not mainnet's. */
export const contractSeenStoreKey = (network: string = process.env.NEXT_PUBLIC_NETWORK || 'testnet') => `agentscore:setup:contract-minimums-seen:${network}`

const valuesOf = (c: Extract<SetupContract, { status: 'read' }>) => ({ minDepositWei: c.minDepositWei, atomCostWei: c.atomCostWei, tripleCostWei: c.tripleCostWei })

/**
 * What the store holds. Nothing stored yet and the contract was read: these become the first values
 * seen (NX: a second reader never overwrites the first).
 */
export async function readContractSeen(command: UpstashCommand | null, contract: SetupContract, now: number = Date.now(), key = contractSeenStoreKey()): Promise<SetupContractSeen> {
  if (!command) return { status: 'not-connected' }
  try {
    const raw = await command(['GET', key])
    if (raw !== null && typeof raw !== 'string') return { status: 'unread' }
    const stored = contractSeenOf(raw)
    if (stored || contract.status !== 'read') return { status: 'read', seen: stored }
    const first: ContractSeen = { ...valuesOf(contract), seenAt: new Date(now).toISOString() }
    await command(['SET', key, JSON.stringify(first), 'NX'])
    return { status: 'read', seen: contractSeenOf((await command(['GET', key])) as string | null) }
  } catch {
    return { status: 'unread' }
  }
}

export type MarkSeenAnswer =
  | { status: 'stored'; seen: ContractSeen }
  | { status: 'refused'; why: 'bad-request' | 'expired' | 'not-admin' | 'contract-unread' | 'not-connected' | 'store-failed' }

export interface MarkSeenDeps {
  command: UpstashCommand | null
  /** The contract's values, read now. */
  contract: () => Promise<SetupContract>
  now?: () => number
  admin?: `0x${string}`
  key?: string
}

/**
 * Store the values the contract answers now as seen, when `signature` is the admin wallet's over
 * the message for exactly those values and `issuedAt`. Never throws.
 */
export async function markContractSeen(body: unknown, deps: MarkSeenDeps): Promise<MarkSeenAnswer> {
  const b = body as { signature?: unknown; issuedAt?: unknown } | null
  const signature = typeof b?.signature === 'string' && /^0x[0-9a-fA-F]{130,}$/.test(b.signature) ? b.signature as `0x${string}` : null
  const issuedAt = typeof b?.issuedAt === 'string' ? b.issuedAt : null
  const at = issuedAt ? Date.parse(issuedAt) : NaN
  if (!signature || !issuedAt || Number.isNaN(at)) return { status: 'refused', why: 'bad-request' }
  const now = (deps.now ?? Date.now)()
  if (Math.abs(now - at) > CONTRACT_SEEN_SIGN_WINDOW_MS) return { status: 'refused', why: 'expired' }
  if (!deps.command) return { status: 'refused', why: 'not-connected' }
  let contract: SetupContract
  try { contract = await deps.contract() } catch { contract = { status: 'unread' } }
  if (contract.status !== 'read') return { status: 'refused', why: 'contract-unread' }
  const values = valuesOf(contract)
  let ok = false
  try {
    ok = await verifyMessage({ address: deps.admin ?? ADMIN_WALLET, message: contractSeenMessage(values, issuedAt), signature })
  } catch {
    ok = false
  }
  if (!ok) return { status: 'refused', why: 'not-admin' }
  const seen: ContractSeen = { ...values, seenAt: new Date(now).toISOString() }
  try {
    await deps.command(['SET', deps.key ?? contractSeenStoreKey(), JSON.stringify(seen)])
    return { status: 'stored', seen }
  } catch {
    return { status: 'refused', why: 'store-failed' }
  }
}
