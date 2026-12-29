'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { WagmiProvider } from 'wagmi'
import { reconnect } from 'wagmi/actions'
import { useEffect, useState, type ReactNode } from 'react'
import { config, laterConnector, laterWalletToRestore } from '@/lib/wagmi'
import { ConnectModalProvider } from '@/components/wallet/ConnectModal'
import { NoticeProvider } from '@/components/shared/NoticeProvider'

/**
 * Reconnects once when the app opens (wagmi's own `reconnectOnMount` is off): the browser's wallet
 * as before, and Coinbase Wallet or WalletConnect only when this browser is still connected with it.
 * Nobody else's server hears about a visit with no wallet action (Etap 17).
 */
function ReconnectOnce() {
  useEffect(() => {
    let cancelled = false
    void (async () => {
      let extra: Awaited<ReturnType<typeof laterConnector>>[] = []
      try {
        const id = laterWalletToRestore(await config.storage?.getItem('recentConnectorId'), window.localStorage.getItem('wagmi.store'))
        if (id) extra = [await laterConnector(id)]
      } catch { /* storage refused, or the wallet's code did not load: the browser's wallet is still tried */ }
      if (!cancelled) await reconnect(config, { connectors: [...config.connectors, ...extra] }).catch(() => {})
    })()
    return () => { cancelled = true }
  }, [])
  return null
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () => new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 60 * 1000,
          refetchOnWindowFocus: false,
        },
      },
    })
  )

  return (
    <WagmiProvider config={config} reconnectOnMount={false}>
      <ReconnectOnce />
      <QueryClientProvider client={queryClient}>
        <NoticeProvider>
          <ConnectModalProvider>
            {children}
          </ConnectModalProvider>
        </NoticeProvider>
      </QueryClientProvider>
    </WagmiProvider>
  )
}