/**
 * STAND-IN DATA for the harness (Etap 10a). Test-side only, in this browser only.
 *
 * Two states the etap adds cannot be shot from live data on 2026-12-06: nobody holds a Trust
 * position on curve 2 on any AgentScore agent yet, and nobody who trusts one is younger than 7 days.
 * This module adds, to what the page reads, two positions that DO NOT EXIST on chain:
 *
 *   - the presented wallet (the FeeProxy admin wallet, which really trusts Luda for Knowledge /
 *     Productivity on curve 1) also holds a curve-2 position on the same triple;
 *   - one more person (an address with no key) holds a curve-2 position there, 2 days old.
 *
 * Their numbers are not made up: they are the read-only simulation of exactly this — two people
 * depositing 0.04 tTRUST each on curve 2 of that triple — on testnet 13579, block 9,587,548
 * (`eth_simulateV1`; nothing was sent): the shares each deposit gives, and what the contract's
 * previewRedeem pays the first of them afterwards. The dates are relative to the run.
 *
 * Everything else on the page stays the live read. Nothing here reaches the app's own code: the
 * indexer's answers are extended in `page.route`, and the two contract reads about the first
 * position are answered through the harness wallet's `callAnswers`.
 */
import type { Page, Route } from '@playwright/test'
import { indexerTicket } from './indexer-pace'
import { encodeFunctionData, encodeFunctionResult, parseAbi } from 'viem'

const GRAPHQL = 'https://testnet.intuition.sh/v1/graphql'

/** Luda — is skilled in — Knowledge / Productivity (a live triple). */
export const STAND_IN_TRIPLE = '0x54c64639c1f937890f5f67e65e9bcc708c5c6cce7cb9118c705c235c1fc94f75'
/** No key exists for this address. */
export const STAND_IN_PERSON = '0x00000000000000000000000000000000A11cE002'

const SIM = {
  block: 9_587_548,
  /** What the vault keeps of a 0.04 tTRUST deposit (its 1% fee). */
  putInWei: '39600000000000000',
  first: { shares: '38144961881037875', redeemNow: 41_893_862_471_788_111n },
  second: { shares: '35614569628350191' },
} as const

const MV = parseAbi([
  'function getShares(address account, bytes32 termId, uint256 curveId) view returns (uint256)',
  'function previewRedeem(bytes32 termId, uint256 curveId, uint256 shares) view returns (uint256 assetsAfterFees, uint256 sharesUsed)',
])

/** The contract reads about the presented wallet's stand-in curve-2 position, for the harness wallet. */
export function standInCallAnswers(wallet: string): Record<string, `0x${string}`> {
  const shares = BigInt(SIM.first.shares)
  const triple = STAND_IN_TRIPLE as `0x${string}`
  return {
    [encodeFunctionData({ abi: MV, functionName: 'getShares', args: [wallet as `0x${string}`, triple, 2n] }).toLowerCase()]:
      encodeFunctionResult({ abi: MV, functionName: 'getShares', result: shares }),
    [encodeFunctionData({ abi: MV, functionName: 'previewRedeem', args: [triple, 2n, shares] }).toLowerCase()]:
      encodeFunctionResult({ abi: MV, functionName: 'previewRedeem', result: [SIM.first.redeemNow, shares] }),
  }
}

interface GqlBody { query?: string; variables?: { vaultIds?: string[]; vaults?: string[]; offset?: number } }

/** Extend the indexer's answers (in this browser) with the two stand-in positions and their deposits. */
export async function installEarlyTrustStandIn(page: Page, wallet: string) {
  const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString()
  const position = (account: string, shares: string) => ({
    id: `${STAND_IN_TRIPLE}-2-${account.toLowerCase()}-stand-in`, term_id: STAND_IN_TRIPLE, account_id: account, shares,
    curve_id: '2', total_deposit_assets_after_total_fees: SIM.putInWei, total_redeem_assets_for_receiver: '0',
  })
  const deposit = (account: string, shares: string, logIndex: number) => ({
    id: `stand-in-${logIndex}`, term_id: STAND_IN_TRIPLE, curve_id: '2', receiver_id: account, shares,
    created_at: twoDaysAgo, block_number: String(SIM.block), log_index: logIndex,
  })
  const positions = [position(wallet, SIM.first.shares), position(STAND_IN_PERSON, SIM.second.shares)]
  const deposits = [deposit(wallet, SIM.first.shares, 1), deposit(STAND_IN_PERSON, SIM.second.shares, 2)]

  await page.route(GRAPHQL, async (route: Route) => {
    const body = (route.request().postDataJSON() ?? {}) as GqlBody
    const query = body.query ?? ''
    const about = (ids?: string[]) => !!ids?.includes(STAND_IN_TRIPLE)
    const op = /query\s+(\w+)/.exec(query)?.[1] ?? ''
    const touches = (op.startsWith('VaultPositions') || op.startsWith('VaultDeposits')) ? about(body.variables?.vaultIds)
      : op === 'YourTrustPositions' ? about(body.variables?.vaults) : false
    // What the stand-in does not touch goes on to the page's own handler: paced and shared there (indexer-pace.ts).
    if (!touches) return route.fallback()
    // This handler answers from the network itself, so it takes the request's turn itself.
    await indexerTicket()
    const real = await route.fetch()
    const json = await real.json() as { data?: Record<string, unknown> }
    const data = json.data
    if (!data) return route.fulfill({ response: real })
    const firstPage = (body.variables?.offset ?? 0) === 0
    const bump = (field: string, by: number) => {
      const agg = data[field] as { aggregate?: { count?: number } } | undefined
      if (agg?.aggregate && typeof agg.aggregate.count === 'number') agg.aggregate.count += by
    }
    // The pager asks for the first page and its count in one document (lib/gql-pager.ts), or separately.
    if (op === 'VaultPositions' && firstPage) data.positions = [...(data.positions as unknown[]), ...positions]
    if (op === 'VaultPositions' || op === 'VaultPositionsCount') bump('positions_aggregate', positions.length)
    if (op === 'VaultDeposits' && firstPage) data.deposits = [...(data.deposits as unknown[]), ...deposits]
    if (op === 'VaultDeposits' || op === 'VaultDepositsCount') bump('deposits_aggregate', deposits.length)
    if (op === 'YourTrustPositions') {
      const { curve_id, shares, term_id, total_deposit_assets_after_total_fees, total_redeem_assets_for_receiver } = positions[0]
      data.positions = [...(data.positions as unknown[]), { term_id, curve_id, shares, total_deposit_assets_after_total_fees, total_redeem_assets_for_receiver }]
    }
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(json) })
  })
}
