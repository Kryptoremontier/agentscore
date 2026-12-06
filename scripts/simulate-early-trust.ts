/**
 * Etap 10a: the trust dialog's two amounts, from the app's own reader — read-only.
 *
 *   node --experimental-strip-types --no-warnings scripts/simulate-early-trust.ts
 *
 * Runs lib/early-trust.ts previewEarlyTrust against the live testnet for one person after another
 * (each on top of the ones before, inside one simulation), so the amounts can be compared with
 * docs/NEW_CORE_PLAN.md §7.6. NOTHING IS SIGNED OR SENT.
 */
import { createPublicClient, http, parseEther, formatEther, encodeFunctionData, decodeFunctionResult, toHex, type Abi, type PublicClient } from 'viem'
import { MultiVaultAbi, BondingCurveRegistryAbi } from '@0xintuition/protocol'

const RPC = process.env.NEXT_PUBLIC_INTUITION_RPC_URL ?? 'https://testnet.rpc.intuition.systems/http'
const MULTIVAULT = '0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91' as const
/** Luda — is skilled in — Knowledge / Productivity: a live triple, nobody on curve 2 yet. */
const TRIPLE = '0x54c64639c1f937890f5f67e65e9bcc708c5c6cce7cb9118c705c235c1fc94f75' as const
const AMOUNT = parseEther('0.04')
const PEOPLE = 11
const who = (i: number) => `0x00000000000000000000000000000000a11ce${String(i).padStart(3, '0')}` as `0x${string}` // no keys exist

const client = createPublicClient({ transport: http(RPC) }) as PublicClient
const mv = MultiVaultAbi as Abi, reg = BondingCurveRegistryAbi as Abi
const f = (wei: bigint) => Number(formatEther(wei)).toFixed(6)

async function main() {
  const block = await client.getBlockNumber()
  const cfg = await client.readContract({ address: MULTIVAULT, abi: mv, functionName: 'getBondingCurveConfig' }) as { registry: `0x${string}` } | readonly [`0x${string}`, bigint]
  const registry = Array.isArray(cfg) ? cfg[0] : (cfg as { registry: `0x${string}` }).registry
  type C = { from: string; to: string; abi: Abi; fn: string; args: unknown[]; value: bigint }
  const calls: C[] = []
  const overrides: Record<string, { balance: string }> = {}
  for (let i = 1; i <= PEOPLE; i++) {
    overrides[who(i)] = { balance: toHex(parseEther('1')) }
    calls.push({ from: who(i), to: MULTIVAULT, abi: mv, fn: 'deposit', args: [who(i), TRIPLE, 2n, 0n], value: AMOUNT })
  }
  const run = async (list: C[]) => {
    const r = await client.request({ method: 'eth_simulateV1' as never, params: [{ blockStateCalls: [{ stateOverrides: overrides, calls: list.map((c) => ({ from: c.from, to: c.to, value: toHex(c.value), data: encodeFunctionData({ abi: c.abi, functionName: c.fn, args: c.args }) })) }], validation: false }, toHex(block)] as never }) as Array<{ calls: Array<{ status: string; returnData: `0x${string}` }> }>
    if (r[0].calls.some((c) => c.status !== '0x1')) throw new Error('a simulated call reverted')
    return r[0].calls.map((c, i) => decodeFunctionResult({ abi: list[i].abi, functionName: list[i].fn, data: c.returnData }) as unknown)
  }
  const shares = (await run(calls)) as bigint[]
  console.log(`testnet 13579, block ${block}. ${PEOPLE} people, ${formatEther(AMOUNT)} tTRUST each, curve 2, one after another.`)
  console.log('person  shares      redeem right away   if everyone before redeems first   (the dialog\'s two amounts when that person signs)')
  for (let k = 1; k <= PEOPLE; k++) {
    // The state right after person k deposited: the dialog's reads for person k.
    const upTo = calls.slice(0, k)
    const out = await run([
      ...upTo,
      { from: who(k), to: MULTIVAULT, abi: mv, fn: 'previewRedeem', args: [TRIPLE, 2n, shares[k - 1]], value: 0n },
      { from: who(k), to: MULTIVAULT, abi: mv, fn: 'convertToAssets', args: [TRIPLE, 2n, shares[k - 1]], value: 0n },
    ])
    const [net] = out[k] as readonly [bigint, bigint]
    const gross = out[k + 1] as bigint
    const bottom = await client.readContract({ address: registry, abi: reg, functionName: 'previewRedeem', args: [shares[k - 1], shares[k - 1], 0n, 2n] }) as bigint
    console.log(`${String(k).padStart(4)}    ${f(shares[k - 1])}    ${f(net)}            ${f((bottom * net) / gross)}`)
  }
  // What the first person's position pays once all eleven are in (the plan's 0.0611).
  const after = await run([...calls, { from: who(1), to: MULTIVAULT, abi: mv, fn: 'previewRedeem', args: [TRIPLE, 2n, shares[0]], value: 0n }])
  console.log(`the 1st person, after the other ${PEOPLE - 1} came: redeem now ${f((after[PEOPLE] as readonly [bigint, bigint])[0])} tTRUST`)
  // PnL (lib/pnl-engine.ts): a position's value is the contract's previewRedeem, not shares × price.
  // With three people in, the first person's position, both ways.
  const three = calls.slice(0, 3)
  const pnl = await run([
    ...three,
    { from: who(1), to: MULTIVAULT, abi: mv, fn: 'currentSharePrice', args: [TRIPLE, 2n], value: 0n },
    { from: who(1), to: MULTIVAULT, abi: mv, fn: 'previewRedeem', args: [TRIPLE, 2n, shares[0]], value: 0n },
    { from: who(3), to: MULTIVAULT, abi: mv, fn: 'previewRedeem', args: [TRIPLE, 2n, shares[2]], value: 0n },
  ])
  const price = pnl[3] as bigint
  for (const [label, held, out] of [['1st', shares[0], pnl[4]], ['3rd', shares[2], pnl[5]]] as const) {
    const [value] = out as readonly [bigint, bigint]
    console.log(`the ${label} of 3: shares ${held} wei · share price ${price} wei · shares × price ${(held * price) / 10n ** 18n} wei · previewRedeem ${value} wei`)
  }
  console.log('Nothing was signed or sent.')
}
main().catch((err) => { console.error(err); process.exit(1) })
