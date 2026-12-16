'use client'

/**
 * /admin/setup, "Create the missing seed atoms" (Etap 14h; option B of docs/CREATION_COST.md). The
 * steps and their rules are lib/seed-atoms.ts: which seeds have no atom (the contract's answer),
 * each document pinned and its URI compared with the derived one, `createAtoms` with every deposit
 * at zero simulated from the connected wallet, the total read from the FeeProxy. Only then a button
 * for the one signature. After it the atoms and the creator's shares are read back and printed.
 *
 * This component sends nothing by itself: the only transaction is the one the owner signs.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAccount, usePublicClient, useWalletClient } from 'wagmi'
import { formatEther, type PublicClient } from 'viem'
import { Loader2 } from 'lucide-react'
import { SEED_ATOMS_COPY as COPY } from '@/lib/admin-setup'
import {
  SEED_ATOM_ROWS, readMissingSeedAtoms, readSeedAtomsAfter, seedPinOf, simulateSeedAtoms,
  type SeedAtomRow, type SeedAtomsSimulation, type SeedPin,
} from '@/lib/seed-atoms'
import { createUndepositedItemAtoms, getMultiVaultAddress } from '@/lib/intuition'
import { ATTEST_CHAIN_ID } from '@/lib/attest-service'

type Missing = { status: 'reading' } | { status: 'unread' } | { status: 'read'; rows: SeedAtomRow[] }
type Done = { status: 'read'; created: number; of: number; shares: bigint } | { status: 'unread' }

const isUserRejection = (err: unknown) => {
  const e = err as { code?: number; name?: string; shortMessage?: string; message?: string } | null
  return e?.code === 4001 || e?.name === 'UserRejectedRequestError' || /user rejected|denied|signs nothing/i.test(`${e?.shortMessage ?? ''} ${e?.message ?? ''}`)
}

export function SeedAtomsCard() {
  const { address, chainId, isConnected } = useAccount()
  const publicClient = usePublicClient({ chainId: ATTEST_CHAIN_ID }) as PublicClient | undefined
  const { data: walletClient } = useWalletClient()
  const [missing, setMissing] = useState<Missing>({ status: 'reading' })
  const [nonce, setNonce] = useState(0)
  const [pins, setPins] = useState<Record<string, SeedPin>>({})
  const [preparing, setPreparing] = useState(false)
  const [sim, setSim] = useState<SeedAtomsSimulation | null>(null)
  const [balance, setBalance] = useState<bigint | null>(null)
  const [signing, setSigning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<Done | null>(null)

  useEffect(() => {
    if (!publicClient) return
    let cancelled = false
    setMissing({ status: 'reading' })
    readMissingSeedAtoms(publicClient)
      .then((rows) => { if (!cancelled) setMissing({ status: 'read', rows }) })
      .catch(() => { if (!cancelled) setMissing({ status: 'unread' }) })
    return () => { cancelled = true }
  }, [publicClient, nonce])

  const rows = useMemo(() => (missing.status === 'read' ? missing.rows : []), [missing])
  const allPinned = rows.length > 0 && rows.every((r) => pins[r.address]?.status === 'match')
  const pinStopped = !preparing && rows.some((r) => pins[r.address] && pins[r.address].status !== 'match')

  const prepare = useCallback(async () => {
    if (preparing || !publicClient || !address || rows.length === 0) return
    setPreparing(true)
    setSim(null)
    setError(null)
    setDone(null)
    const next: Record<string, SeedPin> = {}
    for (const row of rows) {
      let pin: SeedPin = { status: 'error', error: 'no_answer' }
      try {
        const res = await fetch('/api/admin/setup/pin-seed', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: row.address }) })
        pin = seedPinOf(row, await res.json().catch(() => null), res.ok)
      } catch {
        // the no_answer above
      }
      next[row.address] = pin
      setPins({ ...next })
      // No pin service at all: asking for the next eighteen would say the same.
      if (pin.status === 'error' && pin.error === 'pin_not_configured') break
    }
    if (rows.every((r) => next[r.address]?.status === 'match')) {
      const [simulated, have] = await Promise.all([
        simulateSeedAtoms(publicClient, address, rows),
        publicClient.getBalance({ address }).catch(() => null),
      ])
      setSim(simulated)
      setBalance(have)
    }
    setPreparing(false)
  }, [preparing, publicClient, address, rows])

  const sign = useCallback(async () => {
    if (signing || !sim?.ok || !walletClient || !publicClient || !address) return
    setSigning(true)
    setError(null)
    try {
      await createUndepositedItemAtoms({ walletClient, publicClient, address: getMultiVaultAddress(ATTEST_CHAIN_ID) }, rows.map((r) => r.atomUri), sim.totalWei)
      try {
        const after = await readSeedAtomsAfter(publicClient, address, rows)
        setDone({ status: 'read', created: after.created, of: rows.length, shares: after.creatorShares })
      } catch {
        setDone({ status: 'unread' })
      }
      setSim(null)
    } catch (err) {
      setError(isUserRejection(err) ? COPY.rejected : COPY.failed(err instanceof Error ? err.message.slice(0, 160) : 'unknown'))
    }
    setSigning(false)
  }, [signing, sim, walletClient, publicClient, address, rows])

  const wrongNetwork = isConnected && chainId !== ATTEST_CHAIN_ID
  const short = sim?.ok && balance !== null && balance < sim.totalWei
  const canSign = Boolean(sim?.ok && sim.creatorSharesAfter === 0n && allPinned && walletClient && !wrongNetwork && !short && !signing)

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#111318]/90 p-5" data-testid="setup-seed-atoms" data-state={missing.status}>
      <p className="eyebrow text-[#7A838D]">{COPY.title}</p>
      <p className="mt-2 text-xs text-[#B5BDC6] break-words">{COPY.why}</p>

      {missing.status === 'reading' ? (
        <p className="mt-3 text-sm text-[#7A838D] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> {COPY.reading}</p>
      ) : missing.status === 'unread' ? (
        <div className="mt-3" data-testid="seed-atoms-unread">
          <p className="text-sm font-semibold text-[#B5BDC6]">{COPY.unread}</p>
          <p className="mt-1 text-xs text-[#B5BDC6]">{COPY.unreadDetail}</p>
        </div>
      ) : rows.length === 0 && !done ? (
        <p className="mt-3 text-sm text-white" data-testid="seed-atoms-none">{COPY.none}</p>
      ) : (
        <>
          <p className="mt-3 text-sm font-semibold text-white" data-testid="seed-atoms-count" data-missing={rows.length} data-all={SEED_ATOM_ROWS.length}>
            {COPY.missing(rows.length, SEED_ATOM_ROWS.length)}
          </p>
          <ul className="mt-2 space-y-1 text-xs" data-testid="seed-atoms-list">
            {rows.map((r) => {
              const pin = pins[r.address]
              return (
                <li key={r.address} className="break-all" data-testid="seed-atom" data-pin={pin?.status ?? 'none'} title={r.atomId}>
                  <span className="font-mono text-white/90">{r.address}</span>
                  {pin && (
                    <span className={pin.status === 'match' ? 'text-[#B5BDC6]' : 'text-[#F59E0B]'} data-testid="seed-atom-pin">
                      {' · '}{pin.status === 'match' ? COPY.pinned : pin.status === 'mismatch' ? COPY.pinMismatch(pin.uri) : COPY.pinError(pin.error)}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>

          {!isConnected || !address ? (
            <p className="mt-3 text-xs text-[#F59E0B]" data-testid="seed-atoms-connect">{COPY.connect}</p>
          ) : (
            <button type="button" className="btn-secondary mt-3" onClick={prepare} disabled={preparing || signing || rows.length === 0} data-testid="seed-atoms-prepare">
              {preparing ? <><Loader2 className="w-4 h-4 animate-spin" /> {COPY.preparing}</> : COPY.prepare}
            </button>
          )}

          {pinStopped && <p className="mt-3 text-xs text-[#F59E0B]" data-testid="seed-atoms-pin-stopped">{COPY.pinStopped}</p>}

          {sim && !sim.ok && <p className="mt-3 text-xs text-[#F59E0B] break-words" data-testid="seed-atoms-sim-failed">{COPY.simFailed(sim.error)}</p>}

          {sim?.ok && (
            <div className="mt-4 pt-4 border-t border-white/[0.07]" data-testid="seed-atoms-plan">
              <p className="text-sm text-white break-words" data-testid="seed-atoms-total" title={`${sim.totalWei} wei at block ${sim.blockNumber}`}>
                {COPY.total(sim.count, formatEther(sim.totalWei), formatEther(sim.atomCostWei))}
              </p>
              <p className="mt-1 text-xs text-[#B5BDC6]" data-testid="seed-atoms-sim-shares" data-shares={sim.creatorSharesAfter.toString()}>
                {COPY.sharesAfterSim(sim.creatorSharesAfter.toString())}
              </p>
              {sim.creatorSharesAfter !== 0n && <p className="mt-2 text-xs text-[#F59E0B]">{COPY.sharesNotZero}</p>}
              {short && <p className="mt-2 text-xs text-[#F59E0B]" data-testid="seed-atoms-balance-short">{COPY.balanceShort(formatEther(balance!))}</p>}
              {wrongNetwork && <p className="mt-2 text-xs text-[#F59E0B]">{COPY.wrongNetwork}</p>}
              <button type="button" className="btn-primary mt-3" onClick={sign} disabled={!canSign} data-testid="seed-atoms-sign">
                {signing ? <><Loader2 className="w-4 h-4 animate-spin" /> {COPY.signing}</> : COPY.sign(sim.count)}
              </button>
              <p className="mt-2 text-xs text-[#7A838D]">{COPY.signNote}</p>
            </div>
          )}

          {error && <p className="mt-3 text-xs text-[#F59E0B] break-words" data-testid="seed-atoms-error">{error}</p>}

          {done && (
            <div className="mt-4 pt-4 border-t border-white/[0.07]" data-testid="seed-atoms-done">
              <p className="text-sm text-white break-words">
                {done.status === 'read' ? COPY.done(done.created, done.of, done.shares.toString()) : COPY.doneUnread}
              </p>
              <button type="button" className="btn-secondary mt-3" onClick={() => { setPins({}); setDone(null); setNonce((n) => n + 1) }} data-testid="seed-atoms-recheck">Check again</button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
