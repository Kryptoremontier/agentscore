/**
 * Etap 12, "the market panel becomes two plain lines" (plan §8): "Backing: X tTRUST by N wallets",
 * and for a wallet with a backing position its amount and Redeem backing, from the contract's
 * previewRedeem. Nobody is left with a locked deposit: every side and curve with shares gets a
 * Redeem backing; a preview not read leaves the button off.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { parseEther } from 'viem'
import { backingTotalsOf, canRedeem, readWalletBacking, type BackingReadDeps } from '../backing-lines'
import * as copy from '../people-copy'
import { BackThisAgentSection } from '../../components/profile/BackThisAgentSection'

const SRC = path.join(__dirname, '..', '..')
const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const ATOM = '0x' + 'a'.repeat(64)
const COUNTER = '0x' + 'c'.repeat(64)
const W1 = '0x1111111111111111111111111111111111111111'
const W2 = '0x2222222222222222222222222222222222222222'
const row = (term: string, account: string, shares: bigint, dep: bigint | null, red: bigint | null) => ({
  term_id: term, account_id: account, shares: shares.toString(),
  total_deposit_assets_after_total_fees: dep == null ? null : dep.toString(),
  total_redeem_assets_for_receiver: red == null ? null : red.toString(),
})

describe('the first line: Backing: X tTRUST by N wallets', () => {
  it('X = put in minus taken out by the live wallets on the atom vault; N = those wallets', () => {
    const t = backingTotalsOf([
      row(ATOM, W1, 10n, parseEther('0.05'), parseEther('0.01')),
      row(ATOM, W2.toUpperCase().replace('0X', '0x'), 5n, parseEther('0.02'), 0n),
      row(ATOM, W2, 1n, parseEther('0.001'), 0n), // the same wallet on another curve: one wallet
      row(COUNTER, W1, 3n, parseEther('1'), 0n), // against: not backing on the atom vault
      row(ATOM, '0x3333333333333333333333333333333333333333', 0n, parseEther('9'), 0n), // left: not live
    ], ATOM.toUpperCase().replace('0X', '0x'))
    expect(t).toEqual({ putInWei: parseEther('0.061'), wallets: 2 })
    expect(copy.backingLine('0.071', 2)).toBe('Backing: 0.071 tTRUST by 2 wallets')
    expect(copy.backingLine('0.01', 1)).toBe('Backing: 0.01 tTRUST by 1 wallet')
  })

  it('a wallet that took out more than it put in adds nothing, never a negative', () => {
    expect(backingTotalsOf([row(ATOM, W1, 1n, parseEther('0.01'), parseEther('0.02'))], ATOM).putInWei).toBe(0n)
  })

  it('an amount not read is null (the line says it could not read), never 0', () => {
    expect(backingTotalsOf([row(ATOM, W1, 1n, null, null)], ATOM).putInWei).toBeNull()
    expect(backingTotalsOf([], ATOM)).toEqual({ putInWei: 0n, wallets: 0 })
  })
})

function deps(shares: Record<string, bigint | Error>, previews: Record<string, bigint | Error> = {}): BackingReadDeps {
  return {
    getShares: async (_account, termId, curveId) => {
      const v = shares[`${termId}:${curveId}`] ?? 0n
      if (v instanceof Error) throw v
      return v
    },
    previewRedeem: async (termId, curveId, s) => {
      const v = previews[`${termId}:${curveId}`] ?? s / 2n
      if (v instanceof Error) throw v
      return v
    },
  }
}

describe('the second line: your backing and Redeem backing', () => {
  it('every side and curve with shares, each with the contract\'s preview on its own curve', async () => {
    const h = await readWalletBacking(deps({ [`${ATOM}:1`]: 100n, [`${ATOM}:2`]: 40n, [`${COUNTER}:1`]: 8n }), W1, ATOM, COUNTER)
    expect(h.map((x) => [x.side, x.termId, x.curveId, x.shares, x.valueWei])).toEqual([
      ['for', ATOM, 1n, 100n, 50n], ['for', ATOM, 2n, 40n, 20n], ['against', COUNTER, 1n, 8n, 4n],
    ])
    expect(h.every(canRedeem)).toBe(true)
  })

  it('nothing held: no line, no button', async () => {
    expect(await readWalletBacking(deps({}), W1, ATOM, null)).toEqual([])
  })

  it('a preview not read: the amount is unknown and Redeem backing is off for that position only', async () => {
    const h = await readWalletBacking(deps({ [`${ATOM}:1`]: 100n, [`${ATOM}:2`]: 40n }, { [`${ATOM}:2`]: new Error('rpc') }), W1, ATOM, null)
    expect(h.map((x) => [x.curveId, x.valueWei, canRedeem(x)])).toEqual([[1n, 50n, true], [2n, null, false]])
  })

  it('a shares read that fails throws: holding nothing is never the answer to a read that did not happen', async () => {
    await expect(readWalletBacking(deps({ [`${COUNTER}:2`]: new Error('rpc') }), W1, ATOM, COUNTER)).rejects.toThrow('rpc')
  })

  it('the copy has no market word', () => {
    const lines = [
      copy.backingLine('1', 2), copy.BACKING_NONE_LINE, copy.BACKING_UNREAD_LINE, copy.yourBackingLine('1', 'for'),
      copy.yourBackingLine('1', 'against'), copy.REDEEM_BACKING, copy.REDEEM_BACKING_PREVIEW, copy.REDEEM_BACKING_UNREAD,
      copy.YOUR_BACKING_UNREAD, copy.SEE_BACKING, copy.SEE_BACKING_NOTE,
    ].join(' ').toLowerCase()
    for (const w of copy.WORDS_NOT_ON_AGENT_SCREENS) expect(lines, w).not.toContain(w.toLowerCase())
    expect(copy.REDEEM_BACKING).toBe('Redeem backing')
  })
})

describe('the surfaces: no Buy, no Sell, no PnL, no curve, and the deposit stays redeemable', () => {
  it('the backing lines: the button is off without a preview; a failed read says so', () => {
    const c = code('components/agents/BackingLines.tsx')
    expect(c).toMatch(/disabled=\{!ok\}/)
    expect(c).toMatch(/const ok = canRedeem\(h\)/)
    expect(c).toMatch(/\{YOUR_BACKING_UNREAD\}/)
    expect(c).toMatch(/let cancelled = false/)
  })

  it('the modal: no Buy/Sell panel, no curve chart, no shares × price; Redeem backing goes to the redeem on its own curve', () => {
    const m = code('app/agents/agents-client.tsx')
    expect(m).not.toMatch(/BondingCurveChart|tradeAction|useBuyPreview|useSellPreview|Bonding Curve|'Buy'|'Sell'|>Buy<|>Sell<|Buy Shares|Sell \$\{|Your Position|Your Holdings/)
    expect(m).not.toMatch(/\* onChainPrice\)/)
    // Redeem backing → the confirm dialog → redeemFromVault with the position's shares and curve.
    expect(m).toMatch(/type: h\.side === 'for' \? 'redeem_trust' : 'redeem_distrust'/)
    expect(m).toMatch(/knownShares: h\.shares\.toString\(\),\s*curveId: h\.curveId\.toString\(\)/)
    expect(m).toMatch(/redeemFromVault\(\s*cfg,\s*redeemVaultId,\s*sharesToRedeem,\s*address as `0x\$\{string\}`,\s*redeemCurveId,\s*\)/)
  })

  it('the redeem goes straight to MultiVault with no gas override', () => {
    const intuition = code('lib/intuition.ts')
    const fn = intuition.slice(intuition.indexOf('export async function redeemFromVault'), intuition.indexOf('const receipt', intuition.indexOf('export async function redeemFromVault')))
    expect(fn).toMatch(/functionName: 'redeem'/)
    expect(fn).not.toMatch(/\bgas:/)
  })

  it('the profile: backing in its own block, linking to the modal\'s lines', () => {
    const html = renderToStaticMarkup(createElement(BackThisAgentSection, null, 'x'))
    expect(copy.CARD_ROW.backing).toBeTruthy() // Etap 18: the row names it, so the block has no second heading
    expect(html).toContain(copy.BACKING_EXPLAINER)
    expect(html.toLowerCase()).not.toMatch(/\bbuy\b|\bsell\b|bonding curve|pnl/)
    expect(code('app/agents/[id]/agent-detail-client.tsx')).not.toMatch(/Buy \/ Sell|Back with tTRUST/)
  })
})
