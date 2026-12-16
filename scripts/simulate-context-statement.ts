/**
 * Etap 14e: the first statement for a tool in each of the four added trust contexts. Read-only.
 *
 *   node --experimental-strip-types --no-warnings scripts/simulate-context-statement.ts
 *
 * For one seed tool per added context it asks the live testnet, with `eth_call` and nothing else:
 *
 *   - does the tool's atom exist, does the context's atom exist, does the statement exist yet;
 *   - what the FeeProxy charges (read from the contract) and what the triple costs;
 *   - `FeeProxy.createTriples(receiver, [tool], [is skilled in], [context], [amount], 2)`, the one
 *     call the app sends for a first statement when both atoms exist (lib/attest-service.ts,
 *     path `create_triple`), as an `eth_call` with the value the app would send.
 *
 * The caller of the `eth_call` is a wallet that has already approved the FeeProxy on the MultiVault
 * (the owner's test wallet): `eth_call` needs no key, and the approval is state the call has to find.
 * NOTHING IS SIGNED OR SENT.
 */
import { createPublicClient, http, parseEther, formatEther, parseAbi, type Abi, type PublicClient } from 'viem'
import { MultiVaultAbi } from '@0xintuition/protocol'

type ItemAddressModule = typeof import('../src/lib/item-address')
type RegistryModule = typeof import('../src/lib/canonical-domains')
const fileOf = (p: string) => new URL(p, import.meta.url).href

const RPC = process.env.NEXT_PUBLIC_INTUITION_RPC_URL ?? 'https://testnet.rpc.intuition.systems/http'
const MULTIVAULT = '0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91' as const
const FEE_PROXY = '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41' as const
/** The default amount the dialog offers (lib/agent-tier.ts DEFAULT_TRUST_AMOUNT). */
const AMOUNT = parseEther(process.env.AMOUNT ?? '0.04')
const TRUST_CURVE = 2n
/** Has approved the FeeProxy; an `eth_call` is made in its name, with no key. */
const CALLER = '0x139219107C1eBE569f543C581b3B807Cf6740006' as const

/** One seed per added context: [the tool's address, the context's on-chain label]. */
const PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['github.com/figma/mcp-server-guide', 'design'],
  ['github.com/stripe/agent-toolkit', 'payment'],
  ['github.com/cloudflare/mcp-server-cloudflare', 'infrastructure'],
  ['github.com/browserbase/mcp-server-browserbase', 'automation'],
]

const proxy = parseAbi([
  'function createTriples(address receiver, bytes32[] subjectIds, bytes32[] predicateIds, bytes32[] objectIds, uint256[] assets, uint256 curveId) payable returns (bytes32[])',
  'function depositFixedFee() view returns (uint256)',
  'function depositPercentageFee() view returns (uint256)',
  'function getTripleCost() view returns (uint256)',
  'function getTotalDepositCost(uint256 depositAmount) view returns (uint256)',
  'function getTotalCreationCost(uint256 depositCount, uint256 totalDeposit, uint256 multiVaultCost) view returns (uint256)',
]) as Abi
const mv = MultiVaultAbi as Abi
const client = createPublicClient({ transport: http(RPC) }) as PublicClient
const f = (wei: bigint) => formatEther(wei)

async function main() {
  const { parseItemAddress } = await import(fileOf('../src/lib/item-address.ts')) as ItemAddressModule
  const { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN } = await import(fileOf('../src/lib/canonical-domains.ts')) as RegistryModule
  const read = <T,>(address: `0x${string}`, abi: Abi, functionName: string, args: unknown[] = []) =>
    client.readContract({ address, abi, functionName, args }) as Promise<T>

  const [block, fixedFee, bps, tripleCost] = await Promise.all([
    client.getBlockNumber(),
    read<bigint>(FEE_PROXY, proxy, 'depositFixedFee'),
    read<bigint>(FEE_PROXY, proxy, 'depositPercentageFee'),
    read<bigint>(FEE_PROXY, proxy, 'getTripleCost'),
  ])
  // What the app's write rail sends with the call: the FeeProxy's own answer (Etap 14i,
  // lib/intuition.ts feeProxyCreationQuote). Its fee is on the amount, never on the creation cost.
  const value = await read<bigint>(FEE_PROXY, proxy, 'getTotalCreationCost', [1n, AMOUNT, tripleCost + AMOUNT])
  console.log(`testnet 13579, block ${block}`)
  console.log(`fees read from the contract: fixed ${f(fixedFee)} tTRUST, ${Number(bps) / 100}%; a new triple costs ${f(tripleCost)} tTRUST`)
  console.log(`the amount typed: ${f(AMOUNT)} tTRUST. Sent with the one signature: ${f(value)} tTRUST (+ gas)`)
  console.log('')

  let failed = false
  for (const [address, onChainLabel] of PAIRS) {
    const context = CANONICAL_DOMAINS_REGISTRY.find((d) => d.onChainLabel === onChainLabel)
    if (!context) throw new Error(`no context in the registry with the on-chain label ${onChainLabel}`)
    const parsed = parseItemAddress(address)
    if (parsed.status !== 'item') throw new Error(`${address} is not an address`)
    const item = parsed.item
    const tripleId = await read<`0x${string}`>(MULTIVAULT, mv, 'calculateTripleId', [item.atomId, IS_SKILLED_IN.termId, context.termId])
    const [itemExists, contextExists, tripleExists] = await Promise.all([
      read<boolean>(MULTIVAULT, mv, 'isTermCreated', [item.atomId]),
      read<boolean>(MULTIVAULT, mv, 'isTermCreated', [context.termId]),
      read<boolean>(MULTIVAULT, mv, 'isTermCreated', [tripleId]),
    ])
    console.log(`${address}  —  is skilled in  —  ${context.label} (on chain: "${context.onChainLabel}")`)
    console.log(`  tool atom    ${item.atomId}  exists ${itemExists}`)
    console.log(`  context atom ${context.termId}  exists ${contextExists}`)
    console.log(`  statement    ${tripleId}  exists ${tripleExists}`)
    if (!itemExists || !contextExists || tripleExists) {
      console.log('  not the "first statement, both atoms exist" case: no call simulated')
      failed = true
      continue
    }
    try {
      const { result } = await client.simulateContract({
        account: CALLER, address: FEE_PROXY, abi: proxy, functionName: 'createTriples',
        args: [CALLER, [item.atomId], [IS_SKILLED_IN.termId], [context.termId], [AMOUNT], TRUST_CURVE],
        value,
        // The caller's balance for this call only: the call must not fail for lack of funds.
        stateOverride: [{ address: CALLER, balance: parseEther('1') }],
      })
      const created = (result as readonly `0x${string}`[])[0]
      console.log(`  eth_call createTriples: no revert, returns ${created}  (the statement's id: ${created.toLowerCase() === tripleId.toLowerCase()})`)
      console.log(`  signatures: 1. Leaves the wallet: ${f(value)} tTRUST + gas`)
    } catch (err) {
      failed = true
      console.log(`  eth_call createTriples REVERTED: ${(err as { shortMessage?: string; message: string }).shortMessage ?? (err as Error).message}`)
    }
    console.log('')
  }
  console.log('Nothing was signed or sent.')
  if (failed) process.exit(1)
}
main().catch((err) => { console.error(err); process.exit(1) })
