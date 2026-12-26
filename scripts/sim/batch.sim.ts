/**
 * Etap 16, Part 0: saying it for many tools at once. Read-only.
 *
 *   npm run simulate:batch
 *
 * For 2, 5 and 10 tools it runs, on top of the live testnet and inside one simulated block
 * (`eth_simulateV1`), the batched calls a person's answers would need:
 *
 *   1. FeeProxy.createAtoms(receiver, data[], 0[], 1)        the tools that have no atom, all at once
 *   2. FeeProxy.createTriples(receiver, s[], p[], o[], a[], 2)  the statements nobody made, all at once;
 *      a Trust carries its amount, an Against carries nothing here
 *   3. FeeProxy.depositBatch(receiver, terms[], curves[], amounts[], minShares[])
 *      Trust on statements that exist, and every Against (on the counter-triple)
 *
 * Each step that has nothing to do is left out, so a row's signatures are the steps it needs. The
 * value of each call is the FeeProxy's own answer (`getTotalCreationCost`); that it is exact is
 * checked by sending one wei less, which the contract must refuse. After the steps the contract is
 * asked for the shares of every statement: a batch that ran and left one tool without its statement
 * is a failure here, not a row.
 *
 * NOTHING IS SIGNED OR SENT: the account below has no key, and every request is a read.
 */
import { it } from 'vitest'
import { createPublicClient, http, parseAbi, parseEther, formatEther, encodeFunctionData, decodeFunctionResult, decodeErrorResult, stringToHex, toHex, type Abi, type PublicClient } from 'viem'
import { intuitionTestnet, MultiVaultAbi } from '@0xintuition/protocol'
import { FEE_PROXY_ADDRESS, getMultiVaultAddress } from '../../src/lib/intuition'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN } from '../../src/lib/canonical-domains'
import { DEFAULT_TRUST_WEI } from '../../src/lib/agent-tier'
import { TRUST_CURVE_ID } from '../../src/lib/curves'
import { itemOfAddress } from '../../src/lib/item-address'
import { SEED_ENTRIES } from '../../src/lib/seed-items'

const RPC = process.env.NEXT_PUBLIC_INTUITION_RPC_URL ?? 'https://testnet.rpc.intuition.systems/http'
const GRAPHQL = process.env.NEXT_PUBLIC_INTUITION_GRAPHQL_URL ?? 'https://testnet.intuition.sh/v1/graphql'
const ACCOUNT = '0x00000000000000000000000000000000a11ce116' as const // no key exists
const AMOUNT = DEFAULT_TRUST_WEI
const SIZES = [2, 5, 10]

const proxy = parseAbi([
  'function createAtoms(address receiver, bytes[] data, uint256[] assets, uint256 curveId) payable returns (bytes32[])',
  'function createTriples(address receiver, bytes32[] subjectIds, bytes32[] predicateIds, bytes32[] objectIds, uint256[] assets, uint256 curveId) payable returns (bytes32[])',
  'function depositBatch(address receiver, bytes32[] termIds, uint256[] curveIds, uint256[] assets, uint256[] minShares) payable returns (uint256[])',
  'function getAtomCost() view returns (uint256)',
  'function getTripleCost() view returns (uint256)',
  'function getTotalCreationCost(uint256 depositCount, uint256 totalDeposit, uint256 multiVaultCost) view returns (uint256)',
]) as Abi
const mv = MultiVaultAbi as Abi
const pub = createPublicClient({ chain: intuitionTestnet, transport: http(RPC) }) as PublicClient
const vault = getMultiVaultAddress(intuitionTestnet.id)

/** Packages with no atom on 2026-12-26: npm's own spelling. Checked again on chain below. */
const NEW_TOOLS = [
  'viem', '@0xintuition/protocol', 'wagmi', 'zod', '@tanstack/react-query', 'framer-motion', 'recharts',
  'lucide-react', 'next', 'react', 'react-dom', 'clsx', 'tailwind-merge', 'mcp-handler',
].map((n) => itemOfAddress(`npmjs.com/package/${n}`))

type Hex32 = `0x${string}`
type Call = { to: Hex32; abi: Abi; fn: string; args: unknown[]; value: bigint }
type Side = 'trust' | 'against'
interface Said { subject: Hex32; atomUri: string | null; context: Hex32; triple: Hex32; counter: Hex32; exists: boolean; side: Side }

const read = <T,>(address: Hex32, abi: Abi, functionName: string, args: unknown[] = []) =>
  pub.readContract({ address, abi, functionName, args }) as Promise<T>

async function simulate(block: bigint, list: Call[]) {
  const r = await pub.request({
    method: 'eth_simulateV1' as never,
    params: [{
      blockStateCalls: [{
        stateOverrides: { [ACCOUNT]: { balance: toHex(parseEther('100')) } },
        calls: list.map((c) => ({ from: ACCOUNT, to: c.to, value: toHex(c.value), data: encodeFunctionData({ abi: c.abi, functionName: c.fn, args: c.args }) })),
      }],
      validation: false,
    }, toHex(block)] as never,
  }) as Array<{ calls: Array<{ status: string; returnData: Hex32; gasUsed: Hex32; error?: { message?: string; data?: Hex32 } }> }>
  return r[0].calls.map((c, i) => {
    const gas = BigInt(c.gasUsed)
    if (c.status === '0x1') return { ok: true as const, gas, out: decodeFunctionResult({ abi: list[i].abi, functionName: list[i].fn, data: c.returnData }) as unknown }
    let error = c.error?.message ?? 'reverted'
    try { error = decodeErrorResult({ abi: mv, data: c.error?.data ?? c.returnData }).errorName } catch { /* the node's own words */ }
    return { ok: false as const, gas, error }
  })
}

/**
 * "is skilled in" statements that exist on chain. The ones in the trust contexts come first; there were
 * only 6 on 2026-12-26, so the older ones (a free-text object) fill up to ten: for the contract a deposit
 * on either is the same call.
 */
async function existingStatements(): Promise<Array<{ subject: Hex32; context: Hex32; triple: Hex32 }>> {
  const res = await fetch(GRAPHQL, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      query: 'query($p:String!,$o:[String!]!){mine:triples(where:{predicate_id:{_eq:$p},object_id:{_in:$o}},order_by:{term_id:asc},limit:40){term_id subject_id object_id} older:triples(where:{predicate_id:{_eq:$p},object_id:{_nin:$o}},order_by:{term_id:asc},limit:20){term_id subject_id object_id}}',
      variables: { p: IS_SKILLED_IN.termId, o: CANONICAL_DOMAINS_REGISTRY.map((d) => d.termId) },
    }),
  })
  const body = await res.json() as { data: Record<'mine' | 'older', Array<{ term_id: Hex32; subject_id: Hex32; object_id: Hex32 }>> }
  return [...body.data.mine, ...body.data.older].map((t) => ({ triple: t.term_id, subject: t.subject_id, context: t.object_id }))
}

const rows: string[][] = []

async function scenario(name: string, block: bigint, said: Said[], costs: { atom: bigint; triple: bigint }) {
  const quote = (deposits: bigint[], creation: bigint) => {
    const total = deposits.reduce((a, b) => a + b, 0n)
    return read<bigint>(FEE_PROXY_ADDRESS, proxy, 'getTotalCreationCost', [BigInt(deposits.filter((d) => d > 0n).length), total, creation + total])
  }
  const steps: Array<Call & { short: string }> = []
  const newAtoms = said.filter((s) => s.atomUri)
  if (newAtoms.length) steps.push({
    to: FEE_PROXY_ADDRESS, abi: proxy, fn: 'createAtoms', short: `${newAtoms.length} atoms`,
    args: [ACCOUNT, newAtoms.map((s) => stringToHex(s.atomUri!)), newAtoms.map(() => 0n), 1n],
    value: await quote([], costs.atom * BigInt(newAtoms.length)),
  })
  const make = said.filter((s) => !s.exists)
  if (make.length) {
    const amounts = make.map((s) => (s.side === 'trust' ? AMOUNT : 0n))
    steps.push({
      to: FEE_PROXY_ADDRESS, abi: proxy, fn: 'createTriples', short: `${make.length} statements`,
      args: [ACCOUNT, make.map((s) => s.subject), make.map(() => IS_SKILLED_IN.termId), make.map((s) => s.context), amounts, TRUST_CURVE_ID],
      value: await quote(amounts, costs.triple * BigInt(make.length)),
    })
  }
  const put = said.filter((s) => s.exists || s.side === 'against')
  if (put.length) steps.push({
    to: FEE_PROXY_ADDRESS, abi: proxy, fn: 'depositBatch', short: `${put.length} deposits`,
    args: [ACCOUNT, put.map((s) => (s.side === 'trust' ? s.triple : s.counter)), put.map(() => TRUST_CURVE_ID), put.map(() => AMOUNT), put.map(() => 0n)],
    value: await quote(put.map(() => AMOUNT), 0n),
  })

  const approve: Call = { to: vault, abi: mv, fn: 'approve', args: [FEE_PROXY_ADDRESS, 1], value: 0n }
  const shares: Call[] = said.map((s) => ({ to: vault, abi: mv, fn: 'getShares', args: [ACCOUNT, s.side === 'trust' ? s.triple : s.counter, TRUST_CURVE_ID], value: 0n }))
  const [out, ...short] = await Promise.all([
    simulate(block, [approve, ...steps, ...shares]),
    // One wei less on each step in turn: refused, or the value was more than the contract needs.
    ...steps.map((s, i) => simulate(block, [approve, ...steps.slice(0, i), { ...s, value: s.value - 1n }]).then((r) => r[r.length - 1].ok)),
  ])
  const failed = steps.map((s, i) => ({ s, r: out[i + 1] })).find((x) => !x.r.ok)
  const count = String(said.length)
  if (failed) {
    rows.push([name, count, '-', '-', '-', `REFUSED at ${failed.s.fn}: ${(failed.r as { error: string }).error}`])
    return
  }
  const got = out.slice(1 + steps.length)
  const missing = got.filter((g) => !g.ok || (g.out as bigint) === 0n).length
  const total = steps.reduce((a, s) => a + s.value, 0n)
  const gas = steps.map((_, i) => out[i + 1].gas)
  rows.push([
    name, count, String(steps.length), formatEther(total), gas.reduce((a, b) => a + b, 0n).toLocaleString('en-US'),
    `${steps.map((s, i) => `${s.fn} (${s.short}, ${gas[i].toLocaleString('en-US')} gas)`).join(' → ')}${missing ? `; ${missing} STATEMENTS LEFT WITH NO SHARES` : ''}${short.some(Boolean) ? '; ONE WEI LESS WAS ACCEPTED' : ''}`,
  ])
}

it('many tools at once (read-only, nothing sent)', async () => {
  const [block, atom, triple, existing] = await Promise.all([
    pub.getBlock(), read<bigint>(FEE_PROXY_ADDRESS, proxy, 'getAtomCost'), read<bigint>(FEE_PROXY_ADDRESS, proxy, 'getTripleCost'), existingStatements(),
  ])
  const at = block.number!
  const created = (id: Hex32) => read<boolean>(vault, mv, 'isTermCreated', [id])
  const say = async (subject: Hex32, context: Hex32, atomUri: string | null): Promise<Said> => {
    const id = await read<Hex32>(vault, mv, 'calculateTripleId', [subject, IS_SKILLED_IN.termId, context])
    const [exists, counter] = await Promise.all([created(id), read<Hex32>(vault, mv, 'getCounterIdFromTripleId', [id])])
    return { subject, context, atomUri, triple: id, counter, exists, side: 'trust' }
  }
  const design = CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === 'Design / Creative')!.termId
  const coding = CANONICAL_DOMAINS_REGISTRY[0].termId

  const first = (await Promise.all(SEED_ENTRIES.slice(0, 16).map(async (s) => ((await created(s.item.atomId)) ? say(s.item.atomId, design, null) : null)))).filter((s): s is Said => !!s && !s.exists)
  const there = (await Promise.all(existing.map((e) => say(e.subject, e.context, null)))).filter((s) => s.exists)
  const fresh = (await Promise.all(NEW_TOOLS.map(async (t) => ((await created(t.atomId)) ? null : say(t.atomId, coding, t.atomUri))))).filter((s): s is Said => s !== null)
  console.log(`testnet 13579, block ${at}, ${new Date().toISOString()}; block gas limit ${block.gasLimit.toLocaleString('en-US')}, gas price ${await pub.getGasPrice()} wei`)
  console.log(`atom ${formatEther(atom)}, statement ${formatEther(triple)}, ${formatEther(AMOUNT)} behind each answer`)
  console.log(`found on chain: ${first.length} tools without the statement, ${there.length} statements, ${fresh.length} tools without an atom`)
  if (first.length < 10 || there.length < 10 || fresh.length < 10) throw new Error('not enough real cases for ten tools')

  const against = (list: Said[]) => list.map((s) => ({ ...s, side: 'against' as const }))
  const every = (n: number) => { // existing, new statement, new tool, in turn
    const from = [there, first, fresh]
    return Array.from({ length: n }, (_, i) => from[i % 3][Math.floor(i / 3)])
  }
  const jobs: Array<[string, Said[]]> = []
  for (const n of SIZES) jobs.push(['first Trust on each (tools exist)', first.slice(0, n)])
  for (const n of SIZES) jobs.push(['Trust on statements that exist', there.slice(0, n)])
  for (const n of SIZES) jobs.push(['first Trust, tools with no atom', fresh.slice(0, n)])
  for (const n of SIZES) jobs.push(['a mix of the three', every(n)])
  for (const n of SIZES) jobs.push(['the mix, every second one Against', every(n).map((s, i) => (i % 2 ? { ...s, side: 'against' as const } : s))])
  for (const n of SIZES) jobs.push(['Against only, tools with no atom', against(fresh.slice(0, n))])
  for (const [name, said] of jobs) await scenario(name, at, said, { atom, triple })

  console.log('')
  console.log('| case | tools | signatures | total tTRUST | gas used | how |')
  console.log('|---|---|---|---|---|---|')
  for (const r of rows) console.log(`| ${r.join(' | ')} |`)
  console.log('')
  console.log('Gas aside, and without the one approval a wallet gives the FeeProxy once. Nothing was signed or sent.')
})
