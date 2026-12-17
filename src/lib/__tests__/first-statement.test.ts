import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { parseEther, type PublicClient, type WalletClient } from 'viem'

/**
 * Etap 10b — the first person creates the item. The order is the whole point:
 *   (1) pin the document, (2) compare the URI — a mismatch stops everything —
 *   (3) the item's atom via FeeProxy, (4) the triple on curve 2.
 * Nothing is signed before (1) and (2) hold, and the atom is only ever ARP's recipe.
 */

vi.mock('../intuition', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../intuition')>()
  return {
    ...actual,
    createItemAtom: vi.fn(),
    createSimpleAtom: vi.fn(),
    createTriple: vi.fn(),
    depositToVault: vi.fn(),
    getFeeConfig: vi.fn(async () => ({ fixedFee: 0n, bps: 250n })),
  }
})

import { attestAgentSkill, resolveAttestPlan, previewAttestCost, assertItemSubject, ATTEST_CHAIN_ID, type ItemSubject } from '../attest-service'
import { createItemAtom, createSimpleAtom, createTriple, depositToVault, resetContractMinimumsCacheForTests, ITEM_ATOM_GAS, CREATE_ATOM_GAS, type WriteConfig } from '../intuition'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN } from '../canonical-domains'
import { TRUST_CURVE_ID } from '../curves'
import { itemOfAddress } from '../item-address'
import { pinItemDocument, pinBackends } from '../item-pin'
import { USED_IT_MYSELF, newItemNote, WORDS_NOT_ON_AGENT_SCREENS } from '../people-copy'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AttestCostLine, costAmount } from '../../components/attest/AttestCost'
import { feeProxyAnswer } from './fee-proxy-fake'

const DOMAIN = CANONICAL_DOMAINS_REGISTRY[1] // AI / Coding
const ITEM = itemOfAddress('github.com/modelcontextprotocol/servers') // a seed item with no atom (2026-12-06)
const SUBJECT: ItemSubject = { address: ITEM.address, atomUri: ITEM.atomUri }
const TRIPLE_ID = '0x1111111111111111111111111111111111111111111111111111111111111111' as const
const ATOM_COST = parseEther('0.001')
const TRIPLE_COST = parseEther('0.001')
const STAKE = parseEther('0.04')
const MIN_DEPOSIT = parseEther('0.001')

function makePublicClient(exists: Record<string, boolean>): PublicClient {
  return {
    chain: { id: ATTEST_CHAIN_ID },
    readContract: vi.fn(async ({ functionName, args }: { functionName: string; args?: readonly unknown[] }) => {
      const asked = feeProxyAnswer(functionName, args)
      if (asked !== undefined) return asked
      if (functionName === 'calculateTripleId') return TRIPLE_ID
      if (functionName === 'isTermCreated') return !!exists[args![0] as string]
      if (functionName === 'getAtomCost') return ATOM_COST
      if (functionName === 'getTripleCost') return TRIPLE_COST
      if (functionName === 'generalConfig') return ['0x0', '0x0', 10_000n, '0x0', MIN_DEPOSIT, 1_000_000n, 1_000n, 0n]
      // One wallet, one side (Etap 11): the Trust path reads what this wallet holds against the statement.
      if (functionName === 'getCounterIdFromTripleId') return ('0x' + 'cc'.repeat(32)) as `0x${string}`
      if (functionName === 'getShares') return 0n
      throw new Error(`unexpected read: ${functionName}`)
    }),
    waitForTransactionReceipt: vi.fn(async () => ({ status: 'success' })),
  } as unknown as PublicClient
}
const makeConfig = (exists: Record<string, boolean>): WriteConfig => ({
  walletClient: { account: { address: '0xUser' }, chain: { id: ATTEST_CHAIN_ID } } as unknown as WalletClient,
  publicClient: makePublicClient(exists),
  address: '0xMultiVault' as `0x${string}`,
})
/** The contexts exist; the item and its triple do not. */
const NO_ITEM = { [DOMAIN.termId]: true, [IS_SKILLED_IN.termId]: true }

const order: string[] = []
beforeEach(() => {
  resetContractMinimumsCacheForTests()
  order.length = 0
  vi.mocked(createItemAtom).mockReset().mockImplementation(async () => { order.push('atom'); return { termId: ITEM.atomId, transactionHash: '0xatom', state: { termId: ITEM.atomId } } as never })
  vi.mocked(createTriple).mockReset().mockImplementation(async () => { order.push('triple'); return { transactionHash: '0xtri' } as never })
  vi.mocked(createSimpleAtom).mockReset()
  vi.mocked(depositToVault).mockReset().mockResolvedValue({ transactionHash: '0xdep' } as never)
})
const pinOk = vi.fn(async (item: ItemSubject) => { order.push('pin'); return item.atomUri })

describe('the plan', () => {
  it('an item with no atom: its statement creates it first', async () => {
    const plan = await resolveAttestPlan(makePublicClient(NO_ITEM), ITEM.atomId, DOMAIN, SUBJECT)
    expect(plan).toEqual({ path: 'create_triple', tripleId: TRIPLE_ID, missingAtoms: [], newItem: SUBJECT })
  })

  it('an item whose atom exists is any other subject: nothing extra', async () => {
    const plan = await resolveAttestPlan(makePublicClient({ ...NO_ITEM, [ITEM.atomId]: true }), ITEM.atomId, DOMAIN, SUBJECT)
    expect(plan.newItem).toBeNull()
    expect(plan.path).toBe('create_triple')
  })

  it('without an item, a missing subject is still an error (an agent that is not registered)', async () => {
    await expect(resolveAttestPlan(makePublicClient(NO_ITEM), ITEM.atomId, DOMAIN)).rejects.toMatchObject({ code: 'AGENT_NOT_FOUND' })
  })

  it('one tool = one atom: any URI but the one the address derives is refused before any read', async () => {
    const other = itemOfAddress('github.com/intuition-box/ARP')
    const pc = makePublicClient(NO_ITEM)
    await expect(resolveAttestPlan(pc, ITEM.atomId, DOMAIN, { address: ITEM.address, atomUri: other.atomUri })).rejects.toMatchObject({ code: 'PAYLOAD_MISMATCH' })
    await expect(resolveAttestPlan(pc, other.atomId, DOMAIN, SUBJECT)).rejects.toMatchObject({ code: 'PAYLOAD_MISMATCH' })
    await expect(resolveAttestPlan(pc, ITEM.atomId, DOMAIN, { address: 'not an address', atomUri: ITEM.atomUri })).rejects.toMatchObject({ code: 'PAYLOAD_MISMATCH' })
    expect(pc.readContract).not.toHaveBeenCalled()
    expect(() => assertItemSubject(SUBJECT, ITEM.atomId)).not.toThrow()
  })
})

describe('the sequence', () => {
  it('pin → compare → the atom → the triple on curve 2, in that order', async () => {
    const cfg = makeConfig(NO_ITEM)
    const steps: string[] = []
    const res = await attestAgentSkill(cfg, ITEM.atomId, DOMAIN, STAKE, (s) => steps.push(s), { item: SUBJECT, pin: pinOk })
    expect(order).toEqual(['pin', 'atom', 'triple'])
    expect(pinOk).toHaveBeenCalledWith(SUBJECT)
    expect(createItemAtom).toHaveBeenCalledExactlyOnceWith(cfg, ITEM.atomUri)
    expect(createTriple).toHaveBeenCalledExactlyOnceWith(cfg, ITEM.atomId, IS_SKILLED_IN.termId, DOMAIN.termId, STAKE, TRUST_CURVE_ID)
    expect(depositToVault).not.toHaveBeenCalled()
    expect(res).toMatchObject({ path: 'create_triple', transactionHash: '0xtri' })
  })

  it('the URI that came back is not the derived one: everything stops, nothing is signed', async () => {
    const cfg = makeConfig(NO_ITEM)
    const pin = vi.fn(async () => 'ipfs://bafkreiewwuermy3pvwz3jdpmrfemr2qh4j6np3dqbbifu2xv4bngt56pze')
    await expect(attestAgentSkill(cfg, ITEM.atomId, DOMAIN, STAKE, undefined, { item: SUBJECT, pin })).rejects.toMatchObject({ code: 'PIN_MISMATCH' })
    expect(createItemAtom).not.toHaveBeenCalled()
    expect(createTriple).not.toHaveBeenCalled()
  })

  it('no pin right now: everything stops, nothing is signed', async () => {
    const cfg = makeConfig(NO_ITEM)
    const { AttestError } = await import('../attest-service')
    const pin = vi.fn(async () => { throw new AttestError('PIN_UNAVAILABLE', 'no pin') })
    await expect(attestAgentSkill(cfg, ITEM.atomId, DOMAIN, STAKE, undefined, { item: SUBJECT, pin })).rejects.toMatchObject({ code: 'PIN_UNAVAILABLE' })
    expect(createItemAtom).not.toHaveBeenCalled()
    expect(createTriple).not.toHaveBeenCalled()
  })

  it('the atom transaction reverts: no triple', async () => {
    const cfg = makeConfig(NO_ITEM)
    vi.mocked(cfg.publicClient.waitForTransactionReceipt).mockResolvedValueOnce({ status: 'reverted' } as never)
    await expect(attestAgentSkill(cfg, ITEM.atomId, DOMAIN, STAKE, undefined, { item: SUBJECT, pin: pinOk })).rejects.toMatchObject({ code: 'TX_FAILED', step: 'create_atom' })
    expect(createTriple).not.toHaveBeenCalled()
  })

  it('the item exists by now (somebody was first): no pin, no second atom', async () => {
    const cfg = makeConfig({ ...NO_ITEM, [ITEM.atomId]: true, [TRIPLE_ID]: true })
    const pin = vi.fn()
    const res = await attestAgentSkill(cfg, ITEM.atomId, DOMAIN, STAKE, undefined, { item: SUBJECT, pin })
    expect(res.path).toBe('deposit')
    expect(pin).not.toHaveBeenCalled()
    expect(createItemAtom).not.toHaveBeenCalled()
  })
})

describe('the cost, before the first wallet window', () => {
  it('the extra signature and its cost are in the preview: what is shown is what is sent', async () => {
    const pc = makePublicClient(NO_ITEM)
    const c = await previewAttestCost(pc, { path: 'create_triple', tripleId: TRIPLE_ID, missingAtoms: [], newItem: SUBJECT }, STAKE)
    // The write rail sends the FeeProxy's own answer (Etap 14i): nothing is deposited on the atom, so
    // it carries the creation cost and no fee; the statement carries its cost, the amount and the fee
    // on the amount.
    const atomSent = ATOM_COST
    const tripleSent = TRIPLE_COST + STAKE + (STAKE * 250n) / 10000n
    expect(c.newItemWei).toBe(atomSent)
    expect(c.txCount).toBe(2)
    expect(c.totalWei).toBe(atomSent + tripleSent)
    expect(c.stakeWei + c.creationCostWei + c.fixedFeeWei + c.percentageFeeWei).toBe(c.totalWei)
  })

  it('an item that exists costs nothing extra', async () => {
    const c = await previewAttestCost(makePublicClient(NO_ITEM), { path: 'create_triple', tripleId: TRIPLE_ID, missingAtoms: [], newItem: null }, STAKE)
    expect(c.newItemWei).toBe(0n)
    expect(c.txCount).toBe(1)
  })

  it("the item's atom has its own explicit gas, above what the simulation used (410,952)", () => {
    expect(ITEM_ATOM_GAS).toBeGreaterThan(410_952n)
    expect(CREATE_ATOM_GAS).toBe(300_000n)
    const rails = readFileSync(path.join(__dirname, '..', 'intuition.ts'), 'utf8')
    expect(rails).toMatch(/return await createAtomViaProxy\(config, atomUri, 0n, ITEM_ATOM_GAS\)/)
  })
})

describe('pinning (lib/item-pin.ts)', () => {
  const item = { url: ITEM.url, address: ITEM.address, atomUri: ITEM.atomUri }
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

  it('nothing configured: unavailable — never "pinned"', async () => {
    expect(pinBackends({})).toEqual([])
    expect(await pinItemDocument(item, {}, async () => reply({}))).toEqual({ status: 'unavailable', why: 'not-configured' })
  })

  it('a sponsoring service is sent the address only, and its URI must be the derived one', async () => {
    const sent: Array<{ url: string; body: unknown }> = []
    const fetchImpl = async (url: string, init: RequestInit) => { sent.push({ url, body: JSON.parse(init.body as string) }); return reply({ uri: ITEM.atomUri }) }
    expect(await pinItemDocument(item, { ITEM_PIN_SPONSOR_URL: 'https://sponsor.example/' }, fetchImpl)).toEqual({ status: 'pinned', uri: ITEM.atomUri, via: 'sponsor', method: 'pin-tool' })
    expect(sent).toEqual([{ url: 'https://sponsor.example/pin-tool', body: { url: ITEM.url } }])
  })

  it("Intuition's pin API gets the Thing's four fields — the recipe's, nothing a caller chose", async () => {
    let variables: unknown
    let key: string | null = null
    const fetchImpl = async (_url: string, init: RequestInit) => {
      variables = JSON.parse(init.body as string).variables
      key = new Headers(init.headers).get('x-api-key')
      return reply({ data: { pinThing: { uri: ITEM.atomUri } } })
    }
    expect((await pinItemDocument(item, { INTUITION_PIN_API_KEY: 'k' }, fetchImpl)).status).toBe('pinned')
    expect(variables).toEqual({ name: ITEM.address, description: 'A tool identified by its URL, so every declaration of its use lands on one atom.', image: '', url: ITEM.url })
    expect(key).toBe('k')
  })

  it('a service that pinned other bytes is a mismatch; the next one may still pin the right ones', async () => {
    const wrong = 'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi'
    const one = await pinItemDocument(item, { PINATA_JWT: 'j' }, async () => reply({ data: { cid: wrong.slice(7) } }))
    expect(one).toEqual({ status: 'mismatch', uri: wrong, expected: ITEM.atomUri, via: 'pinata', method: 'file-v1' })
    const two = await pinItemDocument(item, { ITEM_PIN_SPONSOR_URL: 'https://s.example', PINATA_JWT: 'j' },
      async (url) => (url.includes('pin-tool') ? reply({ uri: wrong }) : reply({ data: { cid: ITEM.atomUri.slice(7) } })))
    expect(two).toEqual({ status: 'pinned', uri: ITEM.atomUri, via: 'pinata', method: 'file-v1' })
  })

  it('a failing service is "unavailable", never a URI', async () => {
    expect(await pinItemDocument(item, { PINATA_JWT: 'j' }, async () => reply({}, 500))).toEqual({
      status: 'unavailable', why: 'failed', tried: [{ via: 'pinata', method: 'file-v1', http: 500 }],
    })
    expect(await pinItemDocument(item, { PINATA_JWT: 'j' }, async () => { throw new Error('down') })).toEqual({
      status: 'unavailable', why: 'failed', tried: [{ via: 'pinata', method: 'file-v1', http: 0 }],
    })
  })
})

describe('the dialog', () => {
  const dialog = readFileSync(path.join(__dirname, '..', '..', 'components', 'attest', 'AttestButton.tsx'), 'utf8')

  it('"I\'ve used this myself." is required: unticked, the button is disabled and nothing runs', () => {
    expect(USED_IT_MYSELF).toBe('I’ve used this myself.')
    expect(dialog).toMatch(/disabled=\{!domain \|\| !stakeWei \|\| !usedIt \|\| !!blocked \|\| !sideRead \|\| belowMinimum \|\| enough\.status !== 'enough' \|\| !canSignTrust\(!!preview, early, wrongNetwork\)\}/)
    expect(dialog).toMatch(/if \(!walletClient \|\| !publicClient \|\| !domain \|\| !stakeWei \|\| !usedIt \|\| blocked \|\| enough\.status !== 'enough'\) return/)
    expect(dialog).toMatch(/const \[usedIt, setUsedIt\] = useState\(false\)/) // never ticked for the person
    expect(dialog).toMatch(/setUsedIt\(false\)/) // and cleared when the dialog closes
  })

  it('a new item: the cost block names the extra signature and its cost', () => {
    expect(newItemNote('0.0010')).toBe('You’d be the first. This also puts it on the list: one extra signature, 0.0010 tTRUST.')
    expect(dialog).toMatch(/preview\.newItemWei > 0n \?[\s\S]{0,260}newItemNote\(fmt\(preview\.newItemWei\)\)/)
    for (const word of WORDS_NOT_ON_AGENT_SCREENS) expect(newItemNote('0.0010').toLowerCase()).not.toContain(word)
  })

  it('the cost line prints 6 decimals, rounded up, and keeps the exact amounts in its title', () => {
    // The simulated first statement (scripts/simulate-first-statement.ts): creation costs end a few wei past a round number.
    expect(costAmount(1_050_000_000_075_000n)).toBe('0.001051')
    expect(costAmount(43_050_000_003_075_000n)).toBe('0.043051')
    expect(costAmount(1_000_000_000_000_000n)).toBe('0.001') // a round amount stays what it is
    expect(costAmount(1n)).toBe('0.000001') // never less than what the wallet is asked for
    expect(costAmount(0n)).toBe('0')
    const preview = { stakeWei: 40_000_000_000_000_000n, fixedFeeWei: 0n, percentageFeeWei: 1_050_000_000_075_000n, totalWei: 43_050_000_003_075_000n }
    const html = renderToStaticMarkup(createElement(AttestCostLine, { preview: preview as never }))
    expect(html).toContain('>0.04 tTRUST behind it · fee 0.001051 tTRUST · total 0.043051 tTRUST, plus gas<')
    expect(html).toContain('fee 0.001050000000075 tTRUST · total 0.043050000003075 tTRUST')
  })

  it('never taller than the screen: the dialog scrolls inside itself (a phone, the new-item lines)', () => {
    // Etap 14e: three parts. The dialog is a column no taller than the screen; only its middle scrolls, and the
    // foot (the box and the button) is outside the part that scrolls.
    expect(dialog).toMatch(/className="glass-card flex flex-col overflow-hidden max-h-\[calc\(100dvh-1rem\)\] md:max-h-\[calc\(94dvh-1rem\)\][^"]*" data-testid="trust-dialog"/)
    expect(dialog).toMatch(/className="fixed inset-x-2 top-2 md:inset-x-0 md:top-\[6%\]/) // 0.5rem + 100dvh − 1rem, and 6% + 94dvh − 1rem, end on the screen
    expect(dialog).toMatch(/className="flex-1 min-h-0 overflow-x-hidden overflow-y-auto[^"]*" data-testid="trust-dialog-body"/)
    const body = dialog.indexOf('data-testid="trust-dialog-body"')
    const foot = dialog.indexOf('data-testid="trust-dialog-foot"')
    expect(body).toBeGreaterThan(0)
    expect(foot).toBeGreaterThan(body)
    expect(dialog.indexOf('data-testid="used-it-box"')).toBeGreaterThan(foot)
    expect(dialog.indexOf('data-testid="trust-sign"')).toBeGreaterThan(foot)
    expect(dialog).toMatch(/className="flex-shrink-0 [^"]*" style=\{\{[^}]*\}\} data-testid="trust-dialog-foot"/)
    // On <body>: the phone's bars are under it, not over its last lines.
    expect(dialog).toMatch(/\{everOpened && createPortal\(/)
  })
})
