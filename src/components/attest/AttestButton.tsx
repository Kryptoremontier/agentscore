'use client'

/**
 * AttestButton — "Vouch for this agent" (Etap 5b: vouch in the UI = attestation in the protocol).
 *
 * Opens a modal implementing the Etap 1 write path (attest-service.ts):
 *   pick canonical domain → honest cost preview → wallet signature →
 *   pending → success (explorer link) / clean error states.
 *
 * Domain picker is CONSTRAINED to the canonical buckets of the registry, from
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
 *
 * Etap 11 — a statement has two sides (thesis §4). The dialog asks "Did it work for you?" and takes
 * either answer: Trust ("it worked for me", a deposit on the statement) or Against ("it didn't work
 * for me", a deposit on its counter-triple; lib/against-service.ts). The same checkbox applies to
 * both. When the Against takes more than one signature (the first one on a statement does), every
 * signature and the whole cost are named before the first wallet window. One wallet, one side: a
 * wallet that holds the other side is told to redeem first, and nothing can be signed.
 */

import { useState, useEffect, useMemo, type ReactNode } from 'react'
import { noteSaidAfterCheck } from '@/lib/config-said'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Award, Loader2, Check, AlertTriangle, ExternalLink, Wallet, Droplets, ThumbsDown } from 'lucide-react'
import { useAccount, useWalletClient, usePublicClient, useBalance, useSwitchChain } from 'wagmi'
import { parseEther, formatEther } from 'viem'
import { createWriteConfig, INTUITION_TESTNET } from '@/lib/intuition'
import type { CanonicalDomainDef } from '@/lib/canonical-domains'
import { pickerOrder, spokenContexts } from '@/lib/trust-contexts'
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
import {
  resolveAgainstPlan, previewAgainstCost, previewEarlyAgainst, againstAgentSkill, trustsIt,
  type AgainstPlan, type AgainstCostPreview,
} from '@/lib/against-service'
import { readWalletSides } from '@/lib/statement-sides'
import { attestStep, balanceReadOf, type AttestStep } from '@/lib/attest-gate'
import { creationIsMost, AttestCostLine, FeeUnread, costAmount, backAmount } from './AttestCost'
import { EarlyTrustLines, canSignTrust, nthPerson, type EarlyState } from './EarlyTrust'
import { HonestWarningLines } from '@/components/items/HonestWarningLines'
import { warningsFor, type HonestWarning } from '@/lib/honest-warnings'
import { INTUITION_HUB_URL, faucetFor } from '@/lib/intuition-links'
import { enoughFor, readGasPrice, type GasPriceRead } from '@/lib/enough-balance'
import { FaucetButton } from '@/components/wallet/FaucetButton'
import { shownBalance } from '@/lib/shown-balance'
import { requestRefresh } from '@/lib/refresh-client'
import { useConnectModal } from '@/components/wallet/ConnectModal'
import { ContextIcon } from '@/components/trust/ContextIcon'
import { SIDE_COLOR } from '@/lib/people-block'
import { BlockBoundary } from '@/components/shared/BlockBoundary'
import { TRUST_BUTTONS_UNREAD, contextWhen } from '@/lib/people-copy'
import {
  VOUCH_CTA, vouchFor, connectToVouch, VOUCH_WRONG_NETWORK, VOUCH_AREA_LABEL, VOUCH_PICK_AREA, vouchIn,
  firstVouchNote, VOUCH_SUCCESS, VOUCH_INDEXING, VOUCHED_FOR, VOUCHED_FOR_CONTEXT, NEED_TTRUST, trustBelowDefault,
  youCountFrom, behindIt, TRUST_AMOUNT_LABEL, COST_ROW, COST_ROWS_TOGGLE, USED_IT_MYSELF, newItemNote,
  SIDE_QUESTION, TRUST_MEANS, AGAINST_CTA, AGAINST_MEANS, againstTitle, connectToAgainst, againstIn,
  AGAINST_SUCCESS, AGAINST_READBACK, youCountAgainstFrom, YOU_TRUST_REDEEM_FIRST, YOU_ARE_AGAINST_REDEEM_FIRST,
  ONE_SIDE_WHERE, ONE_SIDE_OPEN, SIDE_UNREAD, SIDE_RETRY, firstAgainstNote, signaturesHeading, AGAINST_SIGNATURE,
  againstNetLine, againstTotalLine, AGAINST_OPENING_ROW, trustBelowMinimum, creationPaidOnce,
  walletShort, BALANCE_UNREAD, BALANCE_RETRY,
} from '@/lib/people-copy'

/** The two sides of a statement (thesis §4): "it worked for me" / "it didn't work for me". */
export type Side = 'trust' | 'against'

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
  /** Etap 16 — the side the one trigger opens on, when the person has already chosen it (/map's panel). The dialog still offers both. */
  startSide?: Side
  /** The trigger's label; the default is "Trust this agent". */
  label?: string
  /**
   * Etap 11 — also draw the second button, "Against", next to the trigger, with what each of the
   * two means under them. The dialog itself always offers both sides, with or without this.
   */
  both?: boolean
  /**
   * Etap 12f — with `both`, in the phone's bar at the bottom: the two buttons only; what each means
   * stays for screen readers (it is on the page's People block and in the dialog).
   */
  compact?: boolean
  /** Called once, when a statement has gone through and the dialog still shows it. */
  onSaid?: () => void
  /** One line of the page's own in the last step, over "Done" (the map's "Share the map it lit up"). It opens nothing by itself. */
  after?: ReactNode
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

/** How long the picker waits for "who already said what" before it draws in the registry's order. */
const PICKER_ORDER_WAIT_MS = 1_200
/** How often a balance that is not enough is read again while the dialog is open. */
const BALANCE_RECHECK_MS = 8_000

const fmt = (wei: bigint) => parseFloat(formatEther(wei)).toFixed(4)

export function AttestButton(props: AttestButtonProps) {
  // Etap 12e: an error while the buttons or their dialog draw stays here (the card around them renders).
  return (
    <BlockBoundary name="trust-buttons" line={TRUST_BUTTONS_UNREAD} resetKey={props.agentId} className={props.className}>
      <AttestButtonBlock {...props} />
    </BlockBoundary>
  )
}

function AttestButtonBlock({ agentId, agentName, className, variant = 'card', preselect = null, item = null, label, both = false, compact = false, startSide = 'trust', onDone, onSaid, after = null }: AttestButtonProps) {
  const { isConnected, address, chainId } = useAccount()
  const { data: walletClient } = useWalletClient()
  const publicClient = usePublicClient()
  const { openConnectModal } = useConnectModal()

  const [open, setOpen] = useState(false)
  // The dialog's place on <body> exists from the first opening on (never while the server's HTML is being attached).
  const [everOpened, setEverOpened] = useState(false)
  // At 0 tTRUST the balance is re-read while this flow is open: coming back from the Hub, the
  // step moves on by itself. One retry: an RPC outage shouldn't hold "Checking…" through the
  // default three (the step then doesn't block — lib/attest-gate.ts).
  // Etap 14j: the same while the balance is short of what the dialog asks, and every time the person
  // comes back to this tab (from the faucet): the sign button returns by itself once it is enough.
  const [shortNow, setShortNow] = useState(false)
  const balanceQuery = useBalance({
    address,
    query: {
      retry: 1,
      refetchOnWindowFocus: 'always',
      refetchInterval: (q) => (open && (shortNow || q.state.data?.value === 0n) ? BALANCE_RECHECK_MS : false),
    },
  })
  const balanceData = balanceQuery.data
  const [status, setStatus] = useState<Status>('pick')
  const [domain, setDomain] = useState<CanonicalDomainDef | null>(null)
  // The default is derived from the tier rule: 2 default trusts make an agent Established, 3 Verified.
  const [amount, setAmount] = useState(DEFAULT_TRUST_AMOUNT)
  // Which side the person is on: "it worked for me" or "it didn't work for me".
  const [side, setSide] = useState<Side>('trust')
  const [plan, setPlan] = useState<AttestPlan | null>(null)
  // The Against side's plan: which signatures the contract asks for, and whether this wallet trusts it.
  const [againstPlan, setAgainstPlan] = useState<AgainstPlan | null>(null)
  // The Trust side: does this wallet hold the Against side of this statement? null = not read yet.
  const [heldAgainst, setHeldAgainst] = useState<boolean | 'unread' | null>(null)
  const [sideRetry, setSideRetry] = useState(0)
  const [preview, setPreview] = useState<AttestCostPreview | AgainstCostPreview | null>(null)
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
  // The picker's order (Etap 14e): the contexts people already chose for this agent or tool first, then the
  // registry's order. Decided once per opening, when the read above answers or PICKER_ORDER_WAIT_MS ran out
  // (then the registry's order): a name never moves under a finger. null = not decided yet (placeholders).
  const [picker, setPicker] = useState<readonly CanonicalDomainDef[] | null>(null)
  // The cost's rows are folded under its one line (the line holds the amount, the fee and the total) until asked for.
  const [costRows, setCostRows] = useState(false)
  // Etap 14j: the chain's gas price, read with the cost: the margin on top of the total. Not read = nothing to sign.
  const [gasPrice, setGasPrice] = useState<GasPriceRead>({ status: 'loading' })
  const [gasRetry, setGasRetry] = useState(0)
  // The two honest warnings (Etap 12): read when the dialog opens. null = not read or failed → no line.
  const [warnings, setWarnings] = useState<HonestWarning[] | null>(null)
  const [result, setResult] = useState<(Pick<AttestResult, 'transactionHash'> & { side: Side; domain: CanonicalDomainDef; amount: string; countsFrom: number | null }) | null>(null)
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
    setAgainstPlan(null)
    setHeldAgainst(null)
    setPreview(null)
    setErrorCode(null)
    const failed = (err: unknown) => {
      if (cancelled) return
      setErrorCode(err instanceof AttestError ? err.code : null)
      setErrorMsg(err instanceof AttestError ? err.message : 'Failed to load on-chain state.')
    }
    if (side === 'against') {
      // Which signatures an Against takes is the contract's answer for THIS wallet (lib/against-service.ts).
      if (!address) return
      resolveAgainstPlan(publicClient, address, agentId as `0x${string}`, domain, subject)
        .then(p => { if (!cancelled) { setAgainstPlan(p); setErrorMsg('') } })
        .catch(failed)
      return () => { cancelled = true }
    }
    resolveAttestPlan(publicClient, agentId as `0x${string}`, domain, subject)
      .then(p => {
        if (cancelled) return
        setPlan(p)
        setErrorMsg('')
        // One wallet, one side: an existing statement may already have this wallet against it.
        if (p.path !== 'deposit' || !address) { setHeldAgainst(false); return }
        readWalletSides(publicClient, address, p.tripleId)
          .then(sides => { if (!cancelled) setHeldAgainst(sides.againstShares > 0n) })
          .catch(() => { if (!cancelled) setHeldAgainst('unread') })
      })
      .catch(failed)
    return () => { cancelled = true }
  }, [open, side, domain, publicClient, wrongNetwork, agentId, subject, address, sideRetry])

  // Honest cost preview — recomputed when the plan or stake changes
  useEffect(() => {
    let cancelled = false
    const ready = side === 'against' ? !!againstPlan && !trustsIt(againstPlan) && !!address && !!domain : !!plan
    if (!open || !ready || !publicClient || !stakeWei || wrongNetwork) {
      setPreview(null)
      return
    }
    setErrorCode(null)
    const cost = side === 'against'
      ? previewAgainstCost(publicClient, address!, agentId as `0x${string}`, domain!, againstPlan!, stakeWei)
      : previewAttestCost(publicClient, plan!, stakeWei, address)
    cost
      .then(c => { if (!cancelled) { setPreview(c); setErrorMsg('') } })
      .catch(err => {
        if (cancelled) return
        setPreview(null)
        setErrorCode(err instanceof AttestError ? err.code : null)
        setErrorMsg(err instanceof AttestError ? err.message : 'Failed to compute cost preview.')
      })
    return () => { cancelled = true }
  }, [open, side, plan, againstPlan, domain, agentId, publicClient, stakeWei, wrongNetwork, address, feeRetry])

  // The gas price the chain asks now (lib/enough-balance.ts): read when there is a cost to compare the balance with.
  const hasPreview = !!preview
  useEffect(() => {
    let cancelled = false
    if (!open || !hasPreview || !publicClient) { setGasPrice({ status: 'loading' }); return }
    readGasPrice(publicClient)
      .then(wei => { if (!cancelled) setGasPrice({ status: 'read', wei }) })
      .catch(() => { if (!cancelled) setGasPrice({ status: 'unread' }) })
    return () => { cancelled = true }
  }, [open, hasPreview, publicClient, gasRetry])

  // Being early — the same deposit, simulated on the latest block, and the contract's answers in
  // that state. A short wait first: typing an amount should not send a simulation per keystroke.
  useEffect(() => {
    let cancelled = false
    const ready = side === 'against' ? !!againstPlan && !trustsIt(againstPlan) : !!plan
    if (!open || !ready || !domain || !publicClient || !stakeWei || !address || wrongNetwork) {
      setEarly(null)
      return
    }
    setEarly({ status: 'reading' })
    const timer = setTimeout(() => {
      const amounts = side === 'against'
        ? previewEarlyAgainst(publicClient, address, agentId as `0x${string}`, domain, againstPlan!, stakeWei)
        : previewEarlyTrust(publicClient, address, agentId as `0x${string}`, domain, plan!, stakeWei)
      amounts
        .then(p => { if (!cancelled) setEarly({ status: 'ok', redeemRightAwayWei: p.redeemRightAwayWei, redeemAfterOthersWei: p.redeemAfterOthersWei }) })
        .catch(() => { if (!cancelled) setEarly({ status: 'failed' }) })
    }, 350)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [open, side, plan, againstPlan, domain, publicClient, stakeWei, address, wrongNetwork, agentId, earlyRetry])

  // Who trusts it now (the reader every agent surface uses). A failed read is no count: the line is left out.
  useEffect(() => {
    let cancelled = false
    if (!open) return
    setEntries(null)
    setPicker(null)
    const settle = (spoken: string[] | null) => setPicker(now => now ?? pickerOrder(spoken))
    const timer = setTimeout(() => { if (!cancelled) settle(null) }, PICKER_ORDER_WAIT_MS)
    fetchAgentAttestations(agentId)
      .then(e => { if (!cancelled) { setEntries(e); settle(spokenContexts(e)) } })
      .catch(() => { if (!cancelled) { setEntries(null); settle(null) } })
    return () => { cancelled = true; clearTimeout(timer) }
  }, [open, agentId])

  // The two honest warnings about this item (Etap 12), before signing. A failed read shows no line, never a zero.
  useEffect(() => {
    let cancelled = false
    if (!open) return
    setWarnings(null)
    fetch(`/api/items/warnings?id=${encodeURIComponent(agentId)}`)
      .then(r => (r.ok ? r.json() : null))
      .then((body: { data?: { warnings?: HonestWarning[] } } | null) => {
        if (!cancelled) setWarnings(Array.isArray(body?.data?.warnings) ? body!.data!.warnings! : null)
      })
      .catch(() => { if (!cancelled) setWarnings(null) })
    return () => { cancelled = true }
  }, [open, agentId])

  function reset() {
    setStatus('pick')
    setEarly(null)
    setDomain(null)
    setPlan(null)
    setAgainstPlan(null)
    setHeldAgainst(null)
    setPreview(null)
    setErrorMsg('')
    setErrorCode(null)
    setProgressStep('')
    setUsedIt(false)
  }

  /** The other answer to "Did it work for you?": everything read for the first one is dropped, the tick too. */
  function pickSide(next: Side) {
    if (next === side) return
    setSide(next)
    setPlan(null)
    setAgainstPlan(null)
    setHeldAgainst(null)
    setPreview(null)
    setEarly(null)
    setErrorMsg('')
    setErrorCode(null)
    setUsedIt(false)
    if (status === 'error') setStatus(domain ? 'preview' : 'pick')
  }

  /** Open the dialog on a side; from a trust link, on the context the link names. */
  function start(on: Side = 'trust') {
    setSide(on)
    if (preselect) {
      setDomain(preselect)
      setStatus('preview')
    }
    setEverOpened(true)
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
    if (!walletClient || !publicClient || !domain || !stakeWei || !usedIt || blocked || enough.status !== 'enough') return
    if (side === 'against' && !againstPlan) return
    const signedSide = side
    setStatus('pending')
    setErrorMsg('')
    try {
      const cfg = createWriteConfig(walletClient, publicClient)
      const res = signedSide === 'against'
        // The steps signed are the steps this dialog named: a plan of another shape stops before any wallet window.
        ? await againstAgentSkill(cfg, agentId as `0x${string}`, domain, stakeWei, againstPlan!, step => setProgressStep(step), { item: subject })
        : await attestAgentSkill(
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
      const newHere = !!me && entries !== null && !entries.some(e => (signedSide === 'against' ? e.againstStakes ?? [] : e.attesterStakes).some(a => a.wallet.toLowerCase() === me))
      let countsFrom: number | null = null
      if (newHere && stakeWei >= DUST_FLOOR_DEPOSIT_WEI) {
        countsFrom = await publicClient.getTransactionReceipt({ hash: res.transactionHash })
          .then(r => publicClient.getBlock({ blockNumber: r.blockNumber }))
          .then(b => Number(b.timestamp) * 1000 + COUNTS_AFTER_MS)
          .catch(() => null)
      }
      setResult({ transactionHash: res.transactionHash, side: signedSide, domain, amount, countsFrom })
      setStatus('success')
      noteSaidAfterCheck() // one number for /admin/setup: a statement after a config check (lib/config-said.ts)
      onSaid?.()
      requestRefresh(agentId) // the receipt is confirmed: refill what this trust changed (Etap 9d)
    } catch (err) {
      setErrorCode(err instanceof AttestError ? err.code : null)
      setErrorMsg(err instanceof AttestError ? err.message : 'Transaction failed.')
      setStatus('error')
    }
  }

  const balanceStr = balanceData ? shownBalance(balanceData.value) : '—'
  const isFirstInDomain = side === 'trust' && plan != null && plan.path !== 'deposit'
  const entryHere = domain && entries ? entries.find(e => e.domain.termId === domain.termId) : undefined
  const peopleHere = domain && entries ? ((side === 'against' ? entryHere?.againstStakes : entryHere?.attesterStakes) ?? []).map(a => a.wallet) : null
  const nth = nthPerson(peopleHere, address)
  // One wallet, one side: the side this wallet holds, when it is the other one. Nothing can be signed then.
  const blocked: Side | null = side === 'against'
    ? (againstPlan && trustsIt(againstPlan) ? 'trust' : null)
    : (heldAgainst === true ? 'against' : null)
  // The side read itself failed (Trust side): no signing on a read that did not happen.
  const sideUnread = side === 'trust' && heldAgainst === 'unread'
  const sideRead = side === 'against' ? !!againstPlan : heldAgainst === false
  const againstCost = side === 'against' && preview && 'signatures' in preview ? preview : null
  // The deposit that opens the statement's side, when the contract asks for one: its minimum, read.
  const openingAmount = againstCost && againstCost.openingWei > 0n ? formatEther(againstCost.openingWei) : null
  // An amount under the contract's minimum deposit (read with the cost): nothing to sign.
  const belowMinimum = !!preview && stakeWei !== null && stakeWei < preview.minDepositWei
  // Etap 14j: is the balance enough for the total the contract asks plus gas? Short or not read: no signature.
  const enough = enoughFor(balanceReadOf(balanceQuery), preview, gasPrice)
  const isShort = enough.status === 'short'
  useEffect(() => { setShortNow(isShort) }, [isShort])
  const faucet = faucetFor(chainId)
  const openTrigger = (on: Side) => {
    if (!isConnected) {
      // Connect first, then straight into this agent's dialog, on the side that was asked for.
      openConnectModal({ reason: on === 'against' ? connectToAgainst(agentName) : connectToVouch(agentName), onConnected: () => start(on) })
      return
    }
    start(on)
  }

  return (
    <div className={className}>
      {both ? (
        <>
          {/* Two answers to "did it work for you?", side by side; what each means is under them, word for word. */}
          <div className="grid grid-cols-2 gap-2" data-testid="say-buttons">
            <button onClick={() => openTrigger('trust')} data-testid="attest-cta" className="btn-primary w-full md:text-base">
              <Award className="w-4 h-4" />
              {label ?? VOUCH_CTA}
            </button>
            <button onClick={() => openTrigger('against')} data-testid="against-cta" aria-label={againstTitle(agentName)} className="btn-secondary w-full md:text-base">
              <ThumbsDown className="w-4 h-4" />
              {AGAINST_CTA}
            </button>
          </div>
          <div className={compact ? 'sr-only' : 'mt-2 grid grid-cols-2 gap-2 text-xs text-[#7A838D]'}>
            <p data-testid="item-trust-means">{TRUST_MEANS}</p>
            <p data-testid="against-means">{AGAINST_MEANS}</p>
          </div>
        </>
      ) : (
        <button
          onClick={() => openTrigger(startSide)}
          data-testid={startSide === 'against' ? 'against-cta' : 'attest-cta'}
          className={TRIGGER_STYLES[variant].className}
        >
          {startSide === 'against' ? <ThumbsDown className="w-4 h-4" /> : <Award className="w-4 h-4" />}
          {label ?? VOUCH_CTA}
        </button>
      )}

      {/* Task 4 — minimal read-back: persistent confirmation after success */}
      {result && !open && (
        <div
          className="mt-3 rounded-xl px-4 py-3 text-sm flex items-start gap-2.5"
          style={{ background: 'rgba(46,204,113,0.08)', border: '1px solid rgba(46,204,113,0.25)' }}
        >
          <Check className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: '#2ECC71' }} />
          <div className="min-w-0">
            <p style={{ color: '#2ECC71' }} data-testid="said-readback" data-side={result.side}>
              {result.side === 'against' ? AGAINST_READBACK : VOUCHED_FOR} <span className="font-semibold">{agentName}</span> {VOUCHED_FOR_CONTEXT}{' '}
              <span className="font-semibold inline-flex items-baseline gap-1"><ContextIcon label={result.domain.label} className="w-3.5 h-3.5 self-center text-accent" />{result.domain.label}</span>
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
                style={{ color: '#C8963C' }}
              >
                view tx <ExternalLink className="w-3 h-3" />
              </a>
            </p>
          </div>
        </div>
      )}

      {/* Portalled to <body> (Etap 14e): opened from the phone's bar, the dialog was inside the bar's stacking
          context and the bottom nav stood over its last lines. On <body> it covers both bars. */}
      {everOpened && createPortal(
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={close}
              className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              // Centered by margins, not translate: framer-motion writes `transform` inline, which
              // overrode -translate-x-1/2 and left the dialog right of center on desktop.
              className="fixed inset-x-2 top-2 md:inset-x-0 md:top-[6%] md:mx-auto md:w-full md:max-w-md z-[60]"
            >
              {/* Never taller than the screen (Etap 10b). Etap 14e: three parts. The header and the foot (the
                  "I've used this myself." box and the button) stay where they are; only the middle scrolls, so
                  the button is on the screen whatever the middle holds. */}
              <div className="glass-card flex flex-col overflow-hidden max-h-[calc(100dvh-1rem)] md:max-h-[calc(94dvh-1rem)] rounded-2xl" data-testid="trust-dialog" style={{ background: 'rgba(15,17,19,0.95)', border: '1px solid rgba(200,150,60,0.2)' }}>
                {/* Header */}
                <div className="flex-shrink-0 flex items-center justify-between px-4 py-2.5 md:py-3 border-b border-white/10" style={{ background: 'rgba(200,150,60,0.08)' }}>
                  <h2 className="min-w-0 text-base font-semibold text-white flex items-center gap-2">
                    {side === 'against' ? <ThumbsDown className="w-4 h-4" style={{ color: SIDE_COLOR.against }} data-side-word /> : <Award className="w-4 h-4" style={{ color: '#C8963C' }} />}
                    <span className="min-w-0">
                      <span className="block [overflow-wrap:anywhere]" data-testid="trust-dialog-title">{side === 'against' ? againstTitle(agentName) : vouchFor(agentName)}</span>
                      {/* What is signed is about this address (Etap 18: the name alone can fit two things). */}
                      {item && item.address !== agentName && <span className="block text-sm font-normal leading-5 text-[#B5BDC6] [overflow-wrap:anywhere]" data-testid="trust-dialog-address">{item.address}</span>}
                    </span>
                  </h2>
                  <button onClick={close} disabled={status === 'pending'} className="p-1 hover:bg-white/10 rounded-lg transition-colors disabled:opacity-30">
                    <X className="w-5 h-5 text-white/60" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-x-hidden overflow-y-auto overscroll-contain px-4 py-3 space-y-2.5 md:p-5 md:space-y-3" data-testid="trust-dialog-body">
                  {/* Before the picker: the one step between this person and signing (lib/attest-gate.ts) */}
                  {step !== 'ready' && (status === 'pick' || status === 'preview' || status === 'error') && (
                    <AttestStepPanel step={step} agentName={agentName} side={side} />
                  )}

                  {/* ── Success ── */}
                  {status === 'success' && result && (
                    <div className="space-y-3 text-center py-4">
                      <div className="w-12 h-12 mx-auto rounded-full flex items-center justify-center" style={{ background: 'rgba(46,204,113,0.15)' }}>
                        <Check className="w-6 h-6" style={{ color: '#2ECC71' }} />
                      </div>
                      <p className="text-sm text-white" data-testid="said-success" data-side={result.side}>
                        {result.side === 'against' ? AGAINST_SUCCESS : VOUCH_SUCCESS} <span className="font-semibold inline-flex items-baseline gap-1"><ContextIcon label={result.domain.label} className="w-3.5 h-3.5 self-center text-accent" />{result.domain.label}</span> · {behindIt(result.amount)}
                      </p>
                      {result.countsFrom !== null && (
                        <p className="text-xs text-white" data-testid="you-count-from">{(result.side === 'against' ? youCountAgainstFrom : youCountFrom)(result.countsFrom)}</p>
                      )}
                      <p className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>{VOUCH_INDEXING}</p>
                      <a
                        href={`${INTUITION_TESTNET.explorer}/tx/${result.transactionHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs underline"
                        style={{ color: '#C8963C' }}
                      >
                        View transaction on explorer <ExternalLink className="w-3 h-3" />
                      </a>
                      {after}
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
                      <Loader2 className="w-8 h-8 mx-auto animate-spin" style={{ color: '#C8963C' }} />
                      <p className="text-sm text-white">{progressStep || 'Waiting for wallet…'}</p>
                      <p className="text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>
                        Confirm in your wallet. Do not close this window.
                      </p>
                    </div>
                  )}

                  {/* ── Pick + preview ── */}
                  {step === 'ready' && (status === 'pick' || status === 'preview' || status === 'error') && (
                    <>
                      {/* Which side: the two answers, each in its own words. */}
                      <div data-testid="side-pick" data-side={side}>
                        <p className="text-xs mb-1 md:mb-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>{SIDE_QUESTION}</p>
                        <div className="grid grid-cols-2 gap-1.5">
                          {([['trust', TRUST_MEANS, SIDE_COLOR.trust], ['against', AGAINST_MEANS, SIDE_COLOR.against]] as const).map(([value, words, color]) => (
                            <button
                              key={value}
                              type="button"
                              onClick={() => pickSide(value)}
                              aria-pressed={side === value}
                              data-testid={`side-${value}`}
                              data-side-word
                              className="px-2.5 py-1 md:py-2 rounded-lg text-xs font-medium text-left leading-snug transition-all"
                              style={side === value
                                ? { background: `${color}20`, border: `1px solid ${color}60`, color }
                                : { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.6)' }}
                            >
                              {words}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* The picker: every trust context of the registry (lib/canonical-domains.ts), names only. */}
                      <div>
                        <p className="text-xs mb-1 md:mb-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>{VOUCH_AREA_LABEL}</p>
                        {/* Etap 14 Run B: the line on when to choose a context (CONTEXT_WHEN, as on /domains) is each
                            option's title, and the chosen one's is printed under the grid: the dialog keeps the amounts
                            and the button on the first screen. Etap 14e: the contexts people already chose for this
                            agent or tool come first (`picker`); nothing is chosen for the person. */}
                        <div className="grid grid-cols-2 gap-1 md:gap-1.5" data-testid="context-picker" data-order={picker ? 'set' : 'waiting'} aria-busy={picker ? undefined : true}>
                          {(picker ?? []).map(d => (
                            <button
                              key={d.termId}
                              type="button"
                              onClick={() => { setDomain(d); setStatus('preview'); setErrorMsg('') }}
                              className="px-1.5 py-1.5 md:px-2.5 rounded-lg text-xs font-medium text-left leading-tight transition-all"
                              aria-pressed={domain?.termId === d.termId}
                              title={contextWhen(d.label) ?? undefined}
                              data-testid="context-option"
                              data-when={contextWhen(d.label) ?? undefined}
                              data-context={d.onChainLabel}
                              style={domain?.termId === d.termId
                                ? { background: 'rgba(200,150,60,0.12)', border: '1px solid rgba(200,150,60,0.45)', color: '#C8963C' }
                                : { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.6)' }}
                            >
                              <ContextIcon label={d.label} className="w-3.5 h-3.5 mr-1 md:mr-1.5 inline-block align-[-2px]" />{d.label}
                            </button>
                          ))}
                          {/* Not ordered yet: as many empty places as there are contexts, so the dialog does not jump. */}
                          {!picker && pickerOrder(null).map(d => (
                            <span key={d.termId} aria-hidden className="h-[30px] rounded-lg" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }} data-testid="context-option-waiting" />
                          ))}
                        </div>
                        {domain && contextWhen(domain.label) && (
                          <p className="mt-1.5 md:mt-2 text-[11px] leading-snug" style={{ color: 'rgba(255,255,255,0.5)' }}>
                            <span data-testid="context-option-when">{contextWhen(domain.label)}</span>
                          </p>
                        )}
                      </div>

                      {/* One wallet, one side: the side this wallet holds is redeemed before the other one opens. */}
                      {domain && blocked && (
                        <div className="rounded-xl p-4 space-y-2 text-sm" style={{ background: 'rgba(249,115,22,0.08)', border: '1px solid rgba(249,115,22,0.3)' }} data-testid="other-side" data-holds={blocked}>
                          <p className="text-white font-medium">{blocked === 'trust' ? YOU_TRUST_REDEEM_FIRST : YOU_ARE_AGAINST_REDEEM_FIRST}</p>
                          <p className="text-xs" style={{ color: 'rgba(255,255,255,0.6)' }}>
                            {ONE_SIDE_WHERE}{' '}
                            <a href={`/check/${agentId}`} className="underline hover:text-white">{ONE_SIDE_OPEN}</a>
                          </p>
                        </div>
                      )}
                      {domain && sideUnread && (
                        <div className="rounded-lg px-3 py-2.5 flex items-center justify-between gap-3" style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)' }} data-testid="side-unread">
                          <p className="text-xs" style={{ color: '#FCA5A5' }}>{SIDE_UNREAD}</p>
                          <button type="button" onClick={() => setSideRetry(n => n + 1)} className="btn-secondary h-9 px-3 text-xs flex-shrink-0">{SIDE_RETRY}</button>
                        </div>
                      )}

                      {/* Stake amount: its name and the balance on the left, the field on the right (one row). */}
                      {domain && !blocked && (
                        <div>
                          <div className="flex items-center justify-between gap-3">
                            <label htmlFor={`trust-amount-${agentId}`} className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>
                              {TRUST_AMOUNT_LABEL}
                              <span className="block text-[10px]" style={{ color: 'rgba(255,255,255,0.3)' }}>
                                Balance: {balanceStr} tTRUST
                              </span>
                            </label>
                            <input
                              id={`trust-amount-${agentId}`}
                              type="number"
                              min={preview ? formatEther(preview.minDepositWei) : undefined}
                              step={preview ? formatEther(preview.minDepositWei) : 'any'}
                              value={amount}
                              onChange={e => setAmount(e.target.value)}
                              className="w-36 px-3 py-2 rounded-lg text-sm outline-none"
                              style={{ background: '#12151A', border: '1px solid rgba(255,255,255,0.09)', color: 'rgba(255,255,255,0.85)' }}
                              data-testid="trust-amount"
                            />
                          </div>
                          {/* The contract's own minimum, read with the cost: under it nothing can be signed. */}
                          {belowMinimum && preview && (
                            <p className="text-[11px] mt-1.5" style={{ color: '#F59E0B' }} data-testid="trust-below-minimum">
                              {trustBelowMinimum(formatEther(preview.minDepositWei))}
                            </p>
                          )}
                          {side === 'trust' && !belowMinimum && stakeWei !== null && stakeWei < DEFAULT_TRUST_WEI && (
                            <p className="text-[11px] mt-1.5" style={{ color: '#F59E0B' }} data-testid="trust-below-default">
                              {trustBelowDefault(DEFAULT_TRUST_AMOUNT)}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Honest cost preview — displayed BEFORE signing = charged */}
                      {domain && preview && !blocked && (
                        <div className="rounded-lg px-3 py-2.5 space-y-1.5" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }} data-testid="trust-cost" data-side={side}>
                          <AttestCostLine preview={preview} />
                          {/* The first Against on a statement: one sentence, then every signature by name, with what it carries. */}
                          {againstCost && againstCost.signatures.length > 1 && (
                            <div className="pb-1 space-y-1.5" data-testid="against-signatures" data-signatures={againstCost.signatures.length}>
                              <p className="text-[11px] leading-snug" style={{ color: '#F59E0B' }} data-testid="first-against-note">{firstAgainstNote(againstCost.signatures.length, openingAmount)}</p>
                              <p className="text-[11px] text-white">{signaturesHeading(againstCost.signatures.length)}</p>
                              <ol className="list-decimal pl-4 space-y-0.5 text-[11px]" style={{ color: 'rgba(255,255,255,0.75)' }}>
                                {againstCost.signatures.map((sig, i) => (
                                  <li key={i} data-testid="against-signature" data-kind={sig.kind} title={formatEther(sig.kind === 'redeem' ? sig.backWei : sig.sendsWei)}>
                                    {sig.kind === 'redeem'
                                      ? AGAINST_SIGNATURE.redeem(backAmount(sig.backWei))
                                      : sig.kind === 'create_context'
                                        ? AGAINST_SIGNATURE.create_context(sig.label ?? '', costAmount(sig.sendsWei))
                                        : sig.kind === 'create_statement'
                                          ? AGAINST_SIGNATURE.create_statement(costAmount(sig.sendsWei), openingAmount)
                                          : sig.kind === 'open_side'
                                            ? AGAINST_SIGNATURE.open_side(costAmount(sig.sendsWei), openingAmount ?? '')
                                            : AGAINST_SIGNATURE[sig.kind](costAmount(sig.sendsWei))}
                                  </li>
                                ))}
                              </ol>
                              <p className="text-[11px] text-white" data-testid="against-net" title={formatEther(againstCost.netWei)}>
                                {againstCost.backWei > 0n
                                  ? againstNetLine(costAmount(againstCost.totalWei), backAmount(againstCost.backWei), costAmount(againstCost.netWei))
                                  : againstTotalLine(costAmount(againstCost.totalWei))}
                              </p>
                            </div>
                          )}
                          {/* A new item: the extra signature and what it costs, before any wallet window. */}
                          {againstCost ? null : preview.newItemWei > 0n ? (
                            <p className="text-[11px] pb-1 leading-snug" style={{ color: '#F59E0B' }} data-testid="new-item-note" data-signatures={preview.txCount}>
                              {newItemNote(fmt(preview.newItemWei))}
                            </p>
                          ) : isFirstInDomain && !creationIsMost(preview) && (
                            <p className="text-[10px] pb-1" style={{ color: '#F59E0B' }}>{firstVouchNote(domain.label, preview.txCount)}</p>
                          )}
                          {/* Creating what does not exist yet is most of the total: said once, with the contract's amount. */}
                          {creationIsMost(preview) && (
                            <p className="text-[11px] pb-1 leading-snug text-white" data-testid="creation-paid-once" title={formatEther(preview.creationCostWei)}>
                              {creationPaidOnce(costAmount(preview.creationCostWei), preview.newItemWei > 0n)}
                            </p>
                          )}
                          {/* The rows that add up to the total are folded under the line above (which holds the amount,
                              the fee and the total), so the two amounts below and the button stay on the first screen
                              with every context in the picker (Etap 14e). One tap opens them. */}
                          <div id={`trust-cost-rows-${agentId}`} hidden={!costRows} className="space-y-1.5" data-testid="trust-cost-rows">
                            <Row label={COST_ROW.amount} value={`${fmt(preview.stakeWei)} tTRUST`} />
                            {preview.creationCostWei > 0n && (
                              <Row label={COST_ROW.creation} value={`${fmt(preview.creationCostWei)} tTRUST`} />
                            )}
                            {againstCost && againstCost.openingWei > 0n && (
                              <Row label={AGAINST_OPENING_ROW} value={`${fmt(againstCost.openingWei)} tTRUST`} />
                            )}
                            <Row label={COST_ROW.fixedFee} value={`${fmt(preview.fixedFeeWei)} tTRUST`} />
                            <Row label={COST_ROW.percentageFee} value={`${fmt(preview.percentageFeeWei)} tTRUST`} />
                            <div className="flex justify-between text-[11px] pt-1.5 border-t" style={{ borderColor: 'rgba(255,255,255,0.07)' }}>
                              <span style={{ color: 'rgba(255,255,255,0.55)' }}>{COST_ROW.total}</span>
                              <span className="font-mono font-semibold" style={{ color: '#C8963C' }}>
                                {fmt(preview.totalWei)} tTRUST
                              </span>
                            </div>
                          </div>
                          <div className="flex items-baseline justify-between gap-3">
                            <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.35)' }}>
                              {preview.approvalPending ? 'plus a one-time approval transaction (first use)' : ''}
                            </p>
                            <button
                              type="button"
                              onClick={() => setCostRows(v => !v)}
                              aria-expanded={costRows}
                              aria-controls={`trust-cost-rows-${agentId}`}
                              className="flex-shrink-0 text-[11px] underline underline-offset-2"
                              style={{ color: 'rgba(255,255,255,0.6)' }}
                              data-testid="trust-cost-rows-toggle"
                            >
                              {costRows ? COST_ROWS_TOGGLE.hide : COST_ROWS_TOGGLE.show}
                            </button>
                          </div>
                        </div>
                      )}
                      {/* Being early: two amounts from the contract, or no number at all. */}
                      {domain && preview && !blocked && !belowMinimum && (
                        <EarlyTrustLines early={early} nth={nth} side={side} onRetry={() => setEarlyRetry(n => n + 1)} />
                      )}
                      {/* Two honest warnings (Etap 12), for this side and trust context: each only when true. */}
                      {domain && !blocked && warnings && <HonestWarningLines warnings={warningsFor(warnings, domain.label, side)} />}
                      {domain && !preview && !blocked && !sideUnread && !errorMsg && !errorCode && (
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

                    </>
                  )}
                </div>

                {/* The foot: the person's own declaration and the button. Outside the part that scrolls. */}
                {step === 'ready' && (status === 'pick' || status === 'preview' || status === 'error') && (
                  <div className="flex-shrink-0 px-4 py-2.5 md:px-5 md:py-3 space-y-2.5 border-t border-white/10" style={{ background: 'rgba(15,17,19,0.98)' }} data-testid="trust-dialog-foot">
                    {/* Required: the person's own declaration. Without it the button stays disabled. */}
                    {domain && !blocked && (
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

                    {/* Etap 14j: a wallet short of the total plus gas is offered the faucet, never the signature;
                        a balance that was not read offers no signature either. */}
                    {domain && !blocked && enough.status === 'short' ? (
                      <div className="space-y-2" data-testid="trust-short" data-have={enough.haveWei.toString()} data-need={enough.needWei.toString()}>
                        <p className="text-sm text-white" title={`${formatEther(enough.haveWei)} / ${formatEther(enough.needWei)}`}>
                          {walletShort(shownBalance(enough.haveWei), costAmount(enough.needWei))}
                        </p>
                        {faucet && <FaucetButton href={faucet} className="w-full" />}
                      </div>
                    ) : domain && !blocked && enough.status === 'unread' ? (
                      <div className="flex items-center justify-between gap-3" data-testid="balance-unread">
                        <p className="text-sm text-white">{BALANCE_UNREAD}</p>
                        <button type="button" onClick={() => { void balanceQuery.refetch(); setGasRetry(n => n + 1) }} className="btn-secondary h-9 px-3 text-xs flex-shrink-0">{BALANCE_RETRY}</button>
                      </div>
                    ) : (
                      <button
                        onClick={execute}
                        disabled={!domain || !stakeWei || !usedIt || !!blocked || !sideRead || belowMinimum || enough.status !== 'enough' || !canSignTrust(!!preview, early, wrongNetwork)}
                        className="btn-primary w-full"
                        data-testid="trust-sign"
                        data-side={side}
                      >
                        {domain ? (side === 'against' ? againstIn(domain.label) : vouchIn(domain.label)) : VOUCH_PICK_AREA}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>,
      document.body,
      )}
    </div>
  )
}

/** One step, one way forward. data-step is what the harness reads. */
function AttestStepPanel({ step, agentName, side }: { step: Exclude<AttestStep, 'ready'>; agentName: string; side: Side }) {
  const connect = side === 'against' ? connectToAgainst(agentName) : connectToVouch(agentName)
  const { openConnectModal } = useConnectModal()
  const { switchChain, isPending: switching, isError: switchFailed } = useSwitchChain()
  const box = 'rounded-xl p-4 space-y-3 text-sm'
  const primary = 'btn-primary w-full'

  if (step === 'disconnected') {
    return (
      <div className={box} style={{ background: 'rgba(200,150,60,0.08)', border: '1px solid rgba(200,150,60,0.25)' }} data-testid="attest-step" data-step={step}>
        <p className="text-white">{connect}</p>
        <button className={primary} onClick={() => openConnectModal({ reason: connect })}>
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
