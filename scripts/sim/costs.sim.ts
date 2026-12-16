/**
 * Etap 14g: what leaves the wallet, for every way of saying Trust or Against. Read-only.
 *
 *   npm run simulate:costs
 *
 * It runs the app's OWN code against the live testnet: the plan and the cost the dialog shows
 * before signing (lib/attest-service.ts `previewAttestCost`, lib/against-service.ts
 * `resolveAgainstPlan` / `previewAgainstCost`), with the contract's minimum deposit, creation costs
 * and the FeeProxy's fee read from the chain, and the plans' simulated steps run with
 * `eth_simulateV1` on top of the latest block. So the table printed is the table of the dialog.
 *
 * NOTHING IS SIGNED OR SENT: the account below has no key, and every request is a read.
 * (scripts/simulate-first-against.ts and simulate-first-statement.ts send the same steps through
 * the FeeProxy inside one simulated block; their totals are the same, to the wei.)
 */
import { it } from 'vitest'
import { createPublicClient, http, formatEther, type PublicClient } from 'viem'
import { intuitionTestnet } from '@0xintuition/protocol'
import { getContractMinimums, getFeeConfig } from '../../src/lib/intuition'
import { resolveAttestPlan, previewAttestCost, type ItemSubject } from '../../src/lib/attest-service'
import { resolveAgainstPlan, previewAgainstCost, againstSignatureCount, type AgainstPlan } from '../../src/lib/against-service'
import { CANONICAL_DOMAINS_REGISTRY } from '../../src/lib/canonical-domains'
import { DEFAULT_TRUST_WEI, DUST_FLOOR_DEPOSIT_WEI, AGENT_TIER_LADDER } from '../../src/lib/agent-tier'
import { itemOfAddress } from '../../src/lib/item-address'

const RPC = process.env.NEXT_PUBLIC_INTUITION_RPC_URL ?? 'https://testnet.rpc.intuition.systems/http'
const ACCOUNT = '0x00000000000000000000000000000000a11ce103' as const // no key exists
const pub = createPublicClient({ chain: intuitionTestnet, transport: http(RPC) }) as PublicClient
const context = (label: string) => CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === label)!
const f = (wei: bigint) => formatEther(wei)

/** A statement on curve 2 exists (the ARP repository, AI / Coding); the same tool in a context nobody chose; a seed with no atom. */
const EXISTS = { address: 'github.com/intuition-box/ARP', context: 'AI / Coding' }
const NEW_CONTEXT = { address: 'github.com/intuition-box/ARP', context: 'Design / Creative' }
const NEW_ITEM = { address: 'github.com/modelcontextprotocol/servers', context: 'AI / Coding' }

const rows: string[][] = []
const row = (name: string, signatures: number, creation: bigint, fee: bigint, opening: bigint, out: bigint, back: bigint, note = '') =>
  rows.push([name, String(signatures), f(DEFAULT_TRUST_WEI), f(creation), f(fee), opening ? f(opening) : '-', f(out), back ? f(back) : '-', f(out - back), `${Number((creation * 1000n) / (out - back)) / 10}%`, note])

async function trust(name: string, t: { address: string; context: string }) {
  const item = itemOfAddress(t.address)
  const subject: ItemSubject = { address: item.address, atomUri: item.atomUri }
  const plan = await resolveAttestPlan(pub, item.atomId, context(t.context), subject)
  const c = await previewAttestCost(pub, plan, DEFAULT_TRUST_WEI, ACCOUNT)
  row(name, c.txCount, c.creationCostWei, c.fixedFeeWei + c.percentageFeeWei, 0n, c.totalWei, 0n, `plan: ${plan.path}${plan.newItem ? ' + new atom' : ''}`)
}

async function against(name: string, t: { address: string; context: string }, forceOpening = false) {
  const item = itemOfAddress(t.address)
  const subject: ItemSubject = { address: item.address, atomUri: item.atomUri }
  const read = await resolveAgainstPlan(pub, ACCOUNT, item.atomId, context(t.context), subject)
  const plan: AgainstPlan = forceOpening ? { ...read, opening: true } : read
  const c = await previewAgainstCost(pub, ACCOUNT, item.atomId, context(t.context), plan, DEFAULT_TRUST_WEI)
  if (c.signatures.length !== againstSignatureCount(plan)) throw new Error('the list of signatures and the count disagree')
  row(name, c.signatures.length, c.creationCostWei, c.fixedFeeWei + c.percentageFeeWei, c.openingWei, c.totalWei, c.backWei,
    `contract answers: ${read.shape}${read.shape === 'create_statement' ? (read.opening ? ', side needs opening' : ', no opening needed') : ''}${forceOpening && !read.opening ? '; opening FORCED here, the contract does not ask for it today' : ''} · ${c.signatures.map((s) => s.kind).join(' → ')}`)
}

it('what leaves the wallet (read-only, nothing sent)', async () => {
  const [block, mins, fee] = await Promise.all([pub.getBlockNumber(), getContractMinimums(pub), getFeeConfig(pub)])
  console.log(`testnet 13579, block ${block}, ${new Date().toISOString()}`)
  console.log(`read from the contract: minimum deposit ${f(mins.minDepositWei)}, atom ${f(mins.atomCostWei)}, triple ${f(mins.tripleCostWei)}; FeeProxy fee: fixed ${f(fee.fixedFee)} + ${Number(fee.bps) / 100}%`)
  console.log(`the app's rules: default amount ${f(DEFAULT_TRUST_WEI)}, dust floor (a deposit of) ${f(DUST_FLOOR_DEPOSIT_WEI)}, Established ${AGENT_TIER_LADDER.trusted.minAttesters} people + ${f(AGENT_TIER_LADDER.trusted.minAttestedWei)}, Verified ${AGENT_TIER_LADDER.verified.minAttesters} people + ${f(AGENT_TIER_LADDER.verified.minAttestedWei)}`)
  console.log(`default amount >= minimum deposit: ${DEFAULT_TRUST_WEI >= mins.minDepositWei}; dust-floor deposit vs minimum: ${DUST_FLOOR_DEPOSIT_WEI === mins.minDepositWei ? 'equal' : DUST_FLOOR_DEPOSIT_WEI > mins.minDepositWei ? 'above' : 'BELOW'}`)

  await trust('Trust, the statement exists', EXISTS)
  await trust('Trust, first in a trust context', NEW_CONTEXT)
  await trust('Trust, first on a new tool (atom created)', NEW_ITEM)
  await against('Against, the statement exists', EXISTS)
  await against('Against, first in a trust context', NEW_CONTEXT)
  await against('Against, first on a new tool (atom created)', NEW_ITEM)
  await against('Against, first in a context, IF the side needed opening (old 3-signature path)', NEW_CONTEXT, true)
  await against('Against, new tool, IF the side needed opening (old 4-signature path)', NEW_ITEM, true)

  const head = ['case', 'signatures', 'amount', 'creation', 'fee', 'opening', 'goes out', 'comes back', 'gone in the end', 'creation share', 'how']
  console.log('')
  console.log(`| ${head.join(' | ')} |`)
  console.log(`|${head.map(() => '---').join('|')}|`)
  for (const r of rows) console.log(`| ${r.join(' | ')} |`)
  console.log('')
  console.log('Amounts in tTRUST, gas aside. Nothing was signed or sent.')
})
