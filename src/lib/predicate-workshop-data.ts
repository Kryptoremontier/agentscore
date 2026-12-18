/**
 * Etap 14k — the predicate workshop's reads, server only. For each network: the MultiVault's own
 * answer for every entry's expected id (`isTermCreated`, and the atom's data when it exists), at one
 * block, with the time read; and, from that network's indexer, the atoms that carry one of the
 * entries' labels (a hint for reuse: it never decides a status, and its failure leaves the
 * contract's answers standing).
 *
 * Reads only: this file holds no wallet, signs nothing and sends nothing (a test reads it). A
 * network that did not answer is `unread`, never "missing". A complete read is kept for
 * `WORKSHOP_READ_TTL_MS`; a failed one is never kept.
 */

import { createPublicClient, hexToString, http, type Abi, type PublicClient } from 'viem'
import { MultiVaultAbi, getMultiVaultAddressFromChainId, intuitionMainnet, intuitionTestnet } from '@0xintuition/protocol'
import {
  NETWORK_FACTS, WORKSHOP_ENTRIES, WORKSHOP_LABELS, WORKSHOP_NETWORKS,
  type AtomRead, type LabelAtom, type NetworkRead, type WorkshopNetwork, type WorkshopRead,
} from './predicate-workshop'

export const WORKSHOP_READ_TTL_MS = 60_000
export const WORKSHOP_READ_TIMEOUT_MS = 12_000
/** The indexer caps a request; a label with more atoms than fit is listed as far as it goes. */
const LABEL_ROWS_MAX = 250

const CHAINS = { testnet: intuitionTestnet, mainnet: intuitionMainnet } as const
const INDEXERS: Record<WorkshopNetwork, string> = {
  testnet: 'https://testnet.intuition.sh/v1/graphql',
  mainnet: 'https://mainnet.intuition.sh/v1/graphql',
}
const MV = MultiVaultAbi as Abi

function clientOf(network: WorkshopNetwork): PublicClient {
  const chain = CHAINS[network]
  const url = network === 'testnet' ? process.env.NEXT_PUBLIC_INTUITION_RPC_URL || chain.rpcUrls.default.http[0] : chain.rpcUrls.default.http[0]
  return createPublicClient({ chain, transport: http(url, { timeout: WORKSHOP_READ_TIMEOUT_MS }) }) as PublicClient
}

/** Every expected id on one network, at one block. Throws when the contract does not answer. */
export async function readAtomsOnChain(client: PublicClient, ids: readonly `0x${string}`[]): Promise<{ block: bigint; atoms: Record<string, AtomRead> }> {
  const address = getMultiVaultAddressFromChainId(client.chain!.id)
  const block = await client.getBlockNumber()
  const created = await client.multicall({
    allowFailure: false, blockNumber: block,
    contracts: ids.map((id) => ({ address, abi: MV, functionName: 'isTermCreated', args: [id] })),
  }) as boolean[]
  const held = ids.filter((_, i) => created[i] === true)
  const data = held.length === 0 ? [] : await client.multicall({
    allowFailure: false, blockNumber: block,
    contracts: held.map((id) => ({ address, abi: MV, functionName: 'atom', args: [id] })),
  }) as `0x${string}`[]
  const atoms: Record<string, AtomRead> = {}
  ids.forEach((id, i) => {
    if (typeof created[i] !== 'boolean') throw new Error('unexpected answer')
    atoms[id.toLowerCase()] = { created: created[i], data: null }
  })
  held.forEach((id, i) => { atoms[id.toLowerCase()] = { created: true, data: hexToString(data[i]) } })
  return { block, atoms }
}

const LABELS_QUERY = `query WorkshopLabels($labels: [String!]!, $limit: Int!) {
  atoms(where: { label: { _in: $labels } }, order_by: { created_at: asc }, limit: $limit) { term_id label data created_at }
}`

/** The atoms a network's indexer lists under the entries' labels, oldest first. Null when it did not answer. */
export async function readLabelAtoms(network: WorkshopNetwork, fetchImpl: typeof fetch = fetch): Promise<Record<string, LabelAtom[]> | null> {
  try {
    const res = await fetchImpl(INDEXERS[network], {
      method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: LABELS_QUERY, variables: { labels: WORKSHOP_LABELS, limit: LABEL_ROWS_MAX } }),
      signal: AbortSignal.timeout(WORKSHOP_READ_TIMEOUT_MS),
    })
    if (!res.ok) return null
    const body = await res.json() as { data?: { atoms?: Array<{ term_id?: unknown; label?: unknown; data?: unknown; created_at?: unknown }> }; errors?: unknown }
    if (body.errors || !Array.isArray(body.data?.atoms)) return null
    const byLabel: Record<string, LabelAtom[]> = {}
    for (const a of body.data.atoms) {
      if (typeof a.term_id !== 'string' || typeof a.label !== 'string') continue
      ;(byLabel[a.label] ??= []).push({ termId: a.term_id, label: a.label, data: typeof a.data === 'string' ? a.data : null, createdAt: typeof a.created_at === 'string' ? a.created_at : null })
    }
    return byLabel
  } catch {
    return null
  }
}

export async function readNetwork(network: WorkshopNetwork, client: PublicClient = clientOf(network), fetchImpl: typeof fetch = fetch): Promise<NetworkRead> {
  const chainId = NETWORK_FACTS[network].chainId
  try {
    const [{ block, atoms }, labels] = await Promise.all([
      readAtomsOnChain(client, WORKSHOP_ENTRIES.map((e) => e.expectedId)),
      readLabelAtoms(network, fetchImpl),
    ])
    return { status: 'read', network, chainId, multiVault: getMultiVaultAddressFromChainId(chainId), block: block.toString(), readAt: new Date().toISOString(), atoms, labels }
  } catch (err) {
    console.warn(`[predicate workshop] ${network} was not read:`, err instanceof Error ? err.message.slice(0, 200) : err)
    return { status: 'unread', network, chainId, error: 'not_read' }
  }
}

// One kept read per process (`next dev` evaluates a module per compiled route, so the store is on globalThis).
type Kept = { at: number; read: Promise<NetworkRead> }
const store = (): Map<WorkshopNetwork, Kept> => {
  const g = globalThis as { __agentscoreWorkshopReads?: Map<WorkshopNetwork, Kept> }
  return (g.__agentscoreWorkshopReads ??= new Map())
}

function keptRead(network: WorkshopNetwork, fresh: boolean, now: number): Promise<NetworkRead> {
  const kept = store().get(network)
  if (!fresh && kept && now - kept.at < WORKSHOP_READ_TTL_MS) return kept.read
  const read = readNetwork(network)
  store().set(network, { at: now, read })
  // An unread network, or one whose indexer did not answer, is asked again by the next caller.
  void read.then((r) => { if ((r.status !== 'read' || r.labels === null) && store().get(network)?.read === read) store().delete(network) })
  return read
}

/** Both networks. `fresh` asks the chains again now ("Read again"). */
export async function readWorkshop(fresh = false, now: number = Date.now()): Promise<WorkshopRead> {
  const [testnet, mainnet] = await Promise.all(WORKSHOP_NETWORKS.map((n) => keptRead(n, fresh, now)))
  return { testnet, mainnet }
}

/** Tests only. */
export const forgetWorkshopReads = () => store().clear()
