/**
 * Etap 14j — not enough tTRUST, and the way to the faucet. Before any signature that carries value
 * the wallet's balance is compared with the total the contract asks plus a gas margin read from the
 * chain; short or not read, nothing is offered to sign. The faucet is Intuition's own, one constant.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { parseEther, type PublicClient } from 'viem'
import { intuitionTestnet, intuitionMainnet } from '@0xintuition/protocol'
import { enoughFor, gasMarginWei, readGasPrice, readCheapestTrust, cheapestTrust, forgetCheapestTrust, CHEAPEST_TRUST_TTL_MS } from '../enough-balance'
import { DEPOSIT_GAS, CREATE_TRIPLE_GAS, ITEM_ATOM_GAS, resetContractMinimumsCacheForTests, resetFeeConfigCacheForTests } from '../intuition'
import { TESTNET_FAUCET_URL, INTUITION_HUB_URL, FAUCET_CHAIN_ID, faucetFor } from '../intuition-links'
import { walletShort, GET_FREE_TTRUST, BALANCE_UNREAD, LOW_ON_TTRUST, HOW_QUESTIONS } from '../people-copy'
import { feeProxyAnswer } from './fee-proxy-fake'
import { shownBalance } from '../shown-balance'

const src = (...p: string[]) => readFileSync(path.join(__dirname, '..', '..', ...p), 'utf8')
const read = (wei: bigint) => ({ status: 'read', wei }) as const
const GWEI = 10n ** 9n

describe('the verdict: balance against the total plus gas', () => {
  // The case seen on production: 0.080 tTRUST, a first Trust on a new tool (0.241000000003).
  const newTool = { totalWei: parseEther('0.241000000003'), gasLimit: ITEM_ATOM_GAS + CREATE_TRIPLE_GAS }

  it('0.080 tTRUST for a total of 0.241001: short, with what the wallet has and what it needs', () => {
    const v = enoughFor(read(parseEther('0.08')), newTool, read(GWEI))
    expect(v).toEqual({ status: 'short', haveWei: parseEther('0.08'), needWei: newTool.totalWei + newTool.gasLimit * GWEI })
  })

  it('the margin is the gas the signatures are sent with times the price the chain answers', () => {
    expect(gasMarginWei(DEPOSIT_GAS, 3n * GWEI)).toBe(DEPOSIT_GAS * 3n * GWEI)
    const cost = { totalWei: parseEther('0.041'), gasLimit: DEPOSIT_GAS }
    const need = (price: bigint) => { const v = enoughFor(read(parseEther('1')), cost, read(price)); return v.status === 'enough' ? v.needWei : null }
    expect(need(GWEI)).toBe(cost.totalWei + DEPOSIT_GAS * GWEI)
    expect(need(50n * GWEI)).toBe(cost.totalWei + DEPOSIT_GAS * 50n * GWEI)
    // The total alone is not enough: the same balance is short once the gas is counted.
    expect(enoughFor(read(cost.totalWei), cost, read(GWEI)).status).toBe('short')
    expect(enoughFor(read(cost.totalWei + DEPOSIT_GAS * GWEI), cost, read(GWEI)).status).toBe('enough')
    expect(enoughFor(read(cost.totalWei + DEPOSIT_GAS * GWEI - 1n), cost, read(GWEI)).status).toBe('short')
  })

  it('fail closed: a balance or a gas price not read is "unread", never enough', () => {
    const cost = { totalWei: 1n, gasLimit: 1n }
    expect(enoughFor({ status: 'unread' }, cost, read(1n))).toEqual({ status: 'unread' })
    expect(enoughFor(read(parseEther('100')), cost, { status: 'unread' })).toEqual({ status: 'unread' })
    expect(enoughFor({ status: 'unread' }, null, { status: 'loading' })).toEqual({ status: 'unread' })
  })

  it('a read in flight, or no cost yet, is "waiting": nothing to sign yet', () => {
    const cost = { totalWei: 1n, gasLimit: 1n }
    expect(enoughFor({ status: 'loading' }, cost, read(1n))).toEqual({ status: 'waiting' })
    expect(enoughFor(read(5n), cost, { status: 'loading' })).toEqual({ status: 'waiting' })
    expect(enoughFor(read(5n), null, read(1n))).toEqual({ status: 'waiting' })
  })

  it('no amount of tTRUST and no gas price is typed in the module', () => {
    const code = src('lib', 'enough-balance.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    expect(code).not.toMatch(/parseEther|parseGwei|\d+n\s*\*\*|0\.\d/)
    expect(code.match(/\b\d[\d_]*n?\b/g) ?? []).toEqual(['60_000', '0']) // the TTL, and the chain id's fallback key
  })
})

describe('reads', () => {
  const MIN = parseEther('0.01')
  const client = (o: { fees?: () => Promise<{ maxFeePerGas?: bigint; gasPrice?: bigint }>; gasPrice?: () => Promise<bigint>; counts?: { n: number } }) => ({
    chain: { id: intuitionTestnet.id },
    estimateFeesPerGas: o.fees ?? (async () => ({ maxFeePerGas: 2n * GWEI })),
    getGasPrice: o.gasPrice ?? (async () => GWEI),
    readContract: async ({ functionName, args }: { functionName: string; args?: readonly unknown[] }) => {
      if (o.counts) o.counts.n++
      const fee = feeProxyAnswer(functionName, args)
      if (fee !== undefined) return fee
      if (functionName === 'generalConfig') return ['0x0', '0x0', 0n, 0n, MIN, 0n, 0n, 0n]
      if (functionName === 'getAtomCost' || functionName === 'getTripleCost') return parseEther('0.1')
      throw new Error(`unexpected read ${functionName}`)
    },
  }) as unknown as PublicClient

  beforeEach(() => { forgetCheapestTrust(); resetContractMinimumsCacheForTests(); resetFeeConfigCacheForTests() })

  it('the gas price is the chain\'s fee estimate; a chain without one answers its gas price', async () => {
    expect(await readGasPrice(client({}))).toBe(2n * GWEI)
    expect(await readGasPrice(client({ fees: async () => { throw new Error('no 1559') } }))).toBe(GWEI)
    expect(await readGasPrice(client({ fees: async () => ({ gasPrice: 7n }) }))).toBe(7n)
  })

  it('a chain that does not answer is an error, never a number', async () => {
    const dead = client({ fees: async () => { throw new Error('down') }, gasPrice: async () => { throw new Error('down') } })
    await expect(readGasPrice(dead)).rejects.toThrow()
    await expect(readCheapestTrust(dead)).rejects.toThrow()
  })

  it('the cheapest Trust: the contract\'s minimum deposit, the FeeProxy\'s answer for it, and the gas of one deposit', async () => {
    expect(await readCheapestTrust(client({}))).toBe(MIN + (MIN * 250n) / 10_000n + DEPOSIT_GAS * 2n * GWEI)
  })

  it('kept a minute per chain; a failed read is not kept', async () => {
    const counts = { n: 0 }
    const c = client({ counts })
    const first = await cheapestTrust(c, 1_000)
    const reads = counts.n
    expect(await cheapestTrust(c, 1_000 + CHEAPEST_TRUST_TTL_MS - 1)).toBe(first)
    expect(counts.n).toBe(reads)
    forgetCheapestTrust()
    const dead = client({ fees: async () => { throw new Error('down') }, gasPrice: async () => { throw new Error('down') } })
    await expect(cheapestTrust(dead, 1_000)).rejects.toThrow()
    await new Promise((r) => setTimeout(r, 0))
    expect(await cheapestTrust(c, 1_001)).toBe(first)
  })
})

describe('a balance on screen: 4 decimals, rounded down', () => {
  it('0.0797…, never more than the wallet holds', () => {
    expect(shownBalance(79_712_345_678_901_234n)).toBe('0.0797')
    expect(shownBalance(79_799_999_999_999_999n)).toBe('0.0797')
    expect(shownBalance(parseEther('1'))).toBe('1.0000')
    expect(shownBalance(parseEther('12.5'))).toBe('12.5000')
    expect(shownBalance(0n)).toBe('0.0000')
    expect(shownBalance(99_999_999_999_999n)).toBe('0.0000')
  })
  it('every balance a screen prints goes through it', () => {
    for (const f of [['components', 'wallet', 'WalletButton.tsx'], ['components', 'attest', 'AttestButton.tsx'], ['components', 'admin', 'SeedAtomsCard.tsx'], ['components', 'intuforge', 'ForgeStakeButtons.tsx']]) {
      expect(src(...f), f.join('/')).toMatch(/shownBalance\(/)
      expect(src(...f), f.join('/')).not.toMatch(/balance[A-Za-z.]*\)*\)\.toFixed\(/)
    }
  })
})

describe('the faucet: Intuition\'s own, one constant, testnet only', () => {
  it('the testnet\'s faucet is the Intuition testnet hub; any other chain has none', () => {
    expect(TESTNET_FAUCET_URL).toBe(INTUITION_HUB_URL)
    expect(new URL(TESTNET_FAUCET_URL).hostname).toBe('testnet.hub.intuition.systems')
    expect(FAUCET_CHAIN_ID).toBe(intuitionTestnet.id)
    expect(faucetFor(intuitionTestnet.id)).toBe(TESTNET_FAUCET_URL)
    expect(faucetFor(intuitionMainnet.id)).toBeNull()
    expect(faucetFor(1)).toBeNull()
    expect(faucetFor(undefined)).toBeNull()
  })

  it('the button takes its address from faucetFor and opens a new tab', () => {
    const button = src('components', 'wallet', 'FaucetButton.tsx')
    expect(button).toMatch(/target="_blank"/)
    expect(button).toMatch(/rel="noopener noreferrer"/)
    expect(button).toContain('{GET_FREE_TTRUST}')
    expect(button).not.toMatch(/https?:\/\//)
    for (const f of [['components', 'attest', 'AttestButton.tsx'], ['components', 'admin', 'SeedAtomsCard.tsx']]) {
      expect(src(...f), f.join('/')).toMatch(/const faucet = faucetFor\(chainId\)/)
      expect(src(...f), f.join('/')).toMatch(/\{faucet && <FaucetButton href=\{faucet\}/)
    }
  })
})

describe('the words, and where they are drawn', () => {
  it('the line, the button and the unread line', () => {
    expect(walletShort(shownBalance(parseEther('0.08')), '0.241001')).toBe('Your wallet has 0.0800 tTRUST. This needs about 0.241001.')
    expect(GET_FREE_TTRUST).toBe('Get free tTRUST')
    expect(BALANCE_UNREAD).toBe('Couldn’t read your balance right now')
    expect(LOW_ON_TTRUST).toBe('Low on tTRUST')
  })

  it('the dialog: short or unread stands where the sign button was, and nothing runs', () => {
    const dialog = src('components', 'attest', 'AttestButton.tsx')
    expect(dialog).toMatch(/enough\.status === 'short' \? \(\s*<div[^>]*data-testid="trust-short"/)
    expect(dialog).toMatch(/enough\.status === 'unread' \? \(\s*<div[^>]*data-testid="balance-unread"/)
    expect(dialog).toMatch(/walletShort\(shownBalance\(enough\.haveWei\), costAmount\(enough\.needWei\)\)/)
    expect(dialog).toMatch(/const enough = enoughFor\(balanceReadOf\(balanceQuery\), preview, gasPrice\)/)
    // Read again when the person comes back to the tab, and while it is short.
    expect(dialog).toMatch(/refetchOnWindowFocus: 'always'/)
    expect(dialog).toMatch(/shortNow \|\| q\.state\.data\?\.value === 0n\) \? BALANCE_RECHECK_MS : false/)
    // The amount field is not inside the short branch: it stays editable.
    expect(dialog.indexOf('data-testid="trust-amount"')).toBeLessThan(dialog.indexOf('data-testid="trust-short"'))
  })

  it('the seed atoms card: the same verdict, with the simulation\'s total and gas', () => {
    const card = src('components', 'admin', 'SeedAtomsCard.tsx')
    expect(card).toMatch(/enoughFor\(balance, sim\?\.ok \? \{ totalWei: sim\.totalWei, gasLimit: sim\.gas \} : null, gasPrice\)/)
    expect(card).toMatch(/enough\.status !== 'enough'\) return/)
    expect(card).toMatch(/data-testid="seed-atoms-balance-unread"/)
    expect(card).toMatch(/addEventListener\('visibilitychange'/)
  })

  it('You and the wallet menu draw "Low on tTRUST"; a redeem is exempt', () => {
    expect(src('components', 'you', 'YouPage.tsx')).toMatch(/<LowOnTrust /)
    expect(src('components', 'wallet', 'WalletButton.tsx')).toMatch(/<LowOnTrust /)
    const line = src('components', 'wallet', 'FaucetButton.tsx')
    expect(line).toMatch(/balance\.value < cheapest/)
    expect(line).toMatch(/if \(!low \|\| !faucet\) return null/)
    for (const f of [['components', 'agents', 'BackingLines.tsx'], ['lib', 'your-holdings.ts'], ['lib', 'backing-lines.ts']]) {
      expect(src(...f), f.join('/')).not.toMatch(/enough-balance/)
    }
  })

  it('/how: "Where do I get tTRUST?" names the faucet and says testnet tTRUST has no value', () => {
    const q = HOW_QUESTIONS.find((x) => x.id === 'where-ttrust')!
    expect(q.q).toBe('Where do I get tTRUST?')
    expect(q.group).toBe('basics')
    expect(q.link).toEqual({ href: TESTNET_FAUCET_URL, text: GET_FREE_TTRUST, external: true })
    expect(q.a({} as never)).toContain('Testnet tTRUST has no value')
    expect(src('components', 'how', 'HowPage.tsx')).toMatch(/q\.link\.external \? \(\s*<a href=\{q\.link\.href\} target="_blank" rel="noopener noreferrer"/)
  })

  it('green and red stay the two sides: no colour of either in the new pieces', () => {
    const button = src('components', 'wallet', 'FaucetButton.tsx')
    expect(button).not.toMatch(/#2ECC71|#EF4444|(text|bg|border)-(green|red|emerald|rose)/i)
    const dialog = src('components', 'attest', 'AttestButton.tsx')
    const short = dialog.slice(dialog.indexOf('data-testid="trust-short"') - 200, dialog.indexOf('data-testid="trust-sign"'))
    expect(short).not.toMatch(/#2ECC71|#EF4444|SIDE_COLOR|(text|bg|border)-(green|red)/i)
  })
})
