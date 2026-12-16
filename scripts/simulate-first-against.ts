/**
 * Etap 11: the first Against on a statement — read-only.
 *
 *   node --experimental-strip-types --no-warnings scripts/simulate-first-against.ts
 *   node --experimental-strip-types --no-warnings scripts/simulate-first-against.ts <address | subject term id> [context term id]
 *
 * Against = a deposit on the statement's counter-triple, on the trust curve (curve 2), through the
 * FeeProxy. Runs, inside one simulated block on top of the live testnet (eth_simulateV1), the exact
 * calls the app sends for it (lib/against-service.ts), and prints each step's gas and what it carries.
 * Which steps there are is the contract's answer, not this file's:
 *
 *   A. the statement exists and its side on curve 2 was opened before
 *        1. FeeProxy.deposit(receiver, counter, 2, minShares)                    one signature
 *   B. the statement exists, nobody ever deposited on curve 2 (people trusted it before Etap 10a):
 *      the contract refuses A with MultiVault_CannotDirectlyInitializeCounterTriple, so
 *        1. FeeProxy.deposit(receiver, statement, 2, 0)     the smallest deposit the vault takes
 *        2. MultiVault.redeem(receiver, statement, 2, shares, 0)                 straight to MultiVault
 *        3. FeeProxy.deposit(receiver, counter, 2, minShares)                    three signatures
 *   C. nobody has made the statement yet (a new item, or a new trust context)
 *        0. FeeProxy.createAtoms(receiver, [atom data], [0], 1)                  only when the item is new
 *        1. FeeProxy.createTriples(receiver, [s], [p], [o], [0], 2)              the statement, nothing deposited
 *        2. FeeProxy.deposit(receiver, counter, 2, minShares)
 *      when the contract takes that (testnet since 2026-12-15 21:17 UTC); when it refuses step 2 as
 *      in B, the statement is created with the opening deposit on it and redeemed before the Against.
 *
 * The opening deposit is the contract's `generalConfig().minDeposit`, read here as the app reads it
 * (Etap 14g): it was a constant, 0.001, until the minimum became 0.01 and every first Against failed.
 * `FORCE_OPENING=1` prints path C with the opening deposit and its redeem even when the contract
 * does not ask for them (what the 3- and 4-signature paths would cost).
 *
 * and `MultiVault.approve(FeeProxy, DEPOSIT)` before the first of them, once per wallet.
 *
 * With no argument it runs three subjects: a seed item nobody has spoken about (C), the seed item
 * with a statement on curve 2 (A) and an agent whose statement is on curve 1 only (B).
 * NOTHING IS SIGNED OR SENT: the account below has no key.
 */
import { createPublicClient, http, parseEther, formatEther, encodeFunctionData, decodeFunctionResult, decodeErrorResult, stringToHex, toHex, parseAbi, type Abi, type PublicClient } from 'viem'
import { MultiVaultAbi } from '@0xintuition/protocol'

type ItemAddressModule = typeof import('../src/lib/item-address')
const itemAddressFile = new URL('../src/lib/item-address.ts', import.meta.url).href

const RPC = process.env.NEXT_PUBLIC_INTUITION_RPC_URL ?? 'https://testnet.rpc.intuition.systems/http'
const MULTIVAULT = '0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91' as const
const FEE_PROXY = '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41' as const
const IS_SKILLED_IN = '0xe332e7d663cda20970d2e9a9278b6a5be9575c0514379e8574aa61203c549103' as const
/** AI / Coding. */
const AI_CODING = '0x0caa623ae3f31ffaa9bf4e27acd1c25d1f7fe3a141145fd77c82cd21b4f59226' as const
/** The dialog's default amount (lib/agent-tier.ts DEFAULT_TRUST_AMOUNT). */
const AMOUNT = parseEther('0.04')
/** The deposit that opens the statement's side on curve 2: the contract's minimum deposit, read in main(). */
let OPENING = 0n
const FORCE_OPENING = process.env.FORCE_OPENING === '1'
const TRUST_CURVE = 2n
const ACCOUNT = '0x00000000000000000000000000000000a11ce102' as const // no key exists

const DEFAULTS: Array<[string, string]> = [
  ['github.com/modelcontextprotocol/servers', AI_CODING],
  ['github.com/intuition-box/ARP', AI_CODING],
  // Luda, an agent people trusted before Etap 10a: the statement has positions on curve 1 only.
  ['0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a', AI_CODING],
]

const proxy = parseAbi([
  'function createAtoms(address receiver, bytes[] data, uint256[] assets, uint256 curveId) payable returns (bytes32[])',
  'function createTriples(address receiver, bytes32[] subjectIds, bytes32[] predicateIds, bytes32[] objectIds, uint256[] assets, uint256 curveId) payable returns (bytes32[])',
  'function deposit(address receiver, bytes32 termId, uint256 curveId, uint256 minShares) payable returns (uint256)',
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

type Call = { to: `0x${string}`; abi: Abi; fn: string; args: unknown[]; value: bigint; label?: string }
type Ran = { ok: true; gas: bigint; out: unknown } | { ok: false; gas: bigint; error: string }

const read = <T,>(address: `0x${string}`, abi: Abi, functionName: string, args: unknown[] = []) =>
  client.readContract({ address, abi, functionName, args }) as Promise<T>

/** The calls, in order, in one simulated block. A reverted call is an answer here, not an exception. */
async function run(block: bigint, list: Call[]): Promise<Ran[]> {
  const r = await client.request({
    method: 'eth_simulateV1' as never,
    params: [{
      blockStateCalls: [{
        stateOverrides: { [ACCOUNT]: { balance: toHex(parseEther('1')) } },
        calls: list.map((c) => ({ from: ACCOUNT, to: c.to, value: toHex(c.value), data: encodeFunctionData({ abi: c.abi, functionName: c.fn, args: c.args }) })),
      }],
      validation: false,
    }, toHex(block)] as never,
  }) as Array<{ calls: Array<{ status: string; returnData: `0x${string}`; gasUsed: `0x${string}`; error?: { message?: string; data?: `0x${string}` } }> }>
  return r[0].calls.map((c, i) => {
    const gas = BigInt(c.gasUsed)
    if (c.status === '0x1') return { ok: true, gas, out: decodeFunctionResult({ abi: list[i].abi, functionName: list[i].fn, data: c.returnData }) as unknown }
    const data = c.error?.data ?? c.returnData
    let error = c.error?.message ?? 'reverted'
    try { error = decodeErrorResult({ abi: mv, data }).errorName } catch { /* not a MultiVault error: keep the node's message */ }
    return { ok: false, gas, error }
  })
}

async function one(subjectArg: string, context: `0x${string}`, block: bigint, fees: { fixedFee: bigint; bps: bigint; atomCost: bigint; tripleCost: bigint }) {
  const { parseItemAddress } = await import(itemAddressFile) as ItemAddressModule
  let subject: `0x${string}`
  let atomUri: string | null = null
  let name = subjectArg
  if (/^0x[0-9a-fA-F]{64}$/.test(subjectArg)) {
    subject = subjectArg as `0x${string}`
  } else {
    const parsed = parseItemAddress(subjectArg)
    if (parsed.status !== 'item') throw new Error(`not an address: ${subjectArg}`)
    subject = parsed.item.atomId
    atomUri = parsed.item.atomUri
    name = parsed.item.address
  }
  const [atomExists, tripleId] = await Promise.all([
    read<boolean>(MULTIVAULT, mv, 'isTermCreated', [subject]),
    read<`0x${string}`>(MULTIVAULT, mv, 'calculateTripleId', [subject, IS_SKILLED_IN, context]),
  ])
  const [tripleExists, counterId] = await Promise.all([
    read<boolean>(MULTIVAULT, mv, 'isTermCreated', [tripleId]),
    read<`0x${string}`>(MULTIVAULT, mv, 'getCounterIdFromTripleId', [tripleId]),
  ])
  console.log('')
  console.log(`── ${name} ──`)
  console.log(`subject   ${subject}  (atom exists: ${atomExists})`)
  console.log(`statement ${tripleId}  (exists: ${tripleExists})`)
  console.log(`counter   ${counterId}`)
  if (!atomExists && !atomUri) throw new Error('a subject with no atom needs its address, not a term id')

  // What each call carries is the FeeProxy's own answer (Etap 14i, lib/intuition.ts feeProxyCreationQuote /
  // feeProxyDepositQuote): its fee is on what is deposited, never on a creation cost.
  const creation = (cost: bigint, deposit: bigint) => read<bigint>(FEE_PROXY, proxy, 'getTotalCreationCost', [deposit > 0n ? 1n : 0n, deposit, cost + deposit])
  const depositing = (amount: bigint) => read<bigint>(FEE_PROXY, proxy, 'getTotalDepositCost', [amount])
  const [againstValue, atomValue, bareTripleValue, openedTripleValue, openingValue] = await Promise.all([
    depositing(AMOUNT), creation(fees.atomCost, 0n), creation(fees.tripleCost, 0n), creation(fees.tripleCost, OPENING), depositing(OPENING),
  ])
  const approve: Call = { to: MULTIVAULT, abi: mv, fn: 'approve', args: [FEE_PROXY, 1], value: 0n, label: 'approve FeeProxy (once per wallet)' }
  const against: Call = { to: FEE_PROXY, abi: proxy, fn: 'deposit', args: [ACCOUNT, counterId, TRUST_CURVE, 0n], value: againstValue, label: 'deposit — Against on curve 2' }
  const sharesOf = (term: `0x${string}`): Call => ({ to: MULTIVAULT, abi: mv, fn: 'getShares', args: [ACCOUNT, term, TRUST_CURVE], value: 0n })

  let steps: Call[]
  let shape: string
  if (!tripleExists) {
    shape = atomExists ? 'C: the statement does not exist yet' : 'C: the item and the statement do not exist yet'
    const createAtom: Call[] = !atomExists ? [{ to: FEE_PROXY, abi: proxy, fn: 'createAtoms', args: [ACCOUNT, [stringToHex(atomUri!)], [0n], 1n], value: atomValue, label: 'createAtoms — the item' }] : []
    // With nothing deposited the contract still refuses the counter-triple: asked, and printed.
    const empty = await run(block, [approve, ...createAtom,
      { to: FEE_PROXY, abi: proxy, fn: 'createTriples', args: [ACCOUNT, [subject], [IS_SKILLED_IN], [context], [0n], TRUST_CURVE], value: bareTripleValue },
      against])
    const emptyOk = empty[empty.length - 1].ok
    console.log(`createTriples with nothing deposited, then Against: ${emptyOk ? 'accepted' : (empty[empty.length - 1] as { error: string }).error}`)
    if (emptyOk && !FORCE_OPENING) {
      shape += '; the contract takes the Against right after'
      steps = [...createAtom,
        { to: FEE_PROXY, abi: proxy, fn: 'createTriples', args: [ACCOUNT, [subject], [IS_SKILLED_IN], [context], [0n], TRUST_CURVE], value: bareTripleValue, label: 'createTriples — the statement, nothing deposited' },
        against]
    } else {
    const create: Call = { to: FEE_PROXY, abi: proxy, fn: 'createTriples', args: [ACCOUNT, [subject], [IS_SKILLED_IN], [context], [OPENING], TRUST_CURVE], value: openedTripleValue, label: `createTriples — the statement, ${f(OPENING)} on curve 2` }
    const created = await run(block, [approve, ...createAtom, create, sharesOf(tripleId)])
    const last = created[created.length - 1]
    if (!last.ok) throw new Error(`createTriples: ${(created[created.length - 2] as { error?: string }).error}`)
    const shares = last.out as bigint
    steps = [
      ...createAtom,
      create,
      { to: MULTIVAULT, abi: mv, fn: 'redeem', args: [ACCOUNT, tripleId, TRUST_CURVE, shares, 0n], value: 0n, label: 'redeem — all of it, straight to MultiVault' },
      against,
    ]
    const skipped = await run(block, [approve, ...createAtom, create, against])
    console.log(`without the redeem the last step answers: ${skipped[skipped.length - 1].ok ? 'accepted' : (skipped[skipped.length - 1] as { error: string }).error}`)
    }
  } else {
    const direct = await run(block, [approve, against])
    if (direct[1].ok) {
      shape = 'A: the contract takes the deposit as it is'
      steps = [against]
    } else if (direct[1].error === 'MultiVault_CannotDirectlyInitializeCounterTriple') {
      shape = `B: the contract refuses the deposit (${direct[1].error}); the statement's side on curve 2 is opened first`
      const opening: Call = { to: FEE_PROXY, abi: proxy, fn: 'deposit', args: [ACCOUNT, tripleId, TRUST_CURVE, 0n], value: openingValue, label: `deposit — ${f(OPENING)} on the statement, curve 2` }
      const opened = await run(block, [approve, opening, sharesOf(tripleId)])
      if (!opened[2].ok) throw new Error(`opening deposit: ${(opened[1] as { error?: string }).error}`)
      const shares = opened[2].out as bigint
      steps = [
        opening,
        { to: MULTIVAULT, abi: mv, fn: 'redeem', args: [ACCOUNT, tripleId, TRUST_CURVE, shares, 0n], value: 0n, label: 'redeem — all of it, straight to MultiVault' },
        against,
      ]
      // And what the contract says when the middle step is left out.
      const skipped = await run(block, [approve, opening, against])
      console.log(`without the redeem the last step answers: ${skipped[2].ok ? 'accepted' : skipped[2].error}`)
    } else {
      throw new Error(`the contract refused the deposit: ${direct[1].error}`)
    }
  }

  const all = [approve, ...steps]
  const out = await run(block, [...all, sharesOf(counterId), sharesOf(tripleId)])
  out.slice(0, all.length).forEach((r, i) => { if (!r.ok) throw new Error(`simulated ${all[i].fn} reverted: ${r.error}`) })
  const shares = (out[all.length] as { out: bigint }).out
  const sharesFor = (out[all.length + 1] as { out: bigint }).out
  const after = await run(block, [...all,
    { to: MULTIVAULT, abi: mv, fn: 'previewRedeem', args: [counterId, TRUST_CURVE, shares], value: 0n },
    ...(steps.some((s) => s.fn === 'redeem') ? [{ to: MULTIVAULT, abi: mv, fn: 'previewRedeem', args: [tripleId, TRUST_CURVE, (steps.find((s) => s.fn === 'redeem')!.args[3]) as bigint], value: 0n } as Call] : []),
  ])
  const [redeemNow] = (after[all.length] as { out: readonly [bigint, bigint] }).out

  console.log(shape)
  console.log('step                                                gas used     value sent (tTRUST)')
  all.forEach((c, i) => console.log(`${i}  ${(c.label ?? c.fn).padEnd(46)} ${String(out[i].gas).padStart(9)}     ${f(c.value)}`))
  const sent = steps.reduce((sum, s) => sum + s.value, 0n)
  const gas = all.reduce((sum, _s, i) => sum + out[i].gas, 0n)
  const redeemStep = steps.findIndex((s) => s.fn === 'redeem')
  // What the redeem in the middle pays back: asked of the contract in the state right before it.
  let back = 0n
  if (redeemStep >= 0) {
    const before = await run(block, [approve, ...steps.slice(0, redeemStep), { to: MULTIVAULT, abi: mv, fn: 'previewRedeem', args: [tripleId, TRUST_CURVE, steps[redeemStep].args[3] as bigint], value: 0n }])
    back = ((before[before.length - 1] as { out: readonly [bigint, bigint] }).out)[0]
  }
  console.log(`signatures: ${steps.length}${' (plus the one-time approval)'}   gas, all steps: ${gas}`)
  console.log(`leaves the wallet: ${f(sent)} tTRUST${back > 0n ? `, the redeem returns ${f(back)}: ${f(sent - back)} tTRUST in the end` : ''}, plus gas`)
  console.log(`  of it the amount against: ${f(AMOUNT)}; everything else (fees, creation, opening the side): ${f(sent - back - AMOUNT)}`)
  console.log(`after: ${shares} wei of shares on the counter-triple (curve 2), ${sharesFor} on the statement itself`)
  console.log(`       if the person redeems right away: ${f(redeemNow)} tTRUST`)
}

async function main() {
  const general = await read<readonly unknown[]>(MULTIVAULT, mv, 'generalConfig')
  OPENING = general[4] as bigint
  const [block, fixedFee, bps, atomCost, tripleCost, gasPrice] = await Promise.all([
    client.getBlockNumber(),
    read<bigint>(FEE_PROXY, proxy, 'depositFixedFee'),
    read<bigint>(FEE_PROXY, proxy, 'depositPercentageFee'),
    read<bigint>(FEE_PROXY, proxy, 'getAtomCost'),
    read<bigint>(FEE_PROXY, proxy, 'getTripleCost'),
    client.getGasPrice(),
  ])
  console.log(`testnet 13579, block ${block}; gas price ${gasPrice} wei`)
  console.log(`fees read from the contract: fixed ${f(fixedFee)}, ${Number(bps) / 100}%; atom ${f(atomCost)}, triple ${f(tripleCost)}`)
  console.log(`minimum deposit read from the contract: ${f(OPENING)} (the opening deposit, when one is needed)`)
  console.log(`the amount against: ${f(AMOUNT)} tTRUST`)
  const targets: Array<[string, string]> = process.argv[2] ? [[process.argv[2], process.argv[3] ?? AI_CODING]] : DEFAULTS
  for (const [subject, context] of targets) await one(subject, context as `0x${string}`, block, { fixedFee, bps, atomCost, tripleCost })
  console.log('')
  console.log('Nothing was signed or sent.')
}
main().catch((err) => { console.error(err); process.exit(1) })
