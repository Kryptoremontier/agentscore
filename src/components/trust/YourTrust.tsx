'use client'

/**
 * "Your early Trust" (Etap 9c "Your trust"; Etap 10a) — on the agent modal, /agents/[id] and
 * /check/[id], when a wallet is connected, and only for that wallet: every trust context it trusts
 * the agent for, with "You put in X", "If you redeem now: Y" (the contract's own preview), its
 * place among the people who trust it ("1st of 3"), who pays a gain (thesis P7), and "Redeem".
 *
 * Redeem opens a confirm step with the contract's live preview of what comes back (re-read every
 * 15 s while open). No preview, no signing: a failed read disables the button and shows no number.
 * The redemption goes straight to MultiVault (lib/your-trust.ts) — no FeeProxy, no fee. Afterwards
 * "N people trust it" and the tier come from a new read, with its age.
 *
 * Trust words only in this block — no market words (src/lib/__tests__/your-trust.test.ts reads it).
 */

import { useEffect, useState } from 'react'
import { useAccount, usePublicClient, useWalletClient } from 'wagmi'
import { Loader2, Check, AlertTriangle } from 'lucide-react'
import { createWriteConfig } from '@/lib/intuition'
import { ATTEST_CHAIN_ID } from '@/lib/attest-gate'
import { formatTTrust } from '@/lib/format'
import {
  readYourTrust, previewWithdraw, withdrawTrust, waitForTrustNow,
  type YourTrustRow, type TrustNow, type YourSide,
} from '@/lib/your-trust'
import {
  YOUR_TRUST_HEADING, YOUR_TRUST_NOTE, YOUR_TRUST_UNREAD, REDEEM, REDEEM_HELPER, REDEEM_KEEP,
  youPutIn, ifYouRedeemNow, EARLY_UNREAD, yourPlace, trustingSince, countsFromLine,
  redeemPreview, REDEEM_PREVIEW_READING, REDEEM_PREVIEW_FAILED, REDEEM_RETRY, redeemSign,
  REDEEM_PENDING, REDEEM_CANCELLED, REDEEM_FAILED, redeemDone, REDEEM_COUNTING,
  REDEEM_COUNT_UNREAD, REDEEM_INDEXING, readAgo, trustNowLine, VOUCH_WRONG_NETWORK,
  YOUR_AGAINST_LABEL, YOUR_TRUST_LABEL, redeemAgainstSign, redeemAgainstDone, yourPlaceAgainst,
} from '@/lib/people-copy'
import { isPastDustFloor } from '@/lib/agent-tier'
import { countsAt, countsFromOf } from '@/lib/trust-age'
import { requestRefresh } from '@/lib/refresh-client'
import { ContextIcon } from './ContextIcon'
import { CardRow } from './CardRow'
import { BlockBoundary } from '@/components/shared/BlockBoundary'
import { YOUR_TRUST_BLOCK_UNREAD } from '@/lib/people-copy'

export type PreviewState = { status: 'reading' } | { status: 'ok'; wei: bigint } | { status: 'failed' }

export type WithdrawResult =
  | { status: 'counting'; contextLabel: string; side?: YourSide }
  | { status: 'counted'; contextLabel: string; now: TrustNow; side?: YourSide }
  | { status: 'count-unread'; contextLabel: string; side?: YourSide }

/** tTRUST with enough digits to tell small amounts apart (0.00495 vs 0.00490). */
export const trustAmount = (wei: bigint) => formatTTrust(wei, { decimals: wei < 10n ** 16n ? 5 : 4 })

export const rowKey = (r: Pick<YourTrustRow, 'vaultId' | 'curveId'>) => `${r.vaultId.toLowerCase()}:${r.curveId}`

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The sign button is enabled only with a preview read from the contract, nothing pending, on the right network. */
export function canSignWithdraw(preview: PreviewState | null, pending: boolean, wrongNetwork: boolean): boolean {
  return !!preview && preview.status === 'ok' && !pending && !wrongNetwork
}

export interface YourTrustViewProps {
  /** null = not read yet (nothing drawn); 'unread' = the read failed. */
  rows: YourTrustRow[] | 'unread' | null
  openKey: string | null
  preview: PreviewState | null
  pending: boolean
  wrongNetwork: boolean
  error: string | null
  result: WithdrawResult | null
  /** "now" for the age of the after-redeem read and for "counts from" (ms). */
  now: number
  onOpen?: (key: string) => void
  onCancel?: () => void
  onConfirm?: () => void
  onRetryPreview?: () => void
}

/** The block itself — pure (props in, markup out). Hidden when the wallet trusts nothing here and nothing just happened. */
export function YourTrustView(p: YourTrustViewProps) {
  if (p.rows === null) return null
  if (Array.isArray(p.rows) && p.rows.length === 0 && !p.result) return null
  return (
    <CardRow title={YOUR_TRUST_HEADING} testId="your-trust" startOpen={!!p.result}>
      <p className="text-sm text-[#B5BDC6]" data-testid="your-trust-note">{YOUR_TRUST_NOTE}</p>
      <p className="mt-1 text-xs text-[#7A838D]" data-testid="redeem-helper">{REDEEM_HELPER}</p>

      {p.rows === 'unread' && (
        <p className="mt-3 text-sm text-[#B5BDC6]" data-testid="your-trust-unread">{YOUR_TRUST_UNREAD}</p>
      )}

      {Array.isArray(p.rows) && p.rows.length > 0 && (
        <ul className="mt-3 divide-y divide-white/[0.06]">
          {p.rows.map((row) => {
            const key = rowKey(row)
            const open = p.openKey === key
            return (
              <li key={key} className="py-3" data-testid="your-trust-row" data-context={row.context.label} data-curveid={String(row.curveId)} data-side={row.side}>
                <div className="flex items-center gap-3">
                  <ContextIcon label={row.context.label} className="w-4 h-4 shrink-0 text-[#C8963C]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-white break-words">
                      {row.context.label}
                      {/* Which side this row is: both are listed, each with its own Redeem. */}
                      <span className={`ml-2 text-xs ${row.side === 'against' ? 'text-[#F97316]' : 'text-[#7A838D]'}`} data-testid="your-trust-side">
                        {row.side === 'against' ? YOUR_AGAINST_LABEL : YOUR_TRUST_LABEL}
                      </span>
                    </p>
                    {/* What the wallet put in, and what the contract pays for it now — or that we couldn't read it. Never a guess. */}
                    <p className="text-xs text-[#B5BDC6]" data-testid="your-trust-amount">
                      {youPutIn(trustAmount(row.putInWei))}{' '}
                      {row.redeemNowWei !== null
                        ? <span data-testid="your-trust-redeem-now" data-state="ok">{ifYouRedeemNow(trustAmount(row.redeemNowWei))}</span>
                        : <span className="text-[#F59E0B]" data-testid="your-trust-redeem-now" data-state="failed">{EARLY_UNREAD}</span>}
                    </p>
                    {(row.place || row.since !== null) && (
                      <p className="text-xs text-[#7A838D]" data-testid="your-trust-place">
                        {[
                          row.place ? (row.side === 'against' ? yourPlaceAgainst : yourPlace)(row.place.place, row.place.of) : null,
                          row.since !== null ? trustingSince(row.since) : null,
                          row.since !== null && isPastDustFloor(row.putInWei) && !countsAt(row.since, p.now) ? `${capital(countsFromLine(countsFromOf(row.since)))}.` : null,
                        ].filter(Boolean).join(' ')}
                      </p>
                    )}
                  </div>
                  {!open && (
                    <div className="shrink-0 text-right">
                      <button
                        type="button"
                        className="btn-secondary !min-h-[40px] !px-4 !py-2 text-sm"
                        onClick={() => p.onOpen?.(key)}
                        disabled={p.pending}
                        data-testid="withdraw-open"
                      >
                        {REDEEM}
                      </button>
                    </div>
                  )}
                </div>
                {open && <WithdrawConfirm row={row} {...p} />}
              </li>
            )
          })}
        </ul>
      )}

      {p.result && <ResultLine result={p.result} now={p.now} />}
    </CardRow>
  )
}

function WithdrawConfirm({ row, preview, pending, wrongNetwork, error, onCancel, onConfirm, onRetryPreview }: YourTrustViewProps & { row: YourTrustRow }) {
  const enabled = canSignWithdraw(preview, pending, wrongNetwork)
  return (
    <div className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 space-y-3" data-testid="withdraw-confirm">
      {(!preview || preview.status === 'reading') && (
        <p className="text-xs flex items-center gap-1.5 text-[#7A838D]" data-testid="withdraw-preview" data-state="reading">
          <Loader2 className="w-3 h-3 animate-spin" /> {REDEEM_PREVIEW_READING}
        </p>
      )}
      {preview?.status === 'ok' && (
        <p className="text-sm text-white" data-testid="withdraw-preview" data-state="ok">{redeemPreview(trustAmount(preview.wei))}</p>
      )}
      {preview?.status === 'failed' && (
        <div className="text-xs text-[#F59E0B] flex items-start gap-1.5" data-testid="withdraw-preview" data-state="failed">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            {REDEEM_PREVIEW_FAILED}{' '}
            <button type="button" className="underline hover:text-white" onClick={onRetryPreview}>{REDEEM_RETRY}</button>
          </span>
        </div>
      )}
      {wrongNetwork && <p className="text-xs text-[#F59E0B]">{VOUCH_WRONG_NETWORK}</p>}
      {pending && (
        <p className="text-xs flex items-center gap-1.5 text-[#B5BDC6]"><Loader2 className="w-3 h-3 animate-spin" /> {REDEEM_PENDING}</p>
      )}
      {error && !pending && <p className="text-xs text-[#EF4444]" data-testid="withdraw-error">{error}</p>}
      <div className="flex flex-col sm:flex-row gap-2">
        <button type="button" className="btn-primary flex-1 !px-4" disabled={!enabled} onClick={onConfirm} data-testid="withdraw-sign">
          {(row.side === 'against' ? redeemAgainstSign : redeemSign)(row.context.label)}
        </button>
        <button type="button" className="btn-secondary !px-4" disabled={pending} onClick={onCancel} data-testid="withdraw-keep">
          {REDEEM_KEEP}
        </button>
      </div>
    </div>
  )
}

function ResultLine({ result, now }: { result: WithdrawResult; now: number }) {
  return (
    <div className="mt-3 rounded-xl px-3 py-2.5 text-sm" style={{ background: 'rgba(46,204,113,0.08)', border: '1px solid rgba(46,204,113,0.25)' }} data-testid="withdraw-result" data-state={result.status}>
      <p className="flex items-start gap-2 text-[#2ECC71]"><Check className="w-4 h-4 mt-0.5 shrink-0" /> {(result.side === 'against' ? redeemAgainstDone : redeemDone)(result.contextLabel)}</p>
      {result.status === 'counting' && (
        <p className="mt-1 text-xs text-[#B5BDC6] flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" /> {REDEEM_COUNTING}</p>
      )}
      {result.status === 'count-unread' && <p className="mt-1 text-xs text-[#B5BDC6]">{REDEEM_COUNT_UNREAD}</p>}
      {result.status === 'counted' && (
        <>
          <p className="mt-1 text-xs text-white" data-testid="withdraw-now" title={new Date(result.now.readAt).toISOString()}>
            {trustNowLine(result.now.people, result.now.tier.display.label, readAgo(Math.max(0, (now - result.now.readAt) / 1000)), result.now.against)}
          </p>
          {!result.now.caughtUp && <p className="mt-1 text-xs text-[#7A838D]">{REDEEM_INDEXING}</p>}
        </>
      )}
    </div>
  )
}

function isUserRejection(err: unknown): boolean {
  const e = err as { code?: number; name?: string; cause?: { code?: number; name?: string }; shortMessage?: string } | null
  return e?.code === 4001 || e?.cause?.code === 4001 || e?.name === 'UserRejectedRequestError' || e?.cause?.name === 'UserRejectedRequestError' || /reject|denied/i.test(e?.shortMessage ?? '')
}

const PREVIEW_REFRESH_MS = 15_000

/** The block with the wallet: reads, previews, signs. `onChanged` lets the page re-read itself after a withdrawal. */
export function YourTrust(props: { agentId: string; onChanged?: () => void; className?: string }) {
  // Etap 12e: an error while this block draws stays in this block (the page around it renders).
  return (
    <BlockBoundary name="your-trust" line={YOUR_TRUST_BLOCK_UNREAD} resetKey={props.agentId} className={props.className}>
      <YourTrustBlock {...props} />
    </BlockBoundary>
  )
}

function YourTrustBlock({ agentId, onChanged, className }: { agentId: string; onChanged?: () => void; className?: string }) {
  const { address, isConnected, chainId } = useAccount()
  const publicClient = usePublicClient()
  const { data: walletClient } = useWalletClient()
  const [mounted, setMounted] = useState(false)
  const [rows, setRows] = useState<YourTrustRow[] | 'unread' | null>(null)
  const [reload, setReload] = useState(0)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [preview, setPreview] = useState<PreviewState | null>(null)
  const [previewNonce, setPreviewNonce] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<WithdrawResult | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => { setMounted(true) }, [])

  // A new agent or wallet: start over.
  useEffect(() => {
    setRows(null); setOpenKey(null); setPreview(null); setError(null); setResult(null)
  }, [agentId, address])

  // This wallet's trust in this agent.
  useEffect(() => {
    let cancelled = false
    if (!isConnected || !address || !publicClient) return
    readYourTrust(publicClient, agentId, address)
      .then((r) => { if (!cancelled) setRows(r) })
      .catch(() => { if (!cancelled) setRows('unread') })
    return () => { cancelled = true }
  }, [isConnected, address, publicClient, agentId, reload])

  const openRow = Array.isArray(rows) ? rows.find((r) => rowKey(r) === openKey) ?? null : null

  // The live preview of what comes back, while the confirm step is open.
  useEffect(() => {
    let cancelled = false
    if (!openRow || !publicClient) return
    const read = () => previewWithdraw(publicClient, openRow)
      .then((wei) => { if (!cancelled) setPreview({ status: 'ok', wei }) })
      .catch(() => { if (!cancelled) setPreview({ status: 'failed' }) })
    setPreview({ status: 'reading' })
    read()
    const timer = setInterval(read, PREVIEW_REFRESH_MS)
    return () => { cancelled = true; clearInterval(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRow?.vaultId, openRow?.curveId, openRow?.shares, publicClient, previewNonce])

  // The after-withdraw read's age, ticking.
  useEffect(() => {
    if (result?.status !== 'counted') return
    const t = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(t)
  }, [result?.status])

  async function signWithdrawal() {
    if (!openRow || !walletClient || !publicClient || !address) return
    if (!canSignWithdraw(preview, pending, chainId !== ATTEST_CHAIN_ID)) return
    const row = openRow
    setPending(true)
    setError(null)
    try {
      const { receipt } = await withdrawTrust(createWriteConfig(walletClient, publicClient), row)
      if (receipt.status !== 'success') throw new Error('reverted')
    } catch (err) {
      setPending(false)
      setError(isUserRejection(err) ? REDEEM_CANCELLED : REDEEM_FAILED)
      return
    }
    setPending(false)
    requestRefresh(agentId) // the receipt is confirmed: refill what this withdrawal changed (Etap 9d)
    setOpenKey(null)
    setPreview(null)
    setResult({ status: 'counting', contextLabel: row.context.label, side: row.side })
    setReload((n) => n + 1)
    onChanged?.()
    try {
      const fresh = await waitForTrustNow(agentId, address, row.context.termId, { side: row.side })
      setNow(Date.now())
      setResult({ status: 'counted', contextLabel: row.context.label, now: fresh, side: row.side })
      if (fresh.caughtUp) onChanged?.()
    } catch {
      setResult({ status: 'count-unread', contextLabel: row.context.label, side: row.side })
    }
  }

  if (!mounted || !isConnected || !address) return null
  // Nothing to show is no row at all: the card's hairlines count what is there.
  if (rows === null || (rows.length === 0 && !result)) return null
  return (
    <div className={className}>
      <YourTrustView
        rows={rows}
        openKey={openKey}
        preview={preview}
        pending={pending}
        wrongNetwork={chainId !== ATTEST_CHAIN_ID}
        error={error}
        result={result}
        now={now}
        onOpen={(k) => { setError(null); setOpenKey(k) }}
        onCancel={() => { setOpenKey(null); setPreview(null); setError(null) }}
        onConfirm={signWithdrawal}
        onRetryPreview={() => setPreviewNonce((n) => n + 1)}
      />
    </div>
  )
}
