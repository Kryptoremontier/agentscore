/**
 * Etap 14k — creating one of the workshop's atoms (/admin/predicates), with NOTHING deposited.
 *
 * Every step before the wallet window is a read, as on /admin/setup's seed atoms (lib/seed-atoms.ts):
 *  1. a NEW entry's document is pinned by the server (POST /api/admin/predicates/pin takes the
 *     entry's key and nothing else) and the URI answered is compared, in the browser, with the
 *     address derived from the document: one that differs stops everything. An entry whose atom
 *     exists on the other network needs no pin: its document is pinned already;
 *  2. the creation is simulated from the connected wallet (`eth_simulateV1`, nothing sent): the id
 *     it returns must be the entry's expected id, and the creator's shares after it must be zero;
 *  3. the total is the contract's own answer.
 *
 * Testnet: through the FeeProxy, the seed atoms' rail (`createUndepositedItemAtoms`), whose total is
 * the FeeProxy's `getTotalCreationCost` for no deposit. Mainnet: there is no FeeProxy on chain 1155,
 * so the one call goes to the MultiVault (`createUndepositedAtomDirect`) and the total is its
 * `getAtomCost`. Nothing is deposited on either, so no fee is taken on either.
 */

import type { PublicClient } from 'viem'
import { MultiVaultAbi } from '@0xintuition/protocol'
import { TRUST_CURVES } from './curves'
import { ITEM_ATOM_GAS, directAtomCall, directAtomCost, getMultiVaultAddress } from './intuition'
import { simulateCalls, type SimCall } from './early-trust'
import { simulateSeedAtoms, type SeedAtomRow, type SeedAtomsSimulation, type SeedPin } from './seed-atoms'
import type { WorkshopEntry, WorkshopNetwork } from './predicate-workshop'

const MV = MultiVaultAbi as SimCall['abi']

/** The entry as the seed atoms' rail takes a row: the atom's data and the id they must give. */
export const rowOf = (e: WorkshopEntry): SeedAtomRow => ({ address: e.label, atomUri: e.payload.data, atomId: e.expectedId })

/** Does creating this entry start with pinning its document? */
export const needsPin = (e: WorkshopEntry): boolean => e.payload.kind === 'document'

/** The pin route's answer for the entry, judged here: only the derived address is a match. */
export function workshopPinOf(e: WorkshopEntry, body: unknown, ok: boolean): SeedPin {
  const b = body as { success?: unknown; data?: { uri?: unknown }; error?: unknown } | null
  const uri = typeof b?.data?.uri === 'string' ? b.data.uri : null
  if (ok && b?.success === true && uri !== null) return uri === e.payload.data ? { status: 'match' } : { status: 'mismatch', uri }
  return { status: 'error', error: typeof b?.error === 'string' ? b.error : 'no_answer' }
}

/** Mainnet: `createAtoms` straight on the MultiVault with exactly the creation cost, simulated. Nothing is sent. */
export async function simulateDirectAtom(publicClient: PublicClient, account: `0x${string}`, row: SeedAtomRow): Promise<SeedAtomsSimulation> {
  try {
    const [atomCostWei, blockNumber] = await Promise.all([directAtomCost(publicClient), publicClient.getBlockNumber()])
    const mv = getMultiVaultAddress(publicClient.chain?.id)
    const create = directAtomCall(mv, row.atomUri, atomCostWei)
    const shares: SimCall[] = TRUST_CURVES.map((curve) => ({ to: mv, abi: MV, fn: 'getShares', args: [account, row.atomId, curve], value: 0n }))
    const [created, ...after] = await simulateCalls(publicClient, account, [create, ...shares], blockNumber)
    if (!created.ok) return { ok: false, error: created.error }
    const ids = (created.out as readonly string[]).map((id) => id.toLowerCase())
    if (ids.length !== 1 || ids[0] !== row.atomId.toLowerCase()) return { ok: false, error: 'another_atom_id' }
    let creatorSharesAfter = 0n
    for (const s of after) {
      if (!s.ok) return { ok: false, error: 'shares_unread' }
      creatorSharesAfter += s.out as bigint
    }
    return { ok: true, count: 1, atomCostWei, totalWei: atomCostWei, creatorSharesAfter, gas: ITEM_ATOM_GAS, blockNumber }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 120) : 'not_read' }
  }
}

/** The simulation for a network: the FeeProxy's rail on testnet, the MultiVault's on mainnet. */
export function simulateWorkshopAtom(network: WorkshopNetwork, publicClient: PublicClient, account: `0x${string}`, e: WorkshopEntry): Promise<SeedAtomsSimulation> {
  return network === 'testnet' ? simulateSeedAtoms(publicClient, account, [rowOf(e)]) : simulateDirectAtom(publicClient, account, rowOf(e))
}
