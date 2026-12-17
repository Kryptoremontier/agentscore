'use client'

/**
 * /profile — You (Etap 14): the connected wallet's page. Everything you said and everything you
 * hold, in one place, each with a way to redeem it (lib/your-holdings.ts). Three blocks:
 *
 *   What you said      Trust or Against, the trust context, since when ("counts from" while
 *                      pending), "You put in X" and "If you redeem now: Y" ("Your early Trust").
 *   Backing you hold   "Backing: X tTRUST" on an agent's or a tool's own vault, Redeem backing.
 *   From the archive   older skill, claim and IntuForge vaults, and positions elsewhere on Intuition.
 *
 * Every amount is the contract's `previewRedeem`; a row whose read failed shows no number and its
 * Redeem is off. Redeem opens a confirm step with the preview read live (again every 15 s while
 * open). The redemption goes straight to MultiVault: no FeeProxy, no fee. No market words, no
 * gain summed into one number, nobody ranked (thesis P6, P7).
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useAccount, usePublicClient, useWalletClient } from 'wagmi'
import { AlertTriangle, Check, Loader2 } from 'lucide-react'
import { createWriteConfig } from '@/lib/intuition'
import { ATTEST_CHAIN_ID } from '@/lib/attest-gate'
import { previewWithdraw } from '@/lib/your-trust'
import {
  readHoldingsIndex, readHoldingAmounts, readStatementStarts, contractAmountDeps, stillHeld, canRedeemHolding, redeemHolding,
  type ClassifiedHoldings, type Holding, type HoldingAmounts, type ArchiveKind,
} from '@/lib/your-holdings'
import { isPastDustFloor } from '@/lib/agent-tier'
import { countsAt, countsFromOf } from '@/lib/trust-age'
import { requestRefresh } from '@/lib/refresh-client'
import { SIDE_COLOR } from '@/lib/people-block'
import {
  YOU_TITLE, YOU_PURPOSE, YOU_CONNECT, YOU_CONNECT_BUTTON, YOU_EMPTY, YOU_EMPTY_LINK, YOU_UNREAD, YOU_AMOUNTS_UNREAD,
  YOU_ROW_UNREAD, YOU_SAID_HEADING, YOU_BACKING_HEADING, YOU_BACKING_NOTE, YOU_ARCHIVE_HEADING, YOU_ARCHIVE_NOTE,
  YOU_ARCHIVE_KIND, YOU_PUBLIC_RECORD, YOU_REDEEM, YOU_BACKING_VIA_TRUSTWORTHY, backingHeldLine, archiveHeldLine,
  youRedeemSign, youRedeemDone, YOU_REDEEM_COUNTING, youTruncated, youAgainstWord,
  YOUR_TRUST_NOTE, REDEEM_HELPER, REDEEM_BACKING, REDEEM_KEEP, REDEEM_PREVIEW_READING, REDEEM_PREVIEW_FAILED, REDEEM_RETRY,
  REDEEM_PENDING, REDEEM_CANCELLED, REDEEM_FAILED, redeemPreview, redeemSign, youPutIn, ifYouRedeemNow, EARLY_UNREAD,
  trustingSince, countsFromLine, SIDE_LABEL, VOUCH_WRONG_NETWORK, showAllPeople, BLOCK_UNREAD_RETRY, SHOWN_KIND_LABEL,
} from '@/lib/people-copy'
import { trustAmount, canSignWithdraw, type PreviewState } from '@/components/trust/YourTrust'
import { ContextIcon } from '@/components/trust/ContextIcon'
import { PagePurpose } from '@/components/shared/PagePurpose'
import { FirstMark } from '@/components/people/FirstMark'
import { LowOnTrust } from '@/components/wallet/FaucetButton'
import { useFirstHundred } from '@/lib/use-first-100'
import { useConnectModal } from '@/components/wallet/ConnectModal'

/** Archive rows shown per kind before "Show all N". */
export const ARCHIVE_SHOWN = 10
const PREVIEW_REFRESH_MS = 15_000

export type YouRead =
  | { status: 'reading' }
  | { status: 'failed' }
  | {
      status: 'ok'
      holdings: ClassifiedHoldings
      truncated: boolean
      /** null = still reading; 'failed' = the contract read failed: no number anywhere, Redeem off. */
      amounts: Map<string, HoldingAmounts> | 'failed' | null
      /** Since when, per statement vault. null = still reading; 'failed' = not read (no date shown). */
      starts: Map<string, number | null> | 'failed' | null
    }

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The rows still held: once the contract has answered, a row it says is empty is gone. */
function held(list: Holding[], amounts: Map<string, HoldingAmounts> | 'failed' | null): Holding[] {
  return amounts instanceof Map ? stillHeld(list, amounts) : list
}

export interface YouViewProps {
  read: YouRead
  /** The connected wallet, for the link to the public record. */
  address: string
  now: number
  openKey: string | null
  preview: PreviewState | null
  pending: boolean
  wrongNetwork: boolean
  error: string | null
  done: string | null
  onOpen?: (key: string) => void
  onCancel?: () => void
  onConfirm?: () => void
  onRetryPreview?: () => void
  onRetry?: () => void
}

/** The page's blocks — pure (props in, markup out). */
export function YouView(p: YouViewProps) {
  const [allShown, setAllShown] = useState<Partial<Record<ArchiveKind, boolean>>>({})
  if (p.read.status === 'reading') {
    return <div className="mt-8 space-y-3 animate-pulse" data-testid="you-reading">{[1, 2, 3].map((i) => <div key={i} className="h-24 rounded-2xl border border-white/[0.08] bg-white/[0.04]" />)}</div>
  }
  if (p.read.status === 'failed') {
    return (
      <div className="mt-8 rounded-2xl border border-white/10 bg-[#111318]/85 p-5" data-testid="you-unread">
        <p className="text-[#B5BDC6]">{YOU_UNREAD}</p>
        <button type="button" className="mt-3 text-sm text-[#C8963C] hover:underline" onClick={p.onRetry}>{BLOCK_UNREAD_RETRY}</button>
      </div>
    )
  }
  const { holdings, amounts, starts, truncated } = p.read
  const said = held(holdings.said, amounts)
  const backing = held(holdings.backing, amounts)
  const archive = held(holdings.archive, amounts)
  const nothing = said.length + backing.length + archive.length === 0

  const row = (h: Holding) => (
    <HoldingRow key={h.key} h={h} amounts={amounts instanceof Map ? amounts.get(h.key) : amounts === 'failed' ? 'failed' : null}
      since={starts instanceof Map ? starts.get(h.vaultId.toLowerCase()) ?? null : null} {...p} />
  )

  return (
    <div className="mt-8 space-y-6" data-testid="you-blocks">
      {amounts === 'failed' && <p className="text-sm text-[#F59E0B]" data-testid="you-amounts-unread">{YOU_AMOUNTS_UNREAD}</p>}
      {truncated && <p className="text-sm text-[#B5BDC6]" data-testid="you-truncated">{youTruncated(said.length + backing.length + archive.length)}</p>}
      {p.done && (
        <p className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm text-white border border-white/10 bg-white/[0.04]" data-testid="you-redeemed">
          <Check className="w-4 h-4 mt-0.5 shrink-0 text-[#C8963C]" /> {p.done}
        </p>
      )}

      {nothing ? (
        <section className="rounded-2xl border border-white/10 bg-[#111318]/85 p-5" data-testid="you-empty">
          <p className="text-white">{YOU_EMPTY}</p>
          <Link href="/check" className="mt-3 inline-block text-sm font-medium text-[#C8963C] hover:underline" data-testid="you-empty-check">{YOU_EMPTY_LINK} →</Link>
        </section>
      ) : (
        <>
          <section className="rounded-2xl border border-[#C8963C]/15 bg-[#111318]/85 p-4 sm:p-5" data-testid="you-said" data-count={said.length} aria-labelledby="you-said-heading">
            <h2 id="you-said-heading" className="text-lg font-semibold text-white">{YOU_SAID_HEADING}</h2>
            {said.length === 0 ? (
              <p className="mt-2 text-sm text-[#B5BDC6]" data-testid="you-said-none">
                {YOU_EMPTY}{' '}<Link href="/check" className="text-[#C8963C] hover:underline">{YOU_EMPTY_LINK} →</Link>
              </p>
            ) : (
              <>
                <p className="mt-1 text-sm text-[#B5BDC6]">{YOUR_TRUST_NOTE}</p>
                <p className="mt-1 text-xs text-[#7A838D]">{REDEEM_HELPER}</p>
                <ul className="mt-3 divide-y divide-white/[0.06]">{said.map(row)}</ul>
              </>
            )}
          </section>

          {backing.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-[#0F1113]/85 p-4 sm:p-5" data-testid="you-backing" data-count={backing.length} aria-labelledby="you-backing-heading">
              <h2 id="you-backing-heading" className="text-lg font-semibold text-white">{YOU_BACKING_HEADING}</h2>
              <p className="mt-1 text-sm text-[#7A838D]">{YOU_BACKING_NOTE}</p>
              <ul className="mt-3 divide-y divide-white/[0.06]">{backing.map(row)}</ul>
            </section>
          )}

          {archive.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-[#0F1113]/85 p-4 sm:p-5" data-testid="you-archive" data-count={archive.length} aria-labelledby="you-archive-heading">
              <h2 id="you-archive-heading" className="text-lg font-semibold text-white">{YOU_ARCHIVE_HEADING}</h2>
              <p className="mt-1 text-sm text-[#7A838D]">{YOU_ARCHIVE_NOTE}</p>
              {(['skill', 'claim', 'forge', 'other'] as const).map((kind) => {
                const rows = archive.filter((h) => h.archiveKind === kind)
                if (rows.length === 0) return null
                const shown = allShown[kind] ? rows : rows.slice(0, ARCHIVE_SHOWN)
                return (
                  <div key={kind} className="mt-4" data-testid="you-archive-group" data-kind={kind} data-count={rows.length}>
                    <h3 className="text-sm font-semibold text-[#B5BDC6]">{YOU_ARCHIVE_KIND[kind]} · {rows.length}</h3>
                    <ul className="mt-1 divide-y divide-white/[0.06]">{shown.map(row)}</ul>
                    {rows.length > shown.length && (
                      <button type="button" className="mt-2 text-sm text-[#C8963C] hover:underline" onClick={() => setAllShown((s) => ({ ...s, [kind]: true }))} data-testid="you-archive-all">
                        {showAllPeople(rows.length)}
                      </button>
                    )}
                  </div>
                )
              })}
            </section>
          )}
        </>
      )}

      <p className="text-sm">
        <Link href={`/profile/${p.address}`} className="text-[#C8963C] hover:underline" data-testid="you-public-record">{YOU_PUBLIC_RECORD} →</Link>
      </p>
    </div>
  )
}

function HoldingRow({ h, amounts, since, now, openKey, preview, pending, wrongNetwork, error, onOpen, onCancel, onConfirm, onRetryPreview }: YouViewProps & {
  h: Holding
  /** undefined = this row's read failed; null = still reading; 'failed' = the whole read failed. */
  amounts: HoldingAmounts | 'failed' | null | undefined
  since: number | null
}) {
  const open = openKey === h.key
  const a = amounts && amounts !== 'failed' ? amounts : undefined
  const ok = canRedeemHolding(a)
  const reading = amounts === null
  const value = a?.valueWei ?? null
  const name = h.subject?.name ?? h.label
  return (
    <li className="py-3" data-testid="you-row" data-block={h.block} data-side={h.side} data-curveid={String(h.curveId)} data-vault={h.vaultId} data-state={reading ? 'reading' : ok ? 'ok' : 'unread'}>
      <div className="flex items-start gap-3">
        {h.context && <ContextIcon label={h.context.label} className="w-4 h-4 mt-1 shrink-0 text-[#C8963C]" />}
        <div className="min-w-0 flex-1">
          <p className="text-sm text-white break-words">
            {h.subject ? <Link href={h.subject.href} className="font-medium hover:text-[#C8963C]">{name}</Link>
              : h.href ? <Link href={h.href} className="font-medium hover:text-[#C8963C]">{name}</Link>
              : <span className="font-medium">{name}</span>}
            {h.subject && <span className="ml-2 text-[11px] text-[#7A838D]" data-testid="you-kind">{SHOWN_KIND_LABEL[h.subject.kind]}</span>}
          </p>
          {h.block === 'said' && h.context && (
            <p className="text-xs text-[#B5BDC6]">
              <span className="font-medium" style={{ color: SIDE_COLOR[h.side === 'against' ? 'against' : 'trust'] }} data-side-word>{SIDE_LABEL[h.side === 'against' ? 'against' : 'trust']}</span>
              {' · '}{h.context.label}
              {since !== null && <>{' · '}{trustingSince(since).replace(/\.$/, '')}</>}
              {since !== null && h.putInWei !== null && isPastDustFloor(h.putInWei) && !countsAt(since, now) && <>{' · '}{countsFromLine(countsFromOf(since))}</>}
            </p>
          )}
          {h.block === 'backing' && h.tripleId && <p className="text-xs text-[#7A838D]">{capital(YOU_BACKING_VIA_TRUSTWORTHY)}{h.side === 'against' ? ` · ${youAgainstWord}` : ''}</p>}
          {h.block === 'archive' && h.side === 'against' && <p className="text-xs text-[#7A838D]">{capital(youAgainstWord)}</p>}
          <p className="text-xs text-[#B5BDC6]" data-testid="you-amount">
            {h.block === 'said' && <>{h.putInWei !== null ? youPutIn(trustAmount(h.putInWei)) : EARLY_UNREAD}{' '}</>}
            {reading ? <span className="text-[#7A838D]">{REDEEM_PREVIEW_READING}</span>
              : value !== null ? (
                <span data-testid="you-redeem-now" data-state="ok">
                  {h.block === 'said' ? ifYouRedeemNow(trustAmount(value)) : h.block === 'backing' ? backingHeldLine(trustAmount(value), h.side) : archiveHeldLine(trustAmount(value))}
                </span>
              ) : <span className="text-[#F59E0B]" data-testid="you-redeem-now" data-state="failed">{YOU_ROW_UNREAD}</span>}
          </p>
        </div>
        {!open && (
          <button
            type="button"
            className="btn-secondary shrink-0 !min-h-[40px] !px-4 !py-2 text-sm"
            onClick={() => onOpen?.(h.key)}
            disabled={!ok || pending}
            data-testid="you-redeem-open"
          >
            {h.block === 'backing' ? REDEEM_BACKING : YOU_REDEEM}
          </button>
        )}
      </div>
      {open && (
        <div className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 space-y-3" data-testid="you-confirm">
          {(!preview || preview.status === 'reading') && (
            <p className="text-xs flex items-center gap-1.5 text-[#7A838D]" data-testid="you-preview" data-state="reading"><Loader2 className="w-3 h-3 animate-spin" /> {REDEEM_PREVIEW_READING}</p>
          )}
          {preview?.status === 'ok' && <p className="text-sm text-white" data-testid="you-preview" data-state="ok">{redeemPreview(trustAmount(preview.wei))}</p>}
          {preview?.status === 'failed' && (
            <div className="text-xs text-[#F59E0B] flex items-start gap-1.5" data-testid="you-preview" data-state="failed">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{REDEEM_PREVIEW_FAILED}{' '}<button type="button" className="underline hover:text-white" onClick={onRetryPreview}>{REDEEM_RETRY}</button></span>
            </div>
          )}
          {wrongNetwork && <p className="text-xs text-[#F59E0B]">{VOUCH_WRONG_NETWORK}</p>}
          {pending && <p className="text-xs flex items-center gap-1.5 text-[#B5BDC6]"><Loader2 className="w-3 h-3 animate-spin" /> {REDEEM_PENDING}</p>}
          {error && !pending && <p className="text-xs text-[#EF4444]" data-testid="you-redeem-error">{error}</p>}
          <div className="flex flex-col sm:flex-row gap-2">
            <button type="button" className="btn-primary flex-1 !px-4" disabled={!canSignWithdraw(preview, pending, wrongNetwork)} onClick={onConfirm} data-testid="you-redeem-sign">
              {h.block === 'said' && h.context ? redeemSign(h.context.label) : youRedeemSign(name)}
            </button>
            <button type="button" className="btn-secondary !px-4" disabled={pending} onClick={onCancel} data-testid="you-redeem-keep">{REDEEM_KEEP}</button>
          </div>
        </div>
      )}
    </li>
  )
}

function isUserRejection(err: unknown): boolean {
  const e = err as { code?: number; name?: string; cause?: { code?: number; name?: string }; shortMessage?: string } | null
  return e?.code === 4001 || e?.cause?.code === 4001 || e?.name === 'UserRejectedRequestError' || e?.cause?.name === 'UserRejectedRequestError' || /reject|denied/i.test(e?.shortMessage ?? '')
}

/** The page with the wallet: reads, previews, signs. */
export function YouPage() {
  const first = useFirstHundred()
  const { address, isConnected, chainId } = useAccount()
  const publicClient = usePublicClient()
  const { data: walletClient } = useWalletClient()
  const { openConnectModal } = useConnectModal()
  const [mounted, setMounted] = useState(false)
  const [read, setRead] = useState<YouRead>({ status: 'reading' })
  const [reload, setReload] = useState(0)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [preview, setPreview] = useState<PreviewState | null>(null)
  const [previewNonce, setPreviewNonce] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [now] = useState(() => Date.now())

  useEffect(() => { setMounted(true) }, [])

  // Everything this wallet holds: the indexer's rows, then the chain's amounts, then since when.
  useEffect(() => {
    let cancelled = false
    if (!isConnected || !address || !publicClient) return
    setRead({ status: 'reading' })
    ;(async () => {
      let index
      try { index = await readHoldingsIndex(address) } catch { if (!cancelled) setRead({ status: 'failed' }); return }
      if (cancelled) return
      const all = [...index.holdings.said, ...index.holdings.backing, ...index.holdings.archive]
      setRead({ status: 'ok', holdings: index.holdings, truncated: index.truncated, amounts: null, starts: null })
      const [amounts, starts] = await Promise.all([
        readHoldingAmounts(contractAmountDeps(publicClient), address, all).catch(() => 'failed' as const),
        readStatementStarts(address, index.holdings.said).catch(() => 'failed' as const),
      ])
      if (!cancelled) setRead({ status: 'ok', holdings: index.holdings, truncated: index.truncated, amounts, starts })
    })()
    return () => { cancelled = true }
  }, [isConnected, address, publicClient, reload])

  const all = useMemo(() => (read.status === 'ok' ? [...read.holdings.said, ...read.holdings.backing, ...read.holdings.archive] : []), [read])
  const openRow = all.find((h) => h.key === openKey) ?? null
  const openShares = read.status === 'ok' && read.amounts instanceof Map && openRow ? read.amounts.get(openRow.key)?.shares ?? null : null

  // The live preview of what comes back, while the confirm step is open.
  useEffect(() => {
    let cancelled = false
    if (!openRow || !publicClient || openShares === null) return
    const r = () => previewWithdraw(publicClient, { vaultId: openRow.vaultId, curveId: openRow.curveId, shares: openShares })
      .then((wei) => { if (!cancelled) setPreview({ status: 'ok', wei }) })
      .catch(() => { if (!cancelled) setPreview({ status: 'failed' }) })
    setPreview({ status: 'reading' })
    r()
    const timer = setInterval(r, PREVIEW_REFRESH_MS)
    return () => { cancelled = true; clearInterval(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRow?.key, openShares, publicClient, previewNonce])

  const sign = useCallback(async () => {
    if (!openRow || !walletClient || !publicClient || !address || openShares === null) return
    if (!canSignWithdraw(preview, pending, chainId !== ATTEST_CHAIN_ID)) return
    const row = openRow
    setPending(true)
    setError(null)
    try {
      const { receipt } = await redeemHolding(createWriteConfig(walletClient, publicClient), row.vaultId, row.curveId, openShares)
      if (receipt.status !== 'success') throw new Error('reverted')
    } catch (err) {
      setPending(false)
      setError(isUserRejection(err) ? REDEEM_CANCELLED : REDEEM_FAILED)
      return
    }
    setPending(false)
    if (row.subject) requestRefresh(row.subject.id) // the receipt is confirmed: refill what this changed
    setOpenKey(null)
    setPreview(null)
    setDone(youRedeemDone(row.context ? `${row.subject?.name ?? row.label} · ${row.context.label}` : row.subject?.name ?? row.label))
    setReload((n) => n + 1)
  }, [openRow, walletClient, publicClient, address, openShares, preview, pending, chainId])

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-24 pb-28 lg:pb-16" data-testid="you-page">
      <h1 className="text-4xl sm:text-5xl font-extrabold tracking-display leading-display text-white">{YOU_TITLE}</h1>
      <PagePurpose className="mt-3 text-[#B5BDC6]">{YOU_PURPOSE}</PagePurpose>
      {mounted && isConnected && address && <p className="mt-2 font-mono text-xs text-[#7A838D]" data-testid="you-wallet">{address}</p>}
      {/* Etap 14h: your "First 100" mark, or the day your first statement would count. */}
      {mounted && isConnected && address && <FirstMark wallet={address} first={first} showPending className="mt-3" />}
      {/* Etap 14j: a wallet holding less than the cheapest Trust costs is shown the way to the faucet. */}
      {mounted && isConnected && address && <LowOnTrust className="mt-3" />}

      {!mounted ? null : !isConnected || !address ? (
        <section className="mt-8 rounded-2xl border border-white/10 bg-[#111318]/85 p-5" data-testid="you-connect">
          <p className="text-[#B5BDC6]">{YOU_CONNECT}</p>
          <button type="button" className="btn-primary mt-4" onClick={() => openConnectModal?.()}>{YOU_CONNECT_BUTTON}</button>
        </section>
      ) : (
        <YouView
          read={read}
          address={address}
          now={now}
          openKey={openKey}
          preview={preview}
          pending={pending}
          wrongNetwork={chainId !== ATTEST_CHAIN_ID}
          error={error}
          done={done && read.status === 'ok' && read.amounts === null ? `${done} ${YOU_REDEEM_COUNTING}` : done}
          onOpen={(k) => { setError(null); setDone(null); setOpenKey(k) }}
          onCancel={() => { setOpenKey(null); setPreview(null); setError(null) }}
          onConfirm={sign}
          onRetryPreview={() => setPreviewNonce((n) => n + 1)}
          onRetry={() => setReload((n) => n + 1)}
        />
      )}
    </main>
  )
}
