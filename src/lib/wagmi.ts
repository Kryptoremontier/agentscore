'use client'

import { http, createConfig, type CreateConnectorFn } from 'wagmi'
import { injected } from 'wagmi/connectors'
import { intuitionTestnet } from '@0xintuition/protocol'

const wcProjectId = process.env.NEXT_PUBLIC_WC_PROJECT_ID
const PLACEHOLDER_IDS = ['your_walletconnect_project_id', 'demo_project_id']
const hasValidWc = !!wcProjectId && !PLACEHOLDER_IDS.includes(wcProjectId)

/**
 * Only the browser's own wallet is set up when a page loads (Etap 17): it asks nobody anything.
 *
 * The other two talk to their makers as soon as they exist. wagmi sets every configured connector up
 * on load and asks each for its provider when it reconnects, so with them in this list every visit
 * told Coinbase (cca-lite.coinbase.com) and WalletConnect (pulse.walletconnect.org, api.web3modal.org)
 * about itself, wallet or no wallet. They are made by `laterConnector` instead: when the person picks
 * one in the wallet dialog, or comes back still connected with one (`laterWalletToRestore`).
 */
export const config = createConfig({
  chains: [intuitionTestnet],
  connectors: [injected()],
  transports: {
    [intuitionTestnet.id]: http(process.env.NEXT_PUBLIC_INTUITION_RPC_URL),
  },
})

/** wagmi's ids of the two (the `id` each connector gives itself; a test reads them from the connectors). */
export type LaterWalletId = 'coinbaseWalletSDK' | 'walletConnect'
/** The wallets offered in the dialog beside the browser's own. WalletConnect only when its project id is set. */
export const LATER_WALLETS: ReadonlyArray<{ id: LaterWalletId; name: string }> = [
  { id: 'coinbaseWalletSDK', name: 'Coinbase Wallet' },
  ...(hasValidWc ? [{ id: 'walletConnect' as const, name: 'WalletConnect' }] : []),
]

/**
 * The connector of one of them, loaded now. Coinbase's SDK is told not to load its telemetry script
 * (`preference.telemetry`, @coinbase/wallet-sdk 4.3: "Whether to enable functional telemetry").
 */
export async function laterConnector(id: LaterWalletId): Promise<CreateConnectorFn> {
  const { coinbaseWallet, walletConnect } = await import('wagmi/connectors')
  if (id === 'walletConnect') {
    if (!hasValidWc) throw new Error('WalletConnect is not configured')
    return walletConnect({ projectId: wcProjectId! }) as CreateConnectorFn
  }
  return coinbaseWallet({ appName: 'AgentScore', preference: { options: 'all', telemetry: false } }) as CreateConnectorFn
}

/**
 * Which of the two to load when a page opens: the one this browser is still connected with, and
 * nothing otherwise. `recent` is wagmi's `recentConnectorId` (it is kept after a disconnect, so it is
 * not enough by itself); `store` is what wagmi keeps under `wagmi.store`, whose `state.current` is
 * the live connection, null once the person disconnected.
 */
export function laterWalletToRestore(recent: unknown, store: string | null): LaterWalletId | null {
  const later = LATER_WALLETS.find((w) => w.id === recent)
  if (!later || !store) return null
  try {
    const current = (JSON.parse(store) as { state?: { current?: unknown } } | null)?.state?.current
    return typeof current === 'string' && current ? later.id : null
  } catch {
    return null
  }
}

declare module 'wagmi' {
  interface Register {
    config: typeof config
  }
}
