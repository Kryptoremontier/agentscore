/**
 * Etap 9c — "Your trust": a person can take their trust back. Etap 10a — the block is "Your early
 * Trust": what the wallet put in, what the contract pays if it redeems now, its place among the
 * people who trust it, who pays a gain, and "Redeem".
 *
 * The block lists this wallet's trust in the agent (one row per trust context), hides itself when
 * there is none, never lets a redemption be signed without the contract's preview, and redeems
 * straight on MultiVault — never through the FeeProxy.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const gql = vi.hoisted(() => ({ request: vi.fn() }))
vi.mock('../gql-pager', async (orig) => ({ ...(await orig<typeof import('../gql-pager')>()), gqlRequest: gql.request }))

import { rowsFromIndex, readYourTrust, previewWithdraw, withdrawTrust, placeOf, type YourTrustRow } from '../your-trust'
import { YourTrustView, canSignWithdraw, rowKey, type YourTrustViewProps } from '../../components/trust/YourTrust'
import { createWriteConfig, getMultiVaultAddress, FEE_PROXY_ADDRESS } from '../intuition'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN } from '../canonical-domains'
import * as copy from '../people-copy'

const SRC = path.join(__dirname, '..', '..')
const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const SOCIAL = CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === 'Social')!
const CODING = CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === 'AI / Coding')!
const LUDA = '0x82d87d9517b68e653418c0e49805b36aca3e33a00536af25fc319f5c24802c5a'
const LUDA_SOCIAL = '0x8e7d947179f66267300ba40378dc9b0816a2046fe9d39cc88c1dad60919ee428' as const
const LUDA_CODING = '0xad49d67057f1da418b93346acaa44246772c00a59706e362a5ed42aa20c7fce9' as const
const OWNER_TEST_WALLET = '0xCCA0592b0bf23C10aFc58f65d28eE8C0E78aA21C'
const CHAIN = { id: 13579 } as const

const row = (context = SOCIAL, tripleId: `0x${string}` = LUDA_SOCIAL, shares = 4_950_000_000_000_000n, over: Partial<YourTrustRow> = {}): YourTrustRow =>
  ({ side: 'trust', tripleId, vaultId: tripleId, curveId: 1n, context, shares, putInWei: shares, redeemNowWei: null, place: null, since: null, ...over })
const DEC_1 = Date.UTC(2026, 11, 1)
const person = (wallet: string, since: number | null, shares = 5n) => ({ wallet, shares, putInWei: shares, since })

const view = (over: Partial<YourTrustViewProps>) => renderToStaticMarkup(createElement(YourTrustView, {
  rows: [], openKey: null, preview: null, pending: false, wrongNetwork: false, error: null, result: null, now: 0, ...over,
}))
const count = (html: string, testId: string) => html.split(`data-testid="${testId}"`).length - 1
/** The sign button's tag. */
const signTag = (html: string) => html.match(/<button[^>]*data-testid="withdraw-sign"[^>]*>/)?.[0] ?? ''

describe('the rows: one per trust context this wallet trusts it for', () => {
  const triples = [{ term_id: LUDA_SOCIAL, object_id: SOCIAL.termId }, { term_id: LUDA_CODING, object_id: CODING.termId }]

  it('one context', () => {
    const rows = rowsFromIndex(triples, [{ term_id: LUDA_SOCIAL, curve_id: '1', shares: '4950000000000000', total_deposit_assets_after_total_fees: '4950000000000000', total_redeem_assets_for_receiver: '0' }])
    expect(rows).toEqual([{ side: 'trust', tripleId: LUDA_SOCIAL, vaultId: LUDA_SOCIAL, curveId: 1n, context: SOCIAL, shares: 4_950_000_000_000_000n, putInWei: 4_950_000_000_000_000n, redeemNowWei: null, place: null, since: null }])
  })
  it('two contexts, in the registry order', () => {
    const rows = rowsFromIndex(triples, [
      { term_id: LUDA_SOCIAL, curve_id: '1', shares: '5', total_deposit_assets_after_total_fees: '5', total_redeem_assets_for_receiver: '0' },
      { term_id: LUDA_CODING, curve_id: '1', shares: '7', total_deposit_assets_after_total_fees: '7', total_redeem_assets_for_receiver: '0' },
    ])
    const order = (l: string) => CANONICAL_DOMAINS_REGISTRY.findIndex((d) => d.label === l)
    expect(rows.map((r) => r.context.label)).toEqual(['AI / Coding', 'Social'].sort((a, b) => order(a) - order(b)))
  })
  it('a withdrawn (0-share) position and a triple outside the trust contexts are not rows', () => {
    expect(rowsFromIndex(triples, [{ term_id: LUDA_SOCIAL, curve_id: '1', shares: '0', total_deposit_assets_after_total_fees: '0', total_redeem_assets_for_receiver: '0' }])).toEqual([])
    expect(rowsFromIndex([{ term_id: LUDA_SOCIAL, object_id: '0xnot-a-context' }], [{ term_id: LUDA_SOCIAL, curve_id: '1', shares: '5', total_deposit_assets_after_total_fees: '5', total_redeem_assets_for_receiver: '0' }])).toEqual([])
  })
})

describe('readYourTrust: the indexer says which, the chain says how much', () => {
  beforeEach(() => gql.request.mockReset())

  it('asks for this agent\'s attestation triples and this wallet\'s positions (checksummed), then the chain', async () => {
    gql.request
      .mockResolvedValueOnce({ triples: [{ term_id: LUDA_SOCIAL, object_id: SOCIAL.termId }, { term_id: LUDA_CODING, object_id: CODING.termId }] })
      .mockResolvedValueOnce({ positions: [{ term_id: LUDA_SOCIAL, curve_id: '1', shares: '4950000000000000', total_deposit_assets_after_total_fees: '4950000000000000', total_redeem_assets_for_receiver: '0' }, { term_id: LUDA_CODING, curve_id: '1', shares: '3', total_deposit_assets_after_total_fees: '3', total_redeem_assets_for_receiver: '0' }] })
    const readContract = vi.fn(async ({ args, functionName }: { args: readonly unknown[]; functionName: string }) =>
      functionName === 'previewRedeem' ? [4_900_500_000_000_000n, 4_950_000_000_000_000n] : (args[1] === LUDA_SOCIAL ? 4_950_000_000_000_000n : 0n))
    const rows = await readYourTrust({ chain: CHAIN, readContract } as never, LUDA, OWNER_TEST_WALLET.toLowerCase())
    expect(gql.request.mock.calls[0][1]).toMatchObject({ subject: LUDA, pred: IS_SKILLED_IN.termId })
    expect(gql.request.mock.calls[1][1]).toMatchObject({ wallet: OWNER_TEST_WALLET, vaults: [LUDA_SOCIAL, LUDA_CODING] })
    // The chain says how much is held, then what the held row pays now.
    expect(readContract.mock.calls.map(([c]) => c.functionName)).toEqual(['getShares', 'getShares', 'previewRedeem'])
    expect(readContract.mock.calls[2][0].args).toEqual([LUDA_SOCIAL, 1n, 4_950_000_000_000_000n])
    // The chain says the Coding position is empty (the indexer lags a withdrawal): only Social is a row.
    // Who else trusts it was not read here (no answer from the indexer): no place, no date, never a guess.
    expect(rows).toEqual([row(SOCIAL, LUDA_SOCIAL, 4_950_000_000_000_000n, { redeemNowWei: 4_900_500_000_000_000n })])
  })
  it('what a redeem pays now could not be read: the row stays, with no amount', async () => {
    gql.request
      .mockResolvedValueOnce({ triples: [{ term_id: LUDA_SOCIAL, object_id: SOCIAL.termId }] })
      .mockResolvedValueOnce({ positions: [{ term_id: LUDA_SOCIAL, curve_id: '2', shares: '5', total_deposit_assets_after_total_fees: '6', total_redeem_assets_for_receiver: '0' }] })
    const readContract = vi.fn(async ({ functionName }: { functionName: string }) => { if (functionName === 'previewRedeem') throw new Error('rpc down'); return 5n })
    const rows = await readYourTrust({ chain: CHAIN, readContract } as never, LUDA, OWNER_TEST_WALLET)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ curveId: 2n, shares: 5n, putInWei: 6n, redeemNowWei: null, place: null, since: null })
  })
  it('no triples: no trust, no chain read', async () => {
    gql.request.mockResolvedValueOnce({ triples: [] })
    const readContract = vi.fn()
    expect(await readYourTrust({ chain: CHAIN, readContract } as never, LUDA, OWNER_TEST_WALLET)).toEqual([])
    expect(readContract).not.toHaveBeenCalled()
  })
  it('a failed read throws — never "no trust"', async () => {
    gql.request.mockRejectedValueOnce(new Error('GraphQL HTTP 504'))
    await expect(readYourTrust({ chain: CHAIN, readContract: vi.fn() } as never, LUDA, OWNER_TEST_WALLET)).rejects.toThrow()
    gql.request
      .mockResolvedValueOnce({ triples: [{ term_id: LUDA_SOCIAL, object_id: SOCIAL.termId }] })
      .mockResolvedValueOnce({ positions: [{ term_id: LUDA_SOCIAL, curve_id: '1', shares: '5', total_deposit_assets_after_total_fees: '5', total_redeem_assets_for_receiver: '0' }] })
    await expect(readYourTrust({ chain: CHAIN, readContract: vi.fn().mockRejectedValue(new Error('rpc down')) } as never, LUDA, OWNER_TEST_WALLET)).rejects.toThrow()
  })
  it('the preview is the contract\'s previewRedeem for every share of the row, and throws when it can\'t be read', async () => {
    const readContract = vi.fn().mockResolvedValue([4_900_500_000_000_000n, 4_950_000_000_000_000n])
    expect(await previewWithdraw({ chain: CHAIN, readContract } as never, row())).toBe(4_900_500_000_000_000n)
    expect(readContract.mock.calls[0][0]).toMatchObject({ address: getMultiVaultAddress(13579), functionName: 'previewRedeem', args: [LUDA_SOCIAL, 1n, 4_950_000_000_000_000n] })
    await expect(previewWithdraw({ chain: CHAIN, readContract: vi.fn().mockRejectedValue(new Error('x')) } as never, row())).rejects.toThrow()
  })
})

describe('the block', () => {
  it('no positions → hidden (and nothing before the first read)', () => {
    expect(view({ rows: [] })).toBe('')
    expect(view({ rows: null })).toBe('')
  })
  it('one context → one row: context, what you put in, what a redeem pays now, your place, Redeem', () => {
    const html = view({ rows: [row(SOCIAL, LUDA_SOCIAL, 4_950_000_000_000_000n, { redeemNowWei: 4_900_500_000_000_000n, place: { place: 1, of: 3 }, since: DEC_1 })], now: DEC_1 + 30 * 86_400_000 })
    expect(count(html, 'your-trust-row')).toBe(1)
    expect(html).toMatch(/data-testid="your-trust-open"><span[^>]*>Your early Trust<\/span>/)
    expect(html).toMatch(/>Social<span[^>]*data-testid="your-trust-side">Trust<\/span><\/p>/)
    expect(html).toContain('You put in 0.00495 tTRUST.')
    expect(html).toContain('If you redeem now: 0.00490 tTRUST, after fees.')
    expect(html).toContain('You were 1st of 3. Since Dec 1.')
    expect(html).not.toContain('ounts from') // 30 days in: this person counts
    expect(html).toContain(`>${copy.REDEEM}</button>`)
    expect(html).toContain('>Take your trust back at any time.</p>')
    // Who pays a gain (thesis P7, the owner's sentence), word for word.
    expect(html).toContain('A gain is paid from the deposits of people who came later; when early people redeem, later positions are worth less.')
    expect(html).toContain('If you redeem, you stop counting here.')
  })
  it('what a redeem pays now was not read → the row says so, and prints no amount for it', () => {
    const html = view({ rows: [row()] })
    expect(html).toContain('You put in 0.00495 tTRUST.')
    expect(html).toContain('data-testid="your-trust-redeem-now" data-state="failed">We couldn’t read this right now.')
    expect(html).not.toMatch(/If you redeem now/)
    expect(count(html, 'your-trust-place')).toBe(0) // no place and no date either: neither was read
  })
  it('younger than 7 days → "Counts from", next to the date it started', () => {
    const young = row(SOCIAL, LUDA_SOCIAL, 4n * 10n ** 16n, { redeemNowWei: 39n * 10n ** 15n, place: { place: 3, of: 3 }, since: DEC_1 })
    const html = view({ rows: [young], now: DEC_1 + 2 * 86_400_000 })
    expect(html).toContain('You were 3rd of 3. Since Dec 1. Counts from Dec 8.')
    // Below the dust floor a person never counts: no date is promised.
    const dust = view({ rows: [{ ...young, putInWei: 10n ** 15n }], now: DEC_1 + 2 * 86_400_000 })
    expect(dust).not.toContain('Counts from')
  })
  it('the place: people in the order their current positions started; never guessed', () => {
    const me = OWNER_TEST_WALLET
    const entry = { attesterStakes: [person('0xaaa', DEC_1 + 5), person(me, DEC_1 + 9), person('0xbbb', DEC_1 + 1)] }
    expect(placeOf(entry, me.toLowerCase())).toEqual({ place: 3, of: 3 })
    expect(placeOf(entry, '0xbbb')).toEqual({ place: 1, of: 3 })
    expect(placeOf(entry, '0xnot-here')).toBeNull()
    expect(placeOf(undefined, me)).toBeNull()
    // One start that could not be read: nobody is given a place.
    expect(placeOf({ attesterStakes: [...entry.attesterStakes, person('0xccc', null)] }, me)).toBeNull()
    // A person with no shares left is not one of the people.
    expect(placeOf({ attesterStakes: [...entry.attesterStakes, person('0xddd', DEC_1, 0n)] }, me)).toEqual({ place: 3, of: 3 })
    expect(copy.ordinal(1) + copy.ordinal(2) + copy.ordinal(3) + copy.ordinal(4) + copy.ordinal(11) + copy.ordinal(12) + copy.ordinal(13) + copy.ordinal(21) + copy.ordinal(112))
      .toBe('1st2nd3rd4th11th12th13th21st112th')
  })
  it('two contexts → two rows', () => {
    const html = view({ rows: [row(CODING, LUDA_CODING, 10n ** 16n), row()] })
    expect(count(html, 'your-trust-row')).toBe(2)
    expect(html).toContain('data-context="AI / Coding"')
    expect(html).toContain('data-context="Social"')
  })
  it('preview failed → the sign button is disabled, and no amount is shown', () => {
    const html = view({ rows: [row()], openKey: rowKey(row()), preview: { status: 'failed' } })
    expect(signTag(html)).toMatch(/disabled=""/)
    expect(html).toContain(copy.REDEEM_PREVIEW_FAILED)
    expect(html).not.toMatch(/You get back/)
  })
  it('preview still reading → disabled; read → enabled, with what comes back', () => {
    expect(signTag(view({ rows: [row()], openKey: rowKey(row()), preview: { status: 'reading' } }))).toMatch(/disabled=""/)
    const ok = view({ rows: [row()], openKey: rowKey(row()), preview: { status: 'ok', wei: 4_900_500_000_000_000n } })
    expect(signTag(ok)).not.toMatch(/disabled/)
    expect(ok).toContain('You get back 0.00490 tTRUST, plus gas.')
    expect(ok).toContain('Redeem my trust for Social')
  })
  it('the sign rule: a read preview, nothing pending, the right network', () => {
    expect(canSignWithdraw(null, false, false)).toBe(false)
    expect(canSignWithdraw({ status: 'failed' }, false, false)).toBe(false)
    expect(canSignWithdraw({ status: 'reading' }, false, false)).toBe(false)
    expect(canSignWithdraw({ status: 'ok', wei: 1n }, true, false)).toBe(false)
    expect(canSignWithdraw({ status: 'ok', wei: 1n }, false, true)).toBe(false)
    expect(canSignWithdraw({ status: 'ok', wei: 1n }, false, false)).toBe(true)
  })
  it('after the redemption: the new read of who trusts it and the tier, with its age', () => {
    const now = { people: 1, against: 0, tier: { tier: 'unverified', display: { label: 'Unverified' } } as never, readAt: 1_000, caughtUp: true }
    const html = view({ rows: [], result: { status: 'counted', contextLabel: 'Social', now }, now: 13_000 })
    expect(html).toContain('Done. You no longer trust it for Social.')
    expect(html).toContain('Now: 1 person trusts it · Unverified · read 12 s ago')
  })
  it('no market words in this block', () => {
    const block = code('components/trust/YourTrust.tsx')
    const words = Object.entries(copy).filter(([k]) => /YOUR_TRUST|REDEEM|redeem|youPutIn|ifYouRedeemNow|yourPlace|trustingSince|trustNow|readAgo|^EARLY_|youdBeNth|youCountFrom/.test(k))
      .map(([, v]) => (typeof v === 'function' ? (v as (...a: unknown[]) => string)(1, 2, 3) : String(v))).join(' ')
    expect(words).toContain('Rewards of being early')
    // "positions" appears once, in the owner's P7 sentence; nothing else here speaks of a market.
    for (const text of [block.replace(/import[\s\S]*?from '[^']+'/g, ''), words.split(copy.EARLY_WHO_PAYS).join('')]) {
      expect(text).not.toMatch(/\bstake|\bsell|\bsold\b|\bbuy\b|bonding curve|\bcurve\b|\bmarket|\bprofit|\bshares? price|\bpositions?\b/i)
    }
    expect(words).not.toMatch(/withdraw/i) // on screen it is "Redeem" (Intuition's word)
  })
})

describe('Redeem goes straight to MultiVault, never the FeeProxy', () => {
  it('redeem(receiver, triple, curve, every share, minAssets) on MultiVault, from the signing wallet, no gas override', async () => {
    const writeContract = vi.fn().mockResolvedValue('0xhash')
    const waitForTransactionReceipt = vi.fn().mockResolvedValue({ status: 'success' })
    const walletClient = { account: { address: OWNER_TEST_WALLET }, chain: CHAIN, writeContract }
    const cfg = createWriteConfig(walletClient as never, { chain: CHAIN, waitForTransactionReceipt } as never)
    await withdrawTrust(cfg, row())
    expect(writeContract).toHaveBeenCalledTimes(1)
    const call = writeContract.mock.calls[0][0]
    expect(call.address).toBe(getMultiVaultAddress(13579))
    expect(call.address.toLowerCase()).not.toBe(FEE_PROXY_ADDRESS.toLowerCase())
    expect(call.functionName).toBe('redeem')
    expect(call.args).toEqual([OWNER_TEST_WALLET, LUDA_SOCIAL, 1n, 4_950_000_000_000_000n, 0n])
    expect(call.value).toBeUndefined()
    expect(call.gas).toBeUndefined() // CLAUDE.md: no gas on redeemFromVault
  })
  it('the block and its module never reach the FeeProxy or a deposit', () => {
    for (const f of ['lib/your-trust.ts', 'components/trust/YourTrust.tsx']) {
      expect(code(f), f).not.toMatch(/FEE_PROXY|FeeProxy|depositToVault|depositTriple|attestAgentSkill/)
    }
    expect(code('lib/your-trust.ts')).toMatch(/redeemFromVault\(cfg, row\.vaultId, row\.shares, account, row\.curveId\)/)
  })
  it('on every agent surface: the modal, /agents/[id] (both layouts) and /check/[id]', () => {
    expect(code('app/agents/agents-client.tsx')).toMatch(/<YourTrust agentId=\{selectedAgent\.term_id\}/)
    expect(code('app/agents/[id]/agent-detail-client.tsx').match(/<YourTrust agentId=/g)).toHaveLength(1) // one card for both tiers (Etap 18)
    expect(code('app/check/[id]/page.tsx')).toMatch(/<CheckYourTrust agentId=\{found\.id\} \/>/)
  })
})
