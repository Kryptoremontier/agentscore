/**
 * Etap 14h — "Create the missing seed atoms" (/admin/setup; option B of docs/CREATION_COST.md).
 *
 * The owner puts the seed tools that have no atom yet on Intuition, with NOTHING deposited on any
 * of them, so the first person to speak about one pays for the statement only and signs once.
 * A creator who deposits nothing holds no shares, so creating an atom never makes anyone a person:
 * the page reads the creator's shares back and prints them.
 *
 * Every step before the wallet window is a read:
 *  1. which seeds have no atom: `isTermCreated` on the contract, per derived id (never the indexer);
 *  2. each missing seed's document is pinned by the server (POST /api/admin/setup/pin-seed takes a
 *     seed's address and nothing else), and the URI answered is compared, here in the browser, with
 *     the one derived from the address: one that differs stops everything;
 *  3. `createAtoms` with every deposit at zero is simulated (`eth_simulateV1`, nothing sent) from
 *     the connected wallet: the ids it returns must be the derived ones, and the creator's shares
 *     after it must be zero on every curve;
 *  4. the total is the FeeProxy's own `getTotalCreationCost` for no deposit.
 * Only then is there anything to sign. A failed read stops with what failed, never a number.
 *
 * The atom is ARP's shape (lib/item-address.ts): the data are the derived `ipfs://` URI and nothing else.
 */

import type { PublicClient } from 'viem'
import { MultiVaultAbi } from '@0xintuition/protocol'
import { SEED_ENTRIES } from './seed-items'
import { TRUST_CURVES } from './curves'
import { getMultiVaultAddress, undepositedAtomsCall, undepositedAtomsCost, undepositedAtomsGas } from './intuition'
import { simulateCalls, type SimCall } from './early-trust'

export interface SeedAtomRow {
  address: string
  atomUri: string
  atomId: `0x${string}`
}

/** Every seed with the atom its address derives. */
export const SEED_ATOM_ROWS: readonly SeedAtomRow[] = SEED_ENTRIES.map((s) => ({
  address: s.item.address, atomUri: s.item.atomUri, atomId: s.item.atomId as `0x${string}`,
}))

/** The seed of an address, exactly as listed; null for anything else (the pin route takes nothing but a seed). */
export function seedAtomRowOf(address: unknown): SeedAtomRow | null {
  return typeof address === 'string' ? SEED_ATOM_ROWS.find((r) => r.address === address) ?? null : null
}

const MV = MultiVaultAbi as SimCall['abi']

/** The seeds whose atom the contract does not have. Throws on a failed read. */
export async function readMissingSeedAtoms(publicClient: PublicClient, rows: readonly SeedAtomRow[] = SEED_ATOM_ROWS): Promise<SeedAtomRow[]> {
  const address = getMultiVaultAddress(publicClient.chain?.id)
  const created = await Promise.all(rows.map((r) =>
    publicClient.readContract({ address, abi: MultiVaultAbi, functionName: 'isTermCreated', args: [r.atomId] }) as Promise<boolean>))
  return rows.filter((_, i) => !created[i])
}

/** What a pin answered for one seed, compared with the derived URI. */
export type SeedPin = { status: 'match' } | { status: 'mismatch'; uri: string } | { status: 'error'; error: string }

/** The pin route's answer for `row`, judged here: only the derived URI is a match. */
export function seedPinOf(row: SeedAtomRow, body: unknown, ok: boolean): SeedPin {
  const b = body as { success?: unknown; data?: { uri?: unknown }; error?: unknown } | null
  const uri = typeof b?.data?.uri === 'string' ? b.data.uri : null
  if (ok && b?.success === true && uri !== null) return uri === row.atomUri ? { status: 'match' } : { status: 'mismatch', uri }
  return { status: 'error', error: typeof b?.error === 'string' ? b.error : 'no_answer' }
}

export type SeedAtomsSimulation =
  | {
    ok: true
    count: number
    atomCostWei: bigint
    /** What the transaction carries: the FeeProxy's answer for no deposit. */
    totalWei: bigint
    /** The creator's shares on the new atoms after the simulated call, every curve together. */
    creatorSharesAfter: bigint
    gas: bigint
    blockNumber: bigint
  }
  | { ok: false; error: string }

/**
 * Simulate creating `rows`' atoms from `account` with every deposit at zero. Nothing is sent. `ok`
 * only when the call goes through, returns exactly the derived ids, and leaves the creator with the
 * shares read (the page shows them: they must be zero).
 */
export async function simulateSeedAtoms(publicClient: PublicClient, account: `0x${string}`, rows: readonly SeedAtomRow[]): Promise<SeedAtomsSimulation> {
  if (rows.length === 0) return { ok: false, error: 'nothing_to_create' }
  try {
    const [{ atomCostWei, totalWei }, blockNumber] = await Promise.all([undepositedAtomsCost(publicClient, rows.length), publicClient.getBlockNumber()])
    const mv = getMultiVaultAddress(publicClient.chain?.id)
    const create = undepositedAtomsCall(account, rows.map((r) => r.atomUri), totalWei)
    const shares: SimCall[] = rows.flatMap((r) => TRUST_CURVES.map((curve) => ({ to: mv, abi: MV, fn: 'getShares', args: [account, r.atomId, curve], value: 0n })))
    const [created, ...after] = await simulateCalls(publicClient, account, [create, ...shares], blockNumber)
    if (!created.ok) return { ok: false, error: created.error }
    const ids = (created.out as readonly string[]).map((id) => id.toLowerCase())
    if (ids.length !== rows.length || rows.some((r, i) => ids[i] !== r.atomId.toLowerCase())) return { ok: false, error: 'another_atom_id' }
    let creatorSharesAfter = 0n
    for (const s of after) {
      if (!s.ok) return { ok: false, error: 'shares_unread' }
      creatorSharesAfter += s.out as bigint
    }
    return { ok: true, count: rows.length, atomCostWei, totalWei, creatorSharesAfter, gas: undepositedAtomsGas(rows.length), blockNumber }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 120) : 'not_read' }
  }
}

/** After the transaction: which of `rows` the contract now has, and the creator's shares on them (every curve). Throws on a failed read. */
export async function readSeedAtomsAfter(publicClient: PublicClient, account: `0x${string}`, rows: readonly SeedAtomRow[]): Promise<{ created: number; creatorShares: bigint }> {
  const address = getMultiVaultAddress(publicClient.chain?.id)
  const [created, shares] = await Promise.all([
    Promise.all(rows.map((r) => publicClient.readContract({ address, abi: MultiVaultAbi, functionName: 'isTermCreated', args: [r.atomId] }) as Promise<boolean>)),
    Promise.all(rows.flatMap((r) => TRUST_CURVES.map((curve) =>
      publicClient.readContract({ address, abi: MultiVaultAbi, functionName: 'getShares', args: [account, r.atomId, curve] }) as Promise<bigint>))),
  ])
  return { created: created.filter(Boolean).length, creatorShares: shares.reduce((a, b) => a + b, 0n) }
}
