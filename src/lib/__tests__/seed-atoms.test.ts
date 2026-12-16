/**
 * Etap 14h — "Create the missing seed atoms" (/admin/setup; option B of docs/CREATION_COST.md):
 * which seeds have no atom, the pin's judgment, the simulation with every deposit at zero, the
 * shares read back, the mark-as-seen store. No test goes to the network; nothing is signed with a
 * key that holds anything (the keys here are made for the test).
 */

import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { encodeFunctionResult, decodeFunctionData, parseAbi, type PublicClient } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { SEED_ATOM_ROWS, readMissingSeedAtoms, readSeedAtomsAfter, seedAtomRowOf, seedPinOf, simulateSeedAtoms } from '../seed-atoms'
import { SEED_ENTRIES } from '../seed-items'
import { undepositedAtomsCall, undepositedAtomsGas, ITEM_ATOM_GAS, FEE_PROXY_ADDRESS } from '../intuition'
import { SEED_ATOMS_COPY, contractSeenMessage, contractLine, CONTRACT_SEEN_SIGN_WINDOW_MS, type SetupContract } from '../admin-setup'
import { markContractSeen, readContractSeen, contractSeenStoreKey, type MarkSeenDeps } from '../admin-setup-seen'

const SRC = path.join(__dirname, '..', '..')
const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
const ACCOUNT = '0x00000000000000000000000000000000a11ce103' as const
const ABI = parseAbi([
  'function createAtoms(address receiver, bytes[] data, uint256[] assets, uint256 curveId) payable returns (bytes32[])',
  'function getShares(address account, bytes32 termId, uint256 curveId) view returns (uint256)',
])

describe('the rows', () => {
  it('every seed, with the atom its address derives; only a seed\'s own address names one', () => {
    expect(SEED_ATOM_ROWS).toHaveLength(SEED_ENTRIES.length)
    for (const [i, r] of SEED_ATOM_ROWS.entries()) expect(r).toEqual({ address: SEED_ENTRIES[i].item.address, atomUri: SEED_ENTRIES[i].item.atomUri, atomId: SEED_ENTRIES[i].item.atomId })
    expect(seedAtomRowOf(SEED_ATOM_ROWS[0].address)).toBe(SEED_ATOM_ROWS[0])
    for (const bad of ['github.com/someone/else', SEED_ATOM_ROWS[0].address.toUpperCase(), `https://${SEED_ATOM_ROWS[0].address}`, '', null, 7, { address: 'x' }]) expect(seedAtomRowOf(bad)).toBeNull()
  })
  it('missing = the contract says the atom is not there (never the indexer)', async () => {
    const rows = SEED_ATOM_ROWS.slice(0, 4)
    const readContract = vi.fn(async ({ functionName, args }: { functionName: string; args: [string] }) => {
      expect(functionName).toBe('isTermCreated')
      return args[0] === rows[1].atomId || args[0] === rows[3].atomId
    })
    const pub = { chain: { id: 13579 }, readContract } as unknown as PublicClient
    expect((await readMissingSeedAtoms(pub, rows)).map((r) => r.address)).toEqual([rows[0].address, rows[2].address])
    expect(code('lib/seed-atoms.ts')).not.toMatch(/graphql|gqlRequest|readSeedAtomIds/i)
    // A failed read throws: the card says "couldn't check", never "nothing to create".
    await expect(readMissingSeedAtoms({ chain: { id: 13579 }, readContract: async () => { throw new Error('rpc') } } as unknown as PublicClient, rows)).rejects.toThrow()
  })
})

describe('the pin, judged in the browser', () => {
  const row = SEED_ATOM_ROWS[0]
  it('only the derived URI is a match', () => {
    expect(seedPinOf(row, { success: true, data: { uri: row.atomUri } }, true)).toEqual({ status: 'match' })
    expect(seedPinOf(row, { success: true, data: { uri: 'ipfs://bafyother' } }, true)).toEqual({ status: 'mismatch', uri: 'ipfs://bafyother' })
    expect(seedPinOf(row, { success: false, error: 'pin_not_configured' }, false)).toEqual({ status: 'error', error: 'pin_not_configured' })
    expect(seedPinOf(row, null, true)).toEqual({ status: 'error', error: 'no_answer' })
    // A 5xx that still carries the right URI is not a match.
    expect(seedPinOf(row, { success: true, data: { uri: row.atomUri } }, false).status).toBe('error')
  })
  it('the route pins a seed\'s document and nothing else, and holds no chain code', () => {
    const route = code('app/api/admin/setup/pin-seed/route.ts')
    expect(route).toMatch(/const row = seedAtomRowOf\(body\?\.address\)\s+if \(!row\) return json\(\{ success: false, error: 'not_a_seed' \}, 400\)/)
    expect(route).not.toMatch(/writeContract|sendTransaction|createAtom|wagmi|privateKey|process\.env/)
  })
})

describe('the call: every deposit is zero', () => {
  it('createAtoms to the signer, the derived URIs as data, zeros as assets, the value as given', () => {
    const uris = SEED_ATOM_ROWS.slice(0, 3).map((r) => r.atomUri)
    const call = undepositedAtomsCall(ACCOUNT, uris, 123n)
    expect(call.to).toBe(FEE_PROXY_ADDRESS)
    expect(call.fn).toBe('createAtoms')
    expect(call.value).toBe(123n)
    const [receiver, data, assets, curve] = call.args
    expect(receiver).toBe(ACCOUNT)
    expect(data.map((d) => Buffer.from(d.slice(2), 'hex').toString('utf8'))).toEqual(uris)
    expect(assets).toEqual([0n, 0n, 0n])
    expect(curve).toBe(1n)
    expect(undepositedAtomsGas(19)).toBe(ITEM_ATOM_GAS * 19n)
  })
  it('the write has explicit gas, asks for no approval, and its value is the simulated total', () => {
    const src = code('lib/intuition.ts')
    const fn = src.slice(src.indexOf('export async function createUndepositedItemAtoms'), src.indexOf('// GraphQL API'))
    expect(fn).toMatch(/gas: undepositedAtomsGas\(atomUris\.length\)/)
    expect(fn).toMatch(/value: totalWei/)
    expect(fn).not.toMatch(/ensureFeeProxyApproved|parseEther|getFeeConfig/)
    // The total is the FeeProxy's own answer for no deposit: no fee is added by us.
    const cost = src.slice(src.indexOf('export async function undepositedAtomsCost'), src.indexOf('export function undepositedAtomsCall'))
    expect(cost).toMatch(/functionName: 'getTotalCreationCost', args: \[0n, 0n, atomCostWei \* BigInt\(count\)\]/)
  })
})

/** A public client whose `eth_simulateV1` answers what `answer` says for the decoded calls. */
function simClient(opts: { atomCost: bigint; total: bigint; created: 'derived' | 'other' | 'revert'; shares: bigint }) {
  const request = vi.fn(async ({ method, params }: { method: string; params: [{ blockStateCalls: Array<{ calls: Array<{ data: `0x${string}`; value: string; from: string }> }> }] }) => {
    expect(method).toBe('eth_simulateV1')
    const calls = params[0].blockStateCalls[0].calls
    return [{
      calls: calls.map((c, i) => {
        const d = decodeFunctionData({ abi: ABI, data: c.data })
        if (i === 0) {
          expect(d.functionName).toBe('createAtoms')
          expect(BigInt(c.value)).toBe(opts.total)
          expect((d.args as unknown as [string, string[], bigint[]])[2].every((a) => a === 0n)).toBe(true)
          if (opts.created === 'revert') return { status: '0x0', returnData: '0x', error: { data: '0x' } }
          const ids = opts.created === 'derived' ? ROWS.map((r) => r.atomId) : ROWS.map(() => `0x${'9'.repeat(64)}` as const)
          return { status: '0x1', returnData: encodeFunctionResult({ abi: ABI, functionName: 'createAtoms', result: ids }) }
        }
        expect(d.functionName).toBe('getShares')
        return { status: '0x1', returnData: encodeFunctionResult({ abi: ABI, functionName: 'getShares', result: i === 1 ? opts.shares : 0n }) }
      }),
    }]
  })
  const readContract = vi.fn(async ({ functionName, args }: { functionName: string; args?: unknown[] }) => {
    if (functionName === 'getAtomCost') return opts.atomCost
    if (functionName === 'getTotalCreationCost') { expect(args).toEqual([0n, 0n, opts.atomCost * BigInt(ROWS.length)]); return opts.total }
    throw new Error(`unexpected ${functionName}`)
  })
  return { chain: { id: 13579 }, request, readContract, getBlockNumber: async () => 9_990_000n } as unknown as PublicClient
}
const ROWS = SEED_ATOM_ROWS.slice(0, 3)

describe('the simulation (nothing sent)', () => {
  const atomCost = 100_000_000_001_000_000n
  const total = atomCost * 3n
  it('ok: the ids are the derived ones, the total is the contract\'s, the creator holds nothing', async () => {
    const got = await simulateSeedAtoms(simClient({ atomCost, total, created: 'derived', shares: 0n }), ACCOUNT, ROWS)
    expect(got).toEqual({ ok: true, count: 3, atomCostWei: atomCost, totalWei: total, creatorSharesAfter: 0n, gas: ITEM_ATOM_GAS * 3n, blockNumber: 9_990_000n })
  })
  it('shares after it are read on every curve and reported as they are (the page refuses to sign above zero)', async () => {
    const got = await simulateSeedAtoms(simClient({ atomCost, total, created: 'derived', shares: 5n }), ACCOUNT, ROWS)
    expect(got).toMatchObject({ ok: true, creatorSharesAfter: 5n })
    expect(code('components/admin/SeedAtomsCard.tsx')).toMatch(/const canSign = Boolean\(sim\?\.ok && sim\.creatorSharesAfter === 0n && allPinned/)
  })
  it('another atom id, a revert, or nothing to create: not ok, with the reason', async () => {
    expect(await simulateSeedAtoms(simClient({ atomCost, total, created: 'other', shares: 0n }), ACCOUNT, ROWS)).toEqual({ ok: false, error: 'another_atom_id' })
    expect((await simulateSeedAtoms(simClient({ atomCost, total, created: 'revert', shares: 0n }), ACCOUNT, ROWS)).ok).toBe(false)
    expect(await simulateSeedAtoms(simClient({ atomCost, total, created: 'derived', shares: 0n }), ACCOUNT, [])).toEqual({ ok: false, error: 'nothing_to_create' })
  })
  it('after the transaction: how many exist, and the creator\'s shares over every curve', async () => {
    const readContract = vi.fn(async ({ functionName }: { functionName: string }) => (functionName === 'isTermCreated' ? true : 0n))
    const got = await readSeedAtomsAfter({ chain: { id: 13579 }, readContract } as unknown as PublicClient, ACCOUNT, ROWS)
    expect(got).toEqual({ created: 3, creatorShares: 0n })
    expect(readContract.mock.calls.filter((c) => c[0].functionName === 'getShares')).toHaveLength(ROWS.length * 2)
  })
})

describe('the card', () => {
  const card = code('components/admin/SeedAtomsCard.tsx')
  it('one write, the owner\'s; a pin that is not the derived URI or a simulation that fails leaves nothing to sign', () => {
    expect(card.match(/createUndepositedItemAtoms\(/g)).toHaveLength(1)
    expect(card).not.toMatch(/sendTransaction|privateKey|writeContract/)
    expect(card).toMatch(/if \(rows\.every\(\(r\) => next\[r\.address\]\?\.status === 'match'\)\) \{/)
    expect(card).toMatch(/sim\.totalWei\)\s*$/m)
  })
  it('no amount is typed in the words', () => {
    for (const v of Object.values(SEED_ATOMS_COPY)) {
      const text = typeof v === 'function' ? (v as (...a: never[]) => string)(...(['N', 'M', 'K'] as never[])) : v
      expect(text).not.toMatch(/\d/)
    }
    expect(SEED_ATOMS_COPY.total(19, '1.9', '0.1')).toBe('Creating 19 atoms costs 1.9 tTRUST in all, plus gas: 0.1 tTRUST each, the contract’s creation cost, and no fee because nothing is deposited.')
    expect(SEED_ATOMS_COPY.done(19, 19, '0')).toBe('Created: the contract now has 19 of these 19 atoms. Your shares on them: 0.')
  })
})

describe('the last values seen, in the store', () => {
  const READ: Extract<SetupContract, { status: 'read' }> = { status: 'read', minDepositWei: '10000000000000000', atomCostWei: '100000000001000000', tripleCostWei: '100000000002000000', readAt: '2026-12-16T08:02:47.000Z' }
  const values = { minDepositWei: READ.minDepositWei, atomCostWei: READ.atomCostWei, tripleCostWei: READ.tripleCostWei }
  const OLD = { minDepositWei: '1000000000000000', atomCostWei: '1000000000001000', tripleCostWei: '1000000000002000', seenAt: '2026-12-15T12:00:00.000Z' }
  const NOW = Date.parse('2026-12-16T12:00:00Z')
  function store(initial?: string) {
    const kept = new Map<string, string>(initial ? [[contractSeenStoreKey('testnet'), initial]] : [])
    const command = vi.fn(async (c: (string | number)[]) => {
      if (c[0] === 'GET') return kept.get(String(c[1])) ?? null
      if (c[0] === 'SET') { if (c[3] === 'NX' && kept.has(String(c[1]))) return null; kept.set(String(c[1]), String(c[2])); return 'OK' }
      throw new Error('unexpected')
    })
    return { kept, command }
  }
  const key = contractSeenStoreKey('testnet')

  it('not configured, or not answering: said as such, so the page uses the browser', async () => {
    expect(await readContractSeen(null, READ, NOW, key)).toEqual({ status: 'not-connected' })
    expect(await readContractSeen(async () => { throw new Error('down') }, READ, NOW, key)).toEqual({ status: 'unread' })
    expect(await readContractSeen(async () => 42, READ, NOW, key)).toEqual({ status: 'unread' })
  })
  it('stored values that differ are left alone by a read: the warning is the owner\'s to dismiss', async () => {
    const s = store(JSON.stringify(OLD))
    expect(await readContractSeen(s.command, READ, NOW, key)).toEqual({ status: 'read', seen: OLD })
    expect(s.command.mock.calls.map((c) => c[0][0])).toEqual(['GET'])
    const line = contractLine({ contract: READ } as never, OLD, 'store')
    expect(line).toMatchObject({ tone: 'warn', state: 'Changed since you last looked' })
    expect(line.detail).toBe('Read from the contract 2026-12-16T08:02:47.000Z. Last seen 2026-12-15T12:00:00.000Z.')
    expect(line.changes).toHaveLength(3)
  })
  it('the contract unread: nothing is stored as "first seen"', async () => {
    const s = store()
    expect(await readContractSeen(s.command, { status: 'unread' }, NOW, key)).toEqual({ status: 'read', seen: null })
    expect(s.kept.size).toBe(0)
  })

  const admin = privateKeyToAccount(generatePrivateKey())
  const other = privateKeyToAccount(generatePrivateKey())
  const issuedAt = new Date(NOW - 60_000).toISOString()
  const deps = (s: ReturnType<typeof store>): MarkSeenDeps => ({ command: s.command, contract: async () => READ, now: () => NOW, admin: admin.address, key })

  it('the admin wallet\'s signature over the values the contract answers now stores them', async () => {
    const s = store(JSON.stringify(OLD))
    const signature = await admin.signMessage({ message: contractSeenMessage(values, issuedAt) })
    expect(await markContractSeen({ signature, issuedAt }, deps(s))).toEqual({ status: 'stored', seen: { ...values, seenAt: new Date(NOW).toISOString() } })
    expect(JSON.parse(s.kept.get(key)!)).toEqual({ ...values, seenAt: new Date(NOW).toISOString() })
    expect(contractLine({ contract: READ } as never, JSON.parse(s.kept.get(key)!), 'store').tone).toBe('ok')
  })
  it('anyone else\'s signature, a signature over other values, an old one, or no store: refused, and nothing changes', async () => {
    const s = store(JSON.stringify(OLD))
    const refused = async (body: unknown, d = deps(s)) => { const a = await markContractSeen(body, d); expect(s.kept.get(key)).toBe(JSON.stringify(OLD)); return a }
    expect(await refused({ signature: await other.signMessage({ message: contractSeenMessage(values, issuedAt) }), issuedAt })).toEqual({ status: 'refused', why: 'not-admin' })
    // Signed for the OLD values (what a replayed request from before the change carries).
    expect(await refused({ signature: await admin.signMessage({ message: contractSeenMessage(OLD, issuedAt) }), issuedAt })).toEqual({ status: 'refused', why: 'not-admin' })
    const stale = new Date(NOW - CONTRACT_SEEN_SIGN_WINDOW_MS - 1000).toISOString()
    expect(await refused({ signature: await admin.signMessage({ message: contractSeenMessage(values, stale) }), issuedAt: stale })).toEqual({ status: 'refused', why: 'expired' })
    const good = await admin.signMessage({ message: contractSeenMessage(values, issuedAt) })
    expect(await refused({ signature: good, issuedAt }, { ...deps(s), command: null })).toEqual({ status: 'refused', why: 'not-connected' })
    expect(await refused({ signature: good, issuedAt }, { ...deps(s), contract: async () => ({ status: 'unread' as const }) })).toEqual({ status: 'refused', why: 'contract-unread' })
    for (const bad of [null, {}, { signature: 'nope', issuedAt }, { signature: good, issuedAt: 'yesterday' }, { signature: good }]) expect(await refused(bad)).toEqual({ status: 'refused', why: 'bad-request' })
  })
  it('the message names the three values and the time, and says it sends nothing', () => {
    const m = contractSeenMessage(values, issuedAt)
    for (const part of [values.minDepositWei, values.atomCostWei, values.tripleCostWei, issuedAt, 'It sends no transaction.']) expect(m).toContain(part)
  })
  it('the route stores only what the contract answers: nothing from the body but the signature and its time', () => {
    const route = code('app/api/admin/setup/contract-seen/route.ts')
    expect(route).toMatch(/contract: \(\) => readContract\(contractMinimumsNow\)/)
    expect(code('lib/admin-setup-seen.ts')).not.toMatch(/b\?\.(minDepositWei|atomCostWei|tripleCostWei|seen)/)
  })
})
