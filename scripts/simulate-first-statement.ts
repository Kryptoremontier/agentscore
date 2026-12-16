/**
 * Etap 10b: the first statement on an item that has no atom yet — read-only.
 *
 *   node --experimental-strip-types --no-warnings scripts/simulate-first-statement.ts [address]
 *
 * Runs, inside one simulated block on top of the live testnet (eth_simulateV1), the exact calls the
 * app sends when the first person trusts a new item (lib/attest-service.ts):
 *
 *   0. MultiVault.approve(FeeProxy, DEPOSIT)         — once per wallet, only if never approved
 *   1. FeeProxy.createAtoms(receiver, [atom data], [0], 1)           — the item's atom, ARP's recipe
 *   2. FeeProxy.createTriples(receiver, [item], [is skilled in], [context], [amount], 2)
 *
 * and then asks the contract what exists and what the position pays. The atom data are derived from
 * the address (lib/item-address.ts); pinning the document is an HTTP step, not a chain one, and is
 * not part of this run. NOTHING IS SIGNED OR SENT: the account below has no key.
 */
import { createPublicClient, http, parseEther, formatEther, encodeFunctionData, decodeFunctionResult, stringToHex, toHex, parseAbi, type Abi, type PublicClient } from 'viem'
import { MultiVaultAbi } from '@0xintuition/protocol'

// The app's own derivation (lib/item-address.ts), loaded by path: Node runs the TypeScript file as it is.
type ItemAddressModule = typeof import('../src/lib/item-address')
const itemAddressFile = new URL('../src/lib/item-address.ts', import.meta.url).href

const RPC = process.env.NEXT_PUBLIC_INTUITION_RPC_URL ?? 'https://testnet.rpc.intuition.systems/http'
const MULTIVAULT = '0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91' as const
const FEE_PROXY = '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41' as const
const IS_SKILLED_IN = '0xe332e7d663cda20970d2e9a9278b6a5be9575c0514379e8574aa61203c549103' as const
/** AI / Coding. */
const CONTEXT = '0x0caa623ae3f31ffaa9bf4e27acd1c25d1f7fe3a141145fd77c82cd21b4f59226' as const
const AMOUNT = parseEther('0.04')
const TRUST_CURVE = 2n
const ACCOUNT = '0x00000000000000000000000000000000a11ce101' as const // no key exists

const proxy = parseAbi([
  'function createAtoms(address receiver, bytes[] data, uint256[] assets, uint256 curveId) payable returns (bytes32[])',
  'function createTriples(address receiver, bytes32[] subjectIds, bytes32[] predicateIds, bytes32[] objectIds, uint256[] assets, uint256 curveId) payable returns (bytes32[])',
  'function depositFixedFee() view returns (uint256)',
  'function depositPercentageFee() view returns (uint256)',
  'function getAtomCost() view returns (uint256)',
  'function getTripleCost() view returns (uint256)',
  'function getTotalDepositCost(uint256 depositAmount) view returns (uint256)',
  'function getTotalCreationCost(uint256 depositCount, uint256 totalDeposit, uint256 multiVaultCost) view returns (uint256)',
]) as Abi
const mv = MultiVaultAbi as Abi
const client = createPublicClient({ transport: http(RPC) }) as PublicClient
const f = (wei: bigint) => formatEther(wei)

type Call = { to: `0x${string}`; abi: Abi; fn: string; args: unknown[]; value: bigint }

async function main() {
  const { parseItemAddress } = await import(itemAddressFile) as ItemAddressModule
  const parsed = parseItemAddress(process.argv[2] ?? 'github.com/modelcontextprotocol/servers')
  if (parsed.status !== 'item') throw new Error('not an address')
  const item = parsed.item
  const read = <T,>(address: `0x${string}`, abi: Abi, functionName: string, args: unknown[] = []) =>
    client.readContract({ address, abi, functionName, args }) as Promise<T>

  const [block, fixedFee, bps, atomCost, tripleCost, atomExists, tripleId] = await Promise.all([
    client.getBlockNumber(),
    read<bigint>(FEE_PROXY, proxy, 'depositFixedFee'),
    read<bigint>(FEE_PROXY, proxy, 'depositPercentageFee'),
    read<bigint>(FEE_PROXY, proxy, 'getAtomCost'),
    read<bigint>(FEE_PROXY, proxy, 'getTripleCost'),
    read<boolean>(MULTIVAULT, mv, 'isTermCreated', [item.atomId]),
    read<`0x${string}`>(MULTIVAULT, mv, 'calculateTripleId', [item.atomId, IS_SKILLED_IN, CONTEXT]),
  ])
  console.log(`testnet 13579, block ${block}`)
  console.log(`item      ${item.address}  [${item.kind}]`)
  console.log(`atom data ${item.atomUri}`)
  console.log(`atom id   ${item.atomId}  (exists on chain now: ${atomExists})`)
  console.log(`triple id ${tripleId}  (item — is skilled in — AI / Coding)`)
  if (atomExists) throw new Error('this item already has its atom: pick an address without one')

  // The value each call carries: what the app's write rail sends, the FeeProxy's own answer (Etap 14i,
  // lib/intuition.ts feeProxyCreationQuote). Nothing is deposited on the atom, so it carries no fee.
  const [atomValue, tripleValue] = await Promise.all([
    read<bigint>(FEE_PROXY, proxy, 'getTotalCreationCost', [0n, 0n, atomCost]),
    read<bigint>(FEE_PROXY, proxy, 'getTotalCreationCost', [1n, AMOUNT, tripleCost + AMOUNT]),
  ])
  const calls: Call[] = [
    { to: MULTIVAULT, abi: mv, fn: 'approve', args: [FEE_PROXY, 1], value: 0n },
    { to: FEE_PROXY, abi: proxy, fn: 'createAtoms', args: [ACCOUNT, [stringToHex(item.atomUri)], [0n], 1n], value: atomValue },
    { to: FEE_PROXY, abi: proxy, fn: 'createTriples', args: [ACCOUNT, [item.atomId], [IS_SKILLED_IN], [CONTEXT], [AMOUNT], TRUST_CURVE], value: tripleValue },
    { to: MULTIVAULT, abi: mv, fn: 'isTermCreated', args: [item.atomId], value: 0n },
    { to: MULTIVAULT, abi: mv, fn: 'isTermCreated', args: [tripleId], value: 0n },
    { to: MULTIVAULT, abi: mv, fn: 'getShares', args: [ACCOUNT, tripleId, TRUST_CURVE], value: 0n },
    { to: MULTIVAULT, abi: mv, fn: 'getShares', args: [ACCOUNT, item.atomId, 1n], value: 0n },
  ]
  const run = async (list: Call[]) => {
    const r = await client.request({
      method: 'eth_simulateV1' as never,
      params: [{
        blockStateCalls: [{
          stateOverrides: { [ACCOUNT]: { balance: toHex(parseEther('1')) } },
          calls: list.map((c) => ({ from: ACCOUNT, to: c.to, value: toHex(c.value), data: encodeFunctionData({ abi: c.abi, functionName: c.fn, args: c.args }) })),
        }],
        validation: false,
      }, toHex(block)] as never,
    }) as Array<{ calls: Array<{ status: string; returnData: `0x${string}`; gasUsed: `0x${string}`; error?: { message?: string } }> }>
    return r[0].calls.map((c, i) => {
      if (c.status !== '0x1') throw new Error(`simulated ${list[i].fn} reverted: ${c.error?.message ?? c.returnData}`)
      return { gas: BigInt(c.gasUsed), out: decodeFunctionResult({ abi: list[i].abi, functionName: list[i].fn, data: c.returnData }) as unknown }
    })
  }
  const out = await run(calls)
  const shares = out[5].out as bigint
  const [redeemNow] = (await run([...calls, { to: MULTIVAULT, abi: mv, fn: 'previewRedeem', args: [tripleId, TRUST_CURVE, shares], value: 0n }]))[7].out as readonly [bigint, bigint]

  console.log('')
  console.log('step                                   gas used     value sent (tTRUST)')
  console.log(`0  approve FeeProxy (once per wallet)   ${String(out[0].gas).padStart(8)}     0`)
  console.log(`1  createAtoms   — the item            ${String(out[1].gas).padStart(8)}     ${f(atomValue)}`)
  console.log(`2  createTriples — Trust on curve 2    ${String(out[2].gas).padStart(8)}     ${f(tripleValue)}`)
  console.log('')
  console.log(`after: the atom exists ${out[3].out}, the triple exists ${out[4].out}`)
  console.log(`       the person holds ${shares} wei of shares on the triple (curve 2), ${out[6].out} on the item's own vault`)
  console.log(`       if they redeem right away: ${f(redeemNow)} tTRUST`)
  console.log('')
  console.log(`fees read from the contract: fixed ${f(fixedFee)}, ${Number(bps) / 100}%; atom ${f(atomCost)}, triple ${f(tripleCost)}`)
  console.log(`the amount the person typed:          ${f(AMOUNT)} tTRUST`)
  console.log(`the extra signature (the item's atom): ${f(atomValue)} tTRUST`)
  console.log(`everything that leaves the wallet:     ${f(atomValue + tripleValue)} tTRUST + gas`)
  console.log('Nothing was signed or sent.')
}
main().catch((err) => { console.error(err); process.exit(1) })
