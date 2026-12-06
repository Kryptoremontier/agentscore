'use client'

/**
 * AttestButton — "Vouch for this agent" (Etap 5b: vouch in the UI = attestation in the protocol).
 *
 * Opens a modal implementing the Etap 1 write path (attest-service.ts):
 *   pick canonical domain → honest cost preview → wallet signature →
 *   pending → success (explorer link) / clean error states.
 *
 * Domain picker is CONSTRAINED to the 8 canonical buckets from
 * canonical-domains.ts — no free text; constrained objects are the
 * data-cleanliness mechanism at the source.
 *
 * TESTNET ONLY — attest-service hard-guards chainId 13579; this component
 * additionally disables the confirm button on a wrong network.
 *
 * Etap 5a — the path before the picker never dead-ends (lib/attest-gate.ts): a disconnected
 * click opens the app's wallet-connect modal and, once connected, this agent's attest flow;
 * connected on another network → one button, "Switch to Intuition Testnet"; 0 tTRUST → where to
 * get it free (the Hub link the landing uses). It used to end in a native browser dialog.
 *
 * Etap 10a — being early (thesis P7): a new Trust sits on curve 2, so before the first wallet
 * window the dialog also shows what the contract pays back "If you redeem right away" and "If
 * everyone before you redeems first" (lib/early-trust.ts, a simulation: nothing is sent). Either
 * read failing leaves no number on screen and the button disabled.
 *
 * Etap 10b — "I've used this myself." is a required checkbox: a declaration, not a proof; without
 * it the button stays disabled. And the subject may be an item named by its address (`item`): when
 * nobody has said anything about it, its atom does not exist and this person's statement creates
 * it — the cost block says so (one extra signature, and its cost) before any wallet window.
 */

import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Award, Loader2, Check, AlertTriangle, ExternalLink, Wallet, Droplets } from 'lucide-react'
import { useAccount, useWalletClient, usePublicClient, useBalance, useSwitchChain } from 'wagmi'
import { parseEther, formatEther } from 'viem'
import { createWriteConfig, INTUITION_TESTNET } from '@/lib/intuition'
import { CANONICAL_DOMAINS_REGISTRY, type CanonicalDomainDef } from '@/lib/canonical-domains'
import { DEFAULT_TRUST_WEI, DEFAULT_TRUST_AMOUNT, DUST_FLOOR_DEPOSIT_WEI } from '@/lib/agent-tier'
import { COUNTS_AFTER_MS } from '@/lib/trust-age'
import { previewEarlyTrust } from '@/lib/early-trust'
import { fetchAgentAttestations } from '@/lib/agent-profile'
import type { AttestedEntry } from '@/lib/attestation-reader'
import {
  resolveAttestPlan,
  previewAttestCost,
  attestAgentSkill,
  AttestError,
  ATTEST_CHAIN_ID,
  type AttestPlan,
  type AttestCostPreview,
  type AttestResult,
  type ItemSubject,
} from '@/lib/attest-service'
import { attestStep, balanceReadOf, type AttestStep } from '@/lib/attest-gate'
import { AttestCostLine, FeeUnread } from './AttestCost'
import { EarlyTrustLines, canSignTrust, nthPerson, type EarlyState } from './EarlyTrust'
import { INTUITION_HUB_URL } from '@/lib/intuition-links'
import { requestRefresh } from '@/lib/refresh-client'
import { useConnectModal } from '@/components/wallet/ConnectModal'
import {
  VOUCH_CTA, vouchFor, connectToVouch, VOUCH_WRONG_NETWORK, VOUCH_AREA_LABEL, VOUCH_PICK_AREA, vouchIn,
  firstVouchNote, VOUCH_SUCCESS, VOUCH_INDEXING, VOUCHED_FOR, VOUCHED_FOR_CONTEXT, NEED_TTRUST, trustBelowDefault,
  youCountFrom, behindIt, TRUST_AMOUNT_LABEL, COST_ROW, USED_IT_MYSELF, newItemNote,
} from '@/lib/people-copy'

interface AttestButtonProps {
  /** Agent atom term_id (the /agents/[id] URL param IS the term_id). */
  agentId: string
  agentName: string
  className?: string
  /**
   * Trigger styling only — the modal flow is identical for every variant.
   * 'hero'   = filled primary action, full width (empty-state CTA),
   * 'inline' = filled primary action, compact (the Attested section's header on desktop),
   * 'bar'    = large trigger for the mobile sticky action bar,
   * 'card'   = original subtle outline (default, backwards compatible).
   */
  variant?: 'hero' | 'inline' | 'bar' | 'card'
  /**
   * Etap 9 — a trust link (`/check/<id>?for=<slug>`): the dialog opens with this trust context
   * already picked. Only a starting point: the picker stays, the person can choose another.
   */
  preselect?: CanonicalDomainDef | null
  /**
   * Etap 10b — the subject is an item named by its address (a tool, a repo, a package): `agentId`
   * is the atom id its address derives, and when that atom does not exist yet this person's
   * statement creates it first (lib/attest-service.ts). Absent = an agent, as before.
   */
  item?: ItemSubject | null
  /** The trigger's label; the default is "Trust this agent". */
  label?: string
  /** Called when the dialog is closed after a statement went through (the page reads the card again). */
  onDone?: () => void
}

// Etap 6b: the one primary style (globals.css .btn-primary — paper fill, ink text, 2px corners,
// ≥ 44px) for the vouch action wherever it appears; the card's subtle trigger is the secondary.
const TRIGGER_STYLES: Record<NonNullable<AttestButtonProps['variant']>, { className: string }> = {
  hero: { className: 'btn-primary w-full md:text-base' },
  inline: { className: 'btn-primary whitespace-nowrap' },
  bar: { className: 'btn-primary w-full' },
  card: { className: 'btn-secondary w-full' },
}

type Status = 'pick' | 'preview' | 'pending' | 'success' | 'error'

const fmt = (wei: bigint) => parseFloat(formatEther(wei)).toFixed(4)

export function AttestButton({ agentId, agentName, className, variant = 'card', preselect = null, item = null, label, onDone }: AttestButtonProps) {
  const { isConnected, address, chainId } = useAccount()
  const { data: walletClient } = useWalletClient()
  const publicClient = usePublicClient()
  const { openConnectModal } = useConnectModal()

  const [open, setOpen] = useState(false)
  // At 0 tTRUST the balance is re-read while this flow is open: coming back from the Hub, the
  // step moves on by itself. One retry: an RPC outage shouldn't hold "Checking…" through the
  // default three (the step then doesn't block — lib/attest-gate.ts).
  const balanceQuery = useBalance({
    address,
    query: { retry: 1, refetchInterval: (q) => (open && q.state.data?.value === 0n ? 8_000 : false) },
  })
  const balanceData = balanceQuery.data
  const [status, setStatus] = useState<Status>('pick')
  const [domain, setDomain] = useState<CanonicalDomainDef | null>(null)
  // The default is derived from the tier rule: 2 default trusts make an agent Established, 3 Verified.
  const [amount, setAmount] = useState(DEFAULT_TRUST_AMOUNT)
  const [plan, setPlan] = useState<AttestPlan | null>(null)
  const [preview, setPreview] = useState<AttestCostPreview | null>(null)
  const [progressStep, setProgressStep] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  // FEE_UNREAD: the FeeProxy fee couldn't be read — no preview, so nothing can be signed (Etap 9b).
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [feeRetry, setFeeRetry] = useState(0)
  // Being early: the two amounts the contract pays back, read before signing. null = nothing to read yet.
  const [early, setEarly] = useState<EarlyState | null>(null)
  const [earlyRetry, setEarlyRetry] = useState(0)
  // Who trusts it now, for "You’d be the 4th person". null = not read (the line is then left out).
  const [entries, setEntries] = useState<AttestedEntry[] | null>(null)
  const [result, setResult] = useState<(AttestResult & { domain: CanonicalDomainDef; amount: string; countsFrom: number | null }) | null>(null)
  // "I've used this myself." — required, and never ticked for the person.
  const [usedIt, setUsedIt] = useState(false)
  // The item's two strings, not the object: a parent that builds it inline must not restart the reads.
  const itemAddress = item?.address ?? null
  const itemAtomUri = item?.atomUri ?? null
  const subject = useMemo<ItemSubject | null>(
    () => (itemAddress && itemAtomUri ? { address: itemAddress, atomUri: itemAtomUri } : null),
    [itemAddress, itemAtomUri],
  )

  const step: AttestStep = attestStep({ connected: isConnected, chainId, balance: balanceReadOf(balanceQuery) })
  const wrongNetwork = step === 'wrong-network'

  const stakeWei = useMemo(() => {
    try {
      const f = parseFloat(amount)
      if (!f || f <= 0) return null
      return parseEther(amount)
    } catch {
      return null
    }
  }, [amount])

  // Resolve the plan when a domain is picked (read-only on-chain reads)
  useEffect(() => {
    let cancelled = false
    if (!open || !domain || !publicClient || wrongNetwork) return
    setPlan(null)
    setPreview(null)
    resolveAttestPlan(publicClient, agentId as `0x${string}`, domain, subject)
      .then(p => { if (!cancelled) { setPlan(p); setErrorMsg('') } })
      .catch(err => {
        if (cancelled) return
        setErrorMsg(err instanceof AttestError ? err.message : 'Failed to load on-chain state.')
      })
    return () => { cancelled = true }
  }, [open, domain, publicClient, wrongNetwork, agentId, subject])

  // Honest cost preview — recomputed when the plan or stake changes
  useEffect(() => {
    let cancelled = false
    if (!open || !plan || !publicClient || !stakeWei || wrongNetwork) {
      setPreview(null)
      return
    }
    setErrorCode(null)
    previewAttestCost(publicClient, plan, stakeWei, address)
      .then(c => { if (!cancelled) { setPreview(c); setErrorMsg('') } })
      .catch(err => {
        if (cancelled) return
        setPreview(null)
        setErrorCode(err instanceof AttestError ? err.code : null)
        setErrorMsg(err instanceof AttestError ? err.message : 'Failed to compute cost preview.')
      })
    return () => { cancelled = true }
  }, [open, plan, publicClient, stakeWei, wrongNetwork, address, feeRetry])

  // Being early — the same deposit, simulated on the latest block, and the contract's answers in
  // that state. A short wait first: typing an amount should not send a simulation per keystroke.
  useEffect(() => {
    let cancelled = false
    if (!open || !plan || !domain || !publicClient || !stakeWei || !address || wrongNetwork) {
      setEarly(null)
      return
    }
    setEarly({ status: 'reading' })
    const timer = setTimeout(() => {
      previewEarlyTrust(publicClient, address, agentId as `0x${string}`, domain, plan, stakeWei)
        .then(p => { if (!cancelled) setEarly({ status: 'ok', redeemRightAwayWei: p.redeemRightAwayWei, redeemAfterOthersWei: p.redeemAfterOthersWei }) })
        .catch(() => { if (!cancelled) setEarly({ status: 'failed' }) })
    }, 350)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [open, plan, domain, publicClient, stakeWei, address, wrongNetwork, agentId, earlyRetry])

  // Who trusts it now (the reader every agent surface uses). A failed read is no count: the line is left out.
  useEffect(() => {
    let cancelled = false
    if (!open) return
    setEntries(null)
    fetchAgentAttestations(agentId)
      .then(e => { if (!cancelled) setEntries(e) })
      .catch(() => { if (!cancelled) setEntries(null) })
    return () => { cancelled = true }
  }, [open, agentId])

  function reset() {
    setStatus('pick')
    setEarly(null)
    setDomain(null)
    setPlan(null)
    setPreview(null)
    setErrorMsg('')
    setErrorCode(null)
    setProgressStep('')
    setUsedIt(false)
  }

  /** Open the dialog; from a trust link, on the context the link names. */
  function start() {
    if (preselect) {
      setDomain(preselect)
      setStatus('preview')
    }
    setOpen(true)
  }

  function close() {
    if (status === 'pending') return
    const done = status === 'success'
    setOpen(false)
    reset()
    if (done) onDone?.()
  }

  async function execute() {
    if (!walletClient || !publicClient || !domain || !stakeWei || !usedIt) return
    setStatus('pending')
    setErrorMsg('')
    try {
      const cfg = createWriteConfig(walletClient, publicClient)
      const res = await attestAgentSkill(
        cfg,
        agentId as `0x${string}`,
        domain,
        stakeWei,
        step => setProgressStep(step),
        { item: subject },
      )
      // From when this person counts: only for a wallet that was not here before (read, not
      // assumed), with an amount past the dust floor, and with the block's own time.
      const me = address?.toLowerCase()
      const newHere = !!me && entries !== null && !entries.some(e => e.attesterStakes.some(a => a.wallet.toLowerCase() === me))
      let countsFrom: number | null = null
      if (newHere && stakeWei >= DUST_FLOOR_DEPOSIT_WEI) {
        countsFrom = await publicClient.getTransactionReceipt({ hash: res.transactionHash })
          .then(r => publicClient.getBlock({ blockNumber: r.blockNumber }))
          .then(b => Number(b.timestamp) * 1000 + COUNTS_AFTER_MS)
          .catch(() => null)
      }
      setResult({ ...res, domain, amount, countsFrom })
      setStatus('success')
      requestRefresh(agentId) // the receipt is confirmed: refill what this trust changed (Etap 9d)
    } catch (err) {
      setErrorCode(err instanceof AttestError ? err.code : null)
      setErrorMsg(err instanceof AttestError ? err.message : 'Transaction failed.')
      setStatus('error')
    }
  }

  const balanceStr = balanceData ? parseFloat(formatEther(balanceData.value)).toFixed(3) : '—'
  const isFirstInDomain = plan != null && plan.path !== 'deposit'
  const peopleHere = domain && entries ? (entries.find(e => e.domain.termId === domain.termId)?.attesterStakes.map(a => a.wallet) ?? []) : null
  const nth = nthPerson(peopleHere, address)

  return (
    <div className={className}>
      <button
        onClick={() => {
          if (!isConnected) {
            // Connect first, then straight into this agent's vouch flow.
            openConnectModal({ reason: connectToVouch(agentName), onConnected: start })
            return
          }
          start()
        }}
        data-testid="attest-cta"
        className={TRIGGER_STYLES[variant].className}
      >
        <Award className="w-4 h-4" />
        {label ?? VOUCH_CTA}
      </button>

      {/* Task 4 — minimal read-back: persistent confirmation after success */}
      {result && !open && (
        <div
          className="mt-3 rounded-xl px-4 py-3 text-sm flex items-start gap-2.5"
          style={{ background: 'rgba(46,204,113,0.08)', border: '1px solid rgba(46,204,113,0.25)' }}
        >
          <Check className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: '#2ECC71' }} />
          <div className="min-w-0">
            <p style={{ color: '#2ECC71' }}>
              {VOUCHED_FOR} <span className="font-semibold">{agentName}</span> {VOUCHED_FOR_CONTEXT}{' '}
              <span className="font-semibold">{result.domain.emoji} {result.domain.label}</span>
              {' '}· {behindIt(result.amount)}
            </p>
            <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.4)' }}>
              On-chain confirmed · may take a minute to appear in stats (indexing)
              {' · '}
              <a
                href={`${INTUITION_TESTNET.explorer}/tx/${result.transactionHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="underline inline-flex items-center gap-0.5"
                style={{ color: '#8B5CF6' }}
              >
                view tx <ExternalLink className="w-3 h-3" />
              </a>
            </p>
          </div>
        </div>
      )}

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={close}
              className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              // Centered by margins, not translate: framer-motion writes `transform` inline, which
              // overrode -translate-x-1/2 and left the dialog right of center on desktop.
              className="fixed inset-x-4 top-[8%] md:inset-x-0 md:mx-auto md:w-full md:max-w-md z-50"
            >
              {/* Never taller than the screen (Etap 10b): the first statement about an item adds lines, and on a
                  phone the checkbox and the button were below the fold with nothing to scroll. The dialog scrolls inside itself. */}
              <div className="glass-card overflow-x-hidden overflow-y-auto overscroll-contain max-h-[calc(92dvh-1rem)] rounded-2xl" data-testid="trust-dialog" style={{ background: 'rgba(15,17,19,0.95)', border: '1px solid rgba(139,92,246,0.2)' }}>
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b border-white/10" style={{ background: 'rgba(139,92,246,0.08)' }}>
                  <h2 className="text-base font-semibold text-white flex items-center gap-2">
                    <Award className="w-4 h-4" style={{ color: '#8B5CF6' }} />
                    {vouchFor(agentName)}
                  </h2>
                  <button onClick={close} disabled={status === 'pending'} className="p-1 hover:bg-white/10 rounded-lg transition-colors disabled:opacity-30">
                    <X className="w-5 h-5 text-white/60" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  {/* Before the picker: the one step between this person and signing (lib/attest-gate.ts) */}
                  {step !== 'ready' && (status === 'pick' || status === 'preview' || status === 'error') && (
                    <AttestStepPanel step={step} agentName={agentName} />
                  )}

                  {/* ── Success ── */}
                  {status === 'success' && result && (
                    <div className="space-y-3 text-center py-4">
                      <div className="w-12 h-12 mx-auto rounded-full flex items-center justify-center" style={{ background: 'rgba(46,204,113,0.15)' }}>
                        <Check className="w-6 h-6" style={{ color: '#2ECC71' }} />
                      </div>
                      <p className="text-sm text-white">
                        {VOUCH_SUCCESS} <span className="font-semibold">{result.domain.emoji} {result.domain.label}</span> · {behindIt(result.amount)}
                      </p>
                      {result.countsFrom !== null && (
                        <p className="text-xs text-white" data-testid="you-count-from">{youCountFrom(result.countsFrom)}</p>
                      )}
                      <p className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>{VOUCH_INDEXING}</p>
                      <a
                        href={`${INTUITION_TESTNET.explorer}/tx/${result.transactionHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs underline"
                        style={{ color: '#8B5CF6' }}
                      >
                        View transaction on explorer <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        onClick={close}
                        className="block w-full py-2 rounded-xl text-sm font-medium mt-2"
                        style={{ background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.7)' }}
                      >
                        Done
                      </button>
                    </div>
                  )}

                  {/* ── Pending ── */}
                  {status === 'pending' && (
                    <div className="space-y-3 text-center py-6">
                      <Loader2 className="w-8 h-8 mx-auto animate-spin" style={{ color: '#8B5CF6' }} />
                      <p className="text-sm text-white">{progressStep || 'Waiting for wallet…'}</p>
                      <p className="text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>
                        Confirm in your wallet. Do not close this window.
                      </p>
                    </div>
                  )}

                  {/* ── Pick + preview ── */}
                  {step === 'ready' && (status === 'pick' || status === 'preview' || status === 'error') && (
                    <>
                      {/* Domain picker — constrained to the 8 canonical buckets */}
                      <div>
                        <p className="text-xs mb-2" style={{ color: 'rgba(255,255,255,0.4)' }}>{VOUCH_AREA_LABEL}</p>
                        <div className="grid grid-cols-2 gap-1.5">
                          {CANONICAL_DOMAINS_REGISTRY.map(d => (
                            <button
                              key={d.termId}
                              onClick={() => { setDomain(d); setStatus('preview'); setErrorMsg('') }}
                              className="px-2.5 py-2 rounded-lg text-xs font-medium text-left transition-all truncate"
                              style={domain?.termId === d.termId
                                ? { background: `${d.color}20`, border: `1px solid ${d.color}60`, color: d.color }
                                : { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.6)' }}
                            >
                              {d.emoji} {d.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Stake amount */}
                      {domain && (
                        <div>
                          <div className="flex justify-between items-center mb-1.5">
                            <label className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>
                              {TRUST_AMOUNT_LABEL}
                            </label>
                            <span className="text-[10px]" style={{ color: 'rgba(255,255,255,0.3)' }}>
                              Balance: {balanceStr} tTRUST
                            </span>
                          </div>
                          <input
                            type="number"
                            min="0.001"
                            step="0.001"
                            value={amount}
                            onChange={e => setAmount(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg text-sm outline-none"
                            style={{ background: '#12151A', border: '1px solid rgba(255,255,255,0.09)', color: 'rgba(255,255,255,0.85)' }}
                            data-testid="trust-amount"
                          />
                          {stakeWei !== null && stakeWei < DEFAULT_TRUST_WEI && (
                            <p className="text-[11px] mt-1.5" style={{ color: '#F59E0B' }} data-testid="trust-below-default">
                              {trustBelowDefault(DEFAULT_TRUST_AMOUNT)}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Honest cost preview — displayed BEFORE signing = charged */}
                      {domain && preview && (
                        <div className="rounded-lg px-3 py-2.5 space-y-1.5" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }} data-testid="trust-cost">
                          <AttestCostLine preview={preview} />
                          {/* A new item: the extra signature and what it costs, before any wallet window. */}
                          {preview.newItemWei > 0n ? (
                            <p className="text-[11px] pb-1 leading-snug" style={{ color: '#F59E0B' }} data-testid="new-item-note" data-signatures={preview.txCount}>
                              {newItemNote(fmt(preview.newItemWei))}
                            </p>
                          ) : isFirstInDomain && (
                            <p className="text-[10px] pb-1" style={{ color: '#F59E0B' }}>{firstVouchNote(domain.label, preview.txCount)}</p>
                          )}
                          <Row label={COST_ROW.amount} value={`${fmt(preview.stakeWei)} tTRUST`} />
                          {preview.creationCostWei > 0n && (
                            <Row label={COST_ROW.creation} value={`${fmt(preview.creationCostWei)} tTRUST`} />
                          )}
                          <Row label={COST_ROW.fixedFee} value={`${fmt(preview.fixedFeeWei)} tTRUST`} />
                          <Row label={COST_ROW.percentageFee} value={`${fmt(preview.percentageFeeWei)} tTRUST`} />
                          <div className="flex justify-between text-[11px] pt-1.5 border-t" style={{ borderColor: 'rgba(255,255,255,0.07)' }}>
                            <span style={{ color: 'rgba(255,255,255,0.55)' }}>{COST_ROW.total}</span>
                            <span className="font-mono font-semibold" style={{ color: '#8B5CF6' }}>
                              {fmt(preview.totalWei)} tTRUST
                            </span>
                          </div>
                          {preview.approvalPending && (
                            <p className="text-[10px] pt-1" style={{ color: 'rgba(255,255,255,0.35)' }}>
                              plus a one-time approval transaction (first use)
                            </p>
                          )}
                        </div>
                      )}
                      {/* Being early: two amounts from the contract, or no number at all. */}
                      {domain && preview && (
                        <EarlyTrustLines early={early} nth={nth} onRetry={() => setEarlyRetry(n => n + 1)} />
                      )}
                      {domain && !preview && !errorMsg && !errorCode && (
                        <p className="text-[10px] flex items-center gap-1.5" style={{ color: 'rgba(255,255,255,0.3)' }}>
                          <Loader2 className="w-3 h-3 animate-spin" /> Reading on-chain state…
                        </p>
                      )}

                      {/* The fee couldn't be read: say so, offer a retry — the sign button stays disabled (no preview). */}
                      {errorCode === 'FEE_UNREAD' && <FeeUnread onRetry={() => { setErrorMsg(''); setErrorCode(null); setFeeRetry(n => n + 1) }} />}

                      {/* Error */}
                      {errorMsg && errorCode !== 'FEE_UNREAD' && (
                        <p className="text-xs leading-snug flex items-start gap-1.5" style={{ color: '#EF4444' }}>
                          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                          {errorMsg}
                        </p>
                      )}

                      {/* Required: the person's own declaration. Without it the button stays disabled. */}
                      {domain && (
                        <label className="flex items-start gap-2.5 text-sm text-white cursor-pointer select-none" data-testid="used-it">
                          <input
                            type="checkbox"
                            checked={usedIt}
                            onChange={e => setUsedIt(e.target.checked)}
                            className="mt-0.5 h-4 w-4 flex-shrink-0 accent-[#C8963C]"
                            data-testid="used-it-box"
                          />
                          <span>{USED_IT_MYSELF}</span>
                        </label>
                      )}

                      {/* Confirm */}
                      <button
                        onClick={execute}
                        disabled={!domain || !stakeWei || !usedIt || !canSignTrust(!!preview, early, wrongNetwork)}
                        className="btn-primary w-full"
                        data-testid="trust-sign"
                      >
                        {domain ? vouchIn(domain.label) : VOUCH_PICK_AREA}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}

/** One step, one way forward. data-step is what the harness reads. */
function AttestStepPanel({ step, agentName }: { step: Exclude<AttestStep, 'ready'>; agentName: string }) {
  const { openConnectModal } = useConnectModal()
  const { switchChain, isPending: switching, isError: switchFailed } = useSwitchChain()
  const box = 'rounded-xl p-4 space-y-3 text-sm'
  const primary = 'btn-primary w-full'

  if (step === 'disconnected') {
    return (
      <div className={box} style={{ background: 'rgba(139,92,246,0.08)', border: '1px solid rgba(139,92,246,0.25)' }} data-testid="attest-step" data-step={step}>
        <p className="text-white">{connectToVouch(agentName)}</p>
        <button className={primary} onClick={() => openConnectModal({ reason: connectToVouch(agentName) })}>
          <Wallet className="w-4 h-4" /> Connect wallet
        </button>
      </div>
    )
  }
  if (step === 'wrong-network') {
    return (
      <div className={box} style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)' }} data-testid="attest-step" data-step={step}>
        <p className="text-white">{VOUCH_WRONG_NETWORK}</p>
        <button className={primary} disabled={switching} onClick={() => switchChain({ chainId: ATTEST_CHAIN_ID })}>
          {switching ? <><Loader2 className="w-4 h-4 animate-spin" /> Switching…</> : 'Switch to Intuition Testnet'}
        </button>
        {switchFailed && (
          <p className="text-xs" style={{ color: 'rgba(255,255,255,0.5)' }}>
            Your wallet didn&apos;t switch. Pick Intuition Testnet (chain {ATTEST_CHAIN_ID}) in the wallet itself.
          </p>
        )}
      </div>
    )
  }
  if (step === 'checking-balance') {
    return (
      <p className="text-xs flex items-center gap-1.5" style={{ color: 'rgba(255,255,255,0.4)' }} data-testid="attest-step" data-step={step}>
        <Loader2 className="w-3 h-3 animate-spin" /> Checking your tTRUST balance…
      </p>
    )
  }
  return (
    <div className={box} style={{ background: 'rgba(46,204,113,0.06)', border: '1px solid rgba(46,204,113,0.25)' }} data-testid="attest-step" data-step={step}>
      <p className="text-white">{NEED_TTRUST}</p>
      <a href={INTUITION_HUB_URL} target="_blank" rel="noopener noreferrer" className={primary}>
        <Droplets className="w-4 h-4" /> Get free tTRUST from Intuition Hub <ExternalLink className="w-3.5 h-3.5" />
      </a>
      <p className="text-xs" style={{ color: 'rgba(255,255,255,0.45)' }}>This moves on by itself once the tTRUST arrives.</p>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-[10px]">
      <span style={{ color: 'rgba(255,255,255,0.35)' }}>{label}</span>
      <span className="font-mono" style={{ color: 'rgba(255,255,255,0.5)' }}>{value}</span>
    </div>
  )
}
