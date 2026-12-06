/**
 * Etap 10a: what a new Trust position does on curve 2 — read-only.
 *
 *   node --experimental-strip-types --no-warnings scripts/simulate-curve2-deposit.ts
 *
 * `eth_simulateV1` runs the app's own FeeProxy calls on top of the latest testnet block, from an
 * address nobody holds a key for, with a balance that exists only inside the simulation.
 * NOTHING IS SIGNED OR SENT. The numbers in the Etap 10a pull request come from this script.
 */
import { createPublicClient, http, parseEther, formatEther, encodeFunctionData, decodeFunctionResult, toHex, parseAbi, type Abi } from 'viem'
import { MultiVaultAbi } from '@0xintuition/protocol'

const RPC = process.env.NEXT_PUBLIC_INTUITION_RPC_URL ?? 'https://testnet.rpc.intuition.systems/http'
const MULTIVAULT = '0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91'
const FEE_PROXY = '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41'
/** Luda — is skilled in — Knowledge / Productivity: a live triple with one person on curve 1. */
const TRIPLE = '0x54c64639c1f937890f5f67e65e9bcc708c5c6cce7cb9118c705c235c1fc94f75'
const NOBODY = '0x00000000000000000000000000000000a11ce015' // no key exists for this address
const TRUST_CURVE_ID = 2n
const AMOUNT = parseEther('0.04')

const FeeProxyAbi = parseAbi([
  'function deposit(address receiver, bytes32 termId, uint256 curveId, uint256 minShares) payable returns (uint256 shares)',
  'function depositFixedFee() view returns (uint256)',
  'function depositPercentageFee() view returns (uint256)',
])

const client = createPublicClient({ transport: http(RPC) })
const f = (wei: bigint) => formatEther(wei)

async function main() {
  const block = await client.getBlockNumber()
  const [fixedFee, bps] = await Promise.all([
    client.readContract({ address: FEE_PROXY, abi: FeeProxyAbi, functionName: 'depositFixedFee' }),
    client.readContract({ address: FEE_PROXY, abi: FeeProxyAbi, functionName: 'depositPercentageFee' }),
  ])
  const value = AMOUNT + (AMOUNT * bps) / 10_000n + fixedFee
  const [previewShares] = await client.readContract({ address: MULTIVAULT, abi: MultiVaultAbi, functionName: 'previewDeposit', args: [TRIPLE, TRUST_CURVE_ID, AMOUNT] }) as readonly [bigint, bigint]
  const minShares = previewShares * 98n / 100n // the app's 2% slippage guard

  const mv = MultiVaultAbi as Abi, fp = FeeProxyAbi as Abi
  const calls: Array<{ to: string; abi: Abi; fn: string; args: unknown[]; value: bigint }> = [
    { to: MULTIVAULT, abi: mv, fn: 'approve', args: [FEE_PROXY, 1], value: 0n },
    { to: FEE_PROXY, abi: fp, fn: 'deposit', args: [NOBODY, TRIPLE, TRUST_CURVE_ID, minShares], value },
    { to: MULTIVAULT, abi: mv, fn: 'getShares', args: [NOBODY, TRIPLE, 2n], value: 0n },
    { to: MULTIVAULT, abi: mv, fn: 'getShares', args: [NOBODY, TRIPLE, 1n], value: 0n },
    { to: MULTIVAULT, abi: mv, fn: 'previewRedeem', args: [TRIPLE, TRUST_CURVE_ID, previewShares], value: 0n },
  ]
  const result = await client.request({
    method: 'eth_simulateV1' as never,
    params: [{
      blockStateCalls: [{
        stateOverrides: { [NOBODY]: { balance: toHex(parseEther('1')) } },
        calls: calls.map((c) => ({ from: NOBODY, to: c.to, value: toHex(c.value), data: encodeFunctionData({ abi: c.abi, functionName: c.fn, args: c.args }) })),
      }],
      validation: false,
    }, 'latest'] as never,
  }) as Array<{ calls: Array<{ status: string; returnData: `0x${string}`; gasUsed: `0x${string}` }> }>
  const out = result[0].calls
  if (out.some((c) => c.status !== '0x1')) throw new Error(`a simulated call reverted: ${JSON.stringify(out)}`)
  const decode = (i: number) => decodeFunctionResult({ abi: calls[i].abi, functionName: calls[i].fn, data: out[i].returnData }) as unknown
  const shares = decode(1) as bigint
  const [redeemNow] = decode(4) as readonly [bigint, bigint]

  console.log(`testnet 13579, block ${block}; FeeProxy fee: ${f(fixedFee)} tTRUST fixed + ${bps} bps`)
  console.log(`FeeProxy.deposit(receiver, triple, curveId 2, minShares) with ${f(AMOUNT)} tTRUST (value sent ${f(value)})`)
  console.log(`  shares the receiver gets on curve 2: ${f(shares)} (${shares} wei)`)
  console.log(`  receiver's shares on curve 2 after: ${f(decode(2) as bigint)}; on curve 1: ${f(decode(3) as bigint)}`)
  console.log(`  if redeemed right away (previewRedeem, after fees): ${f(redeemNow)} tTRUST`)
  console.log(`  gas used by the deposit: ${parseInt(out[1].gasUsed, 16)}`)
  console.log('Nothing was signed or sent.')
}

main().catch((err) => { console.error(err); process.exit(1) })
