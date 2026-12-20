'use client'

/**
 * /admin/predicates, creating one atom (Etap 14k). The steps and their rules are lib/predicate-create.ts:
 * a new entry's document pinned and its address compared, the creation simulated from the connected
 * wallet, the contract's total, the balance compared with it (Etap 14j), and only then one signature.
 * After it the atom and the creator's shares are read back from the contract.
 *
 * Testnet: through the FeeProxy, as the seed atoms on /admin/setup. Mainnet: the sign button exists
 * only while the connected wallet answers Intuition mainnet's chain id, and a confirm that names the
 * network and the cost stands between it and the wallet window.
 *
 * This component sends nothing by itself: the only transaction is the one the owner signs.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAccount, usePublicClient, useWalletClient } from 'wagmi'
import { createPublicClient, createWalletClient, custom, formatEther, http, type EIP1193Provider, type PublicClient, type WalletClient } from 'viem'
import { intuitionMainnet } from '@0xintuition/protocol'
import { Loader2 } from 'lucide-react'
import { NETWORK_FACTS, WORKSHOP_COPY as COPY, chainName, documentShown, type WorkshopEntry, type WorkshopNetwork } from '@/lib/predicate-workshop'
import { needsPin, rowOf, simulateWorkshopAtom, workshopPinOf } from '@/lib/predicate-create'
import { readSeedAtomsAfter, type SeedAtomsSimulation, type SeedPin } from '@/lib/seed-atoms'
import { createUndepositedAtomDirect, createUndepositedItemAtoms, getMultiVaultAddress } from '@/lib/intuition'
import { ATTEST_CHAIN_ID, type BalanceRead } from '@/lib/attest-gate'
import { enoughFor, readGasPrice, type GasPriceRead } from '@/lib/enough-balance'
import { faucetFor } from '@/lib/intuition-links'
import { BALANCE_UNREAD, BALANCE_RETRY } from '@/lib/people-copy'
import { costAmount } from '@/components/attest/AttestCost'
import { shownBalance } from '@/lib/shown-balance'
import { FaucetButton } from '@/components/wallet/FaucetButton'

type Done = { status: 'read'; created: boolean; shares: bigint } | { status: 'unread' }

const isUserRejection = (err: unknown) => {
  const e = err as { code?: number; name?: string; shortMessage?: string; message?: string } | null
  return e?.code === 4001 || e?.name === 'UserRejectedRequestError' || /user rejected|denied|signs nothing/i.test(`${e?.shortMessage ?? ''} ${e?.message ?? ''}`)
}

let mainnetClient: PublicClient | null = null
/** Reads of Intuition mainnet from the browser: the chain's own public RPC (it answers any origin). */
const mainnetPublicClient = (): PublicClient => (mainnetClient ??= createPublicClient({ chain: intuitionMainnet, transport: http() }) as PublicClient)

export function PredicateCreate({ entry, network, onCreated }: { entry: WorkshopEntry; network: WorkshopNetwork; onCreated: () => void }) {
  const facts = NETWORK_FACTS[network]
  const { address, chainId, isConnected, connector } = useAccount()
  const testnetClient = usePublicClient({ chainId: ATTEST_CHAIN_ID }) as PublicClient | undefined
  const { data: testnetWallet } = useWalletClient()
  const publicClient = useMemo(() => (network === 'testnet' ? testnetClient : mainnetPublicClient()), [network, testnetClient])

  const [pin, setPin] = useState<SeedPin | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [sim, setSim] = useState<SeedAtomsSimulation | null>(null)
  const [balance, setBalance] = useState<BalanceRead>({ status: 'loading' })
  const [gasPrice, setGasPrice] = useState<GasPriceRead>({ status: 'loading' })
  const [confirming, setConfirming] = useState(false)
  const [signing, setSigning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  const [showDocument, setShowDocument] = useState(false)

  const thingBytes = documentShown(entry)
  const onThisChain = isConnected && chainId === facts.chainId

  const readFunds = useCallback(async () => {
    if (!publicClient || !address) return
    const [have, price] = await Promise.all([
      publicClient.getBalance({ address }).then((wei): BalanceRead => ({ status: 'read', wei })).catch((): BalanceRead => ({ status: 'unread' })),
      readGasPrice(publicClient).then((wei): GasPriceRead => ({ status: 'read', wei })).catch((): GasPriceRead => ({ status: 'unread' })),
    ])
    setBalance(have)
    setGasPrice(price)
  }, [publicClient, address])

  const enough = enoughFor(balance, sim?.ok ? { totalWei: sim.totalWei, gasLimit: sim.gas } : null, gasPrice)

  const prepare = useCallback(async () => {
    if (preparing || !publicClient || !address) return
    setPreparing(true)
    setSim(null)
    setError(null)
    setDone(null)
    setConfirming(false)
    let pinned: SeedPin = { status: 'match' }
    if (needsPin(entry)) {
      pinned = { status: 'error', error: 'no_answer' }
      try {
        const res = await fetch('/api/admin/predicates/pin', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: entry.key }) })
        pinned = workshopPinOf(entry, await res.json().catch(() => null), res.ok)
      } catch {
        // the no_answer above
      }
      setPin(pinned)
    }
    if (pinned.status === 'match') {
      const [simulated] = await Promise.all([simulateWorkshopAtom(network, publicClient, address, entry), readFunds()])
      setSim(simulated)
    }
    setPreparing(false)
  }, [preparing, publicClient, address, entry, network, readFunds])

  // Back on this tab (from the faucet, or from switching the wallet's network): the balance is read again.
  const planned = Boolean(sim?.ok)
  useEffect(() => {
    if (!planned) return
    const again = () => { if (document.visibilityState === 'visible') void readFunds() }
    document.addEventListener('visibilitychange', again)
    window.addEventListener('focus', again)
    return () => { document.removeEventListener('visibilitychange', again); window.removeEventListener('focus', again) }
  }, [planned, readFunds])

  const sign = useCallback(async () => {
    if (signing || !sim?.ok || !publicClient || !address || enough.status !== 'enough' || !onThisChain) return
    setSigning(true)
    setError(null)
    try {
      if (network === 'testnet') {
        if (!testnetWallet) throw new Error('Wallet not available. Please reconnect your wallet.')
        await createUndepositedItemAtoms({ walletClient: testnetWallet, publicClient, address: getMultiVaultAddress(facts.chainId) }, [entry.payload.data], sim.totalWei)
      } else {
        // The wallet's own provider, asked for its chain id again inside the rail before anything is sent.
        const provider = await connector?.getProvider() as EIP1193Provider | undefined
        if (!provider) throw new Error('Wallet not available. Please reconnect your wallet.')
        const walletClient = createWalletClient({ account: address, chain: intuitionMainnet, transport: custom(provider) }) as WalletClient
        await createUndepositedAtomDirect({ walletClient, publicClient, address: getMultiVaultAddress(facts.chainId) }, entry.payload.data, sim.totalWei)
      }
      try {
        const after = await readSeedAtomsAfter(publicClient, address, [rowOf(entry)])
        setDone({ status: 'read', created: after.created === 1, shares: after.creatorShares })
      } catch {
        setDone({ status: 'unread' })
      }
      setSim(null)
      onCreated()
    } catch (err) {
      setError(isUserRejection(err) ? COPY.rejected : COPY.failed(err instanceof Error ? err.message.slice(0, 160) : 'unknown'))
    }
    setConfirming(false)
    setSigning(false)
  }, [signing, sim, publicClient, address, enough.status, onThisChain, network, testnetWallet, facts.chainId, entry, connector, onCreated])

  const ready = Boolean(sim?.ok && sim.creatorSharesAfter === 0n && enough.status === 'enough' && !signing)
  const faucet = network === 'testnet' ? faucetFor(facts.chainId) : null
  const total = sim?.ok ? formatEther(sim.totalWei) : ''

  return (
    <div className="mt-3 rounded-xl border border-[#C8963C]/25 bg-black/30 p-4" data-testid="workshop-create" data-entry={entry.key} data-network={network}>
      {thingBytes && (
        <div className="mb-3">
          <button type="button" className="text-xs text-[#B5BDC6] underline underline-offset-2" onClick={() => setShowDocument((v) => !v)} data-testid="workshop-document-toggle">
            {COPY.showDocument}
          </button>
          {showDocument && <pre className="mt-2 text-[11px] text-[#B5BDC6] font-mono whitespace-pre-wrap [overflow-wrap:anywhere]" data-testid="workshop-document">{thingBytes}</pre>}
        </div>
      )}

      {!isConnected || !address ? (
        <p className="text-xs text-[#F59E0B]" data-testid="workshop-connect">{COPY.connect}</p>
      ) : (
        <button type="button" className="btn-secondary" onClick={prepare} disabled={preparing || signing} data-testid="workshop-prepare">
          {preparing ? <><Loader2 className="w-4 h-4 animate-spin" /> {COPY.preparing}</> : COPY.prepare(needsPin(entry))}
        </button>
      )}

      {pin && (
        <p className={`mt-3 text-xs [overflow-wrap:anywhere] ${pin.status === 'match' ? 'text-[#B5BDC6]' : 'text-[#F59E0B]'}`} data-testid="workshop-pin" data-pin={pin.status}>
          {pin.status === 'match' ? COPY.pinned : pin.status === 'mismatch' ? COPY.pinMismatch(pin.uri) : COPY.pinError(pin.error)}
        </p>
      )}

      {sim && !sim.ok && <p className="mt-3 text-xs text-[#F59E0B] break-words" data-testid="workshop-sim-failed">{COPY.simFailed(sim.error)}</p>}

      {sim?.ok && (
        <div className="mt-4 pt-4 border-t border-white/[0.07]" data-testid="workshop-plan">
          <p className="text-sm text-white break-words" data-testid="workshop-total" data-total-wei={sim.totalWei.toString()} title={`${sim.totalWei} wei at block ${sim.blockNumber}`}>
            {COPY.total(total, facts.currency, facts.name)}
          </p>
          <p className="mt-1 text-xs text-[#B5BDC6]" data-testid="workshop-sim-shares" data-shares={sim.creatorSharesAfter.toString()}>
            {COPY.sharesAfterSim(sim.creatorSharesAfter.toString())}
          </p>
          {sim.creatorSharesAfter !== 0n && <p className="mt-2 text-xs text-[#F59E0B]">{COPY.sharesNotZero}</p>}

          {enough.status === 'short' ? (
            <div className="mt-3 space-y-2" data-testid="workshop-balance-short" data-have={enough.haveWei.toString()} data-need={enough.needWei.toString()}>
              <p className="text-sm text-white" title={`${formatEther(enough.haveWei)} / ${formatEther(enough.needWei)}`}>{COPY.walletShort(shownBalance(enough.haveWei), costAmount(enough.needWei), facts.currency)}</p>
              {faucet && <FaucetButton href={faucet} />}
            </div>
          ) : enough.status === 'unread' ? (
            <div className="mt-3 flex flex-wrap items-center gap-3" data-testid="workshop-balance-unread">
              <p className="text-sm text-white">{BALANCE_UNREAD}</p>
              <button type="button" className="btn-secondary h-9 px-3 text-xs" onClick={() => void readFunds()}>{BALANCE_RETRY}</button>
            </div>
          ) : !onThisChain ? (
            // No sign button at all for a wallet on another chain: on mainnet it appears only with the chain id read as mainnet's.
            <p className="mt-3 text-sm text-[#F59E0B] break-words" data-testid="workshop-wrong-chain" data-wallet-chain={chainId ?? ''}>
              {network === 'mainnet' ? COPY.wrongChainMainnet(chainName(chainId), chainId) : COPY.wrongChainTestnet}
            </p>
          ) : network === 'mainnet' && confirming ? (
            <div className="mt-3 rounded-lg border border-[#F59E0B]/40 p-3" data-testid="workshop-confirm">
              <p className="text-sm font-semibold text-white">{COPY.confirmTitle}</p>
              <p className="mt-1 text-sm text-[#B5BDC6] break-words">{COPY.confirm(entry.label, total)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn-primary" onClick={sign} disabled={!ready} data-testid="workshop-confirm-yes">
                  {signing ? <><Loader2 className="w-4 h-4 animate-spin" /> {COPY.signing}</> : COPY.confirmYes(total)}
                </button>
                <button type="button" className="btn-secondary" onClick={() => setConfirming(false)} disabled={signing}>{COPY.confirmNo}</button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn-primary mt-3" onClick={network === 'mainnet' ? () => setConfirming(true) : sign} disabled={!ready} data-testid="workshop-sign">
              {signing ? <><Loader2 className="w-4 h-4 animate-spin" /> {COPY.signing}</> : COPY.sign(facts.name, facts.chainId)}
            </button>
          )}
          {onThisChain && enough.status === 'enough' && <p className="mt-2 text-xs text-[#7A838D]">{COPY.signNote}</p>}
        </div>
      )}

      {error && <p className="mt-3 text-xs text-[#F59E0B] break-words" data-testid="workshop-error">{error}</p>}

      {done && (
        <p className="mt-3 text-sm text-white break-words" data-testid="workshop-done">
          {done.status === 'unread' ? COPY.doneUnread : done.created ? COPY.done(done.shares.toString()) : COPY.doneMissing}
        </p>
      )}
    </div>
  )
}
