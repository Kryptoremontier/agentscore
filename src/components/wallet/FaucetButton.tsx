'use client'

/**
 * Etap 14j — the way to the faucet. One button, "Get free tTRUST", to Intuition's own testnet faucet
 * (lib/intuition-links.ts, one constant), in a new tab. `LowOnTrust` is the line the You page and the
 * wallet menu draw when the connected wallet holds less than the cheapest Trust costs.
 *
 * The button is neutral (the app's primary style): green and red stay the Trust and Against words.
 */

import { useEffect, useState } from 'react'
import { useAccount, useBalance, usePublicClient } from 'wagmi'
import { Droplets, ExternalLink } from 'lucide-react'
import type { PublicClient } from 'viem'
import { faucetFor } from '@/lib/intuition-links'
import { cheapestTrust } from '@/lib/enough-balance'
import { GET_FREE_TTRUST, GET_FREE_TTRUST_TITLE, LOW_ON_TTRUST } from '@/lib/people-copy'
import { cn } from '@/lib/cn'

export function FaucetButton({ href, className, small = false }: { href: string; className?: string; small?: boolean }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={GET_FREE_TTRUST_TITLE}
      className={cn(small ? 'btn-secondary h-9 px-3 text-xs' : 'btn-primary', className)}
      data-testid="get-ttrust"
    >
      <Droplets className={small ? 'w-3.5 h-3.5' : 'w-4 h-4'} /> {GET_FREE_TTRUST} <ExternalLink className="w-3.5 h-3.5" />
    </a>
  )
}

/**
 * Is the connected wallet's balance under the cheapest Trust (the contract's minimum deposit with the
 * FeeProxy's fee on it, plus the gas of one deposit at the chain's price)? Only on a chain with a
 * faucet. A read that failed or has not answered is `false`: the line is drawn only when it is true.
 */
export function useLowOnTrust(): { low: boolean; faucet: string | null } {
  const { address, chainId, isConnected } = useAccount()
  const faucet = faucetFor(chainId)
  const publicClient = usePublicClient() as PublicClient | undefined
  // Read again when the person comes back to the tab (from the faucet): the line goes by itself.
  const { data: balance } = useBalance({ address, query: { enabled: Boolean(faucet && address), refetchOnWindowFocus: 'always' } })
  const [cheapest, setCheapest] = useState<bigint | null>(null)

  useEffect(() => {
    let cancelled = false
    setCheapest(null)
    if (!faucet || !isConnected || !publicClient || publicClient.chain?.id !== chainId) return
    cheapestTrust(publicClient)
      .then((wei) => { if (!cancelled) setCheapest(wei) })
      .catch(() => { if (!cancelled) setCheapest(null) })
    return () => { cancelled = true }
  }, [faucet, isConnected, publicClient, chainId])

  return { low: Boolean(faucet && balance && cheapest !== null && balance.value < cheapest), faucet }
}

/** "Low on tTRUST" and the faucet's button; nothing at all when the wallet has enough or a read failed. */
export function LowOnTrust({ className, stacked = false }: { className?: string; stacked?: boolean }) {
  const { low, faucet } = useLowOnTrust()
  if (!low || !faucet) return null
  return (
    <div className={cn(stacked ? 'space-y-2' : 'flex flex-wrap items-center gap-3', className)} data-testid="low-on-ttrust">
      <p className="text-sm text-white">{LOW_ON_TTRUST}</p>
      <FaucetButton href={faucet} small />
    </div>
  )
}
