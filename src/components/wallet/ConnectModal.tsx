'use client'

/**
 * The app's wallet-connect modal, owned by one provider so any control can open it — the navbar's
 * Connect Wallet button and every "do this needs a wallet" click (Attest, IntuForge stake). A
 * caller can pass `onConnected` to carry on where the person was once the wallet connects (Etap 5a:
 * Attest → connect → the same agent's attest flow — no lost context). Dismissing drops it.
 *
 * It answers every tap (Etap 17, the first visitor's path): it stays open until the wallet answers; a
 * refusal or an error is one plain sentence in it, with every other way still there; a wallet of this
 * browser is offered only when there is one (lib/wallet-dialog.ts), and with none the first line says
 * so and what to do.
 *
 * It says first that this is a test (Etap 20 A), and a keyboard can use it: hooks/use-dialog-focus.ts.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { motion, AnimatePresence, useIsPresent } from 'framer-motion'
import { Loader2, Wallet, X } from 'lucide-react'
import { useConnect, type Connector, type CreateConnectorFn } from 'wagmi'
import { LATER_WALLETS, laterConnector, type LaterWalletId } from '@/lib/wagmi'
import { isAlreadyConnected, walletRefusal, walletsHere } from '@/lib/wallet-dialog'
import { COST_HREF, WALLET_DIALOG, WHAT_IS_TTRUST } from '@/lib/people-copy'
import { CopyButton } from '@/components/shared/CopyButton'
import { FaucetButton } from '@/components/wallet/FaucetButton'
import { useDialogFocus } from '@/hooks/use-dialog-focus'
import { TESTNET_FAUCET_URL } from '@/lib/intuition-links'

interface ConnectRequest {
  /** Runs once the wallet connected (not on dismiss or a rejected connection). */
  onConnected?: () => void
  /** Why the wallet is needed, shown under the title ("to vouch for Luda"). */
  reason?: string
}

interface ConnectModalApi {
  openConnectModal: (request?: ConnectRequest) => void
}

const ConnectModalContext = createContext<ConnectModalApi | null>(null)

export function ConnectModalProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConnectRequest | null>(null)
  const openConnectModal = useCallback((r: ConnectRequest = {}) => setRequest(r), [])
  const close = useCallback(() => setRequest(null), [])
  const api = useMemo(() => ({ openConnectModal }), [openConnectModal])

  return (
    <ConnectModalContext.Provider value={api}>
      {children}
      <AnimatePresence>
        {request && <WalletModal reason={request.reason} onClose={close} onConnected={() => { close(); request.onConnected?.() }} />}
      </AnimatePresence>
    </ConnectModalContext.Provider>
  )
}

export function useConnectModal(): ConnectModalApi {
  const api = useContext(ConnectModalContext)
  if (!api) throw new Error('useConnectModal needs <ConnectModalProvider> (app/providers.tsx)')
  return api
}

/** What the dialog says under its ways: the wallet it waits for, or why the last one did not connect. */
type Said = { status: 'opening' | 'waiting'; id: string; name: string } | { status: 'refused'; line: string }

/** Is anything at `window.ethereum`? A wallet app's own browser can put it there a moment after the page loads. */
function useHasEthereum(): boolean {
  const read = () => typeof window !== 'undefined' && !!(window as { ethereum?: unknown }).ethereum
  const [has, setHas] = useState(read)
  useEffect(() => {
    const again = () => setHas(read())
    again()
    window.addEventListener('ethereum#initialized', again)
    const timer = setTimeout(again, 1_000)
    return () => { window.removeEventListener('ethereum#initialized', again); clearTimeout(timer) }
  }, [])
  return has
}

function WalletModal({ reason, onClose, onConnected }: { reason?: string; onClose: () => void; onConnected: () => void }) {
  const { connectAsync, connectors } = useConnect()
  const here = walletsHere(connectors, useHasEthereum())
  const [said, setSaid] = useState<Said | null>(null)
  /** Which tap the dialog is waiting on: an answer to an older one changes nothing on it. */
  const turn = useRef(0)
  // Dismissed while a wallet was still asking: its answer opens nothing.
  const open = useRef(true)
  const box = useRef<HTMLDivElement>(null)
  useDialogFocus(box, onClose, useIsPresent())

  useEffect(() => {
    open.current = true
    document.body.style.overflow = 'hidden'
    return () => { open.current = false; document.body.style.overflow = '' }
  }, [])

  const connect = async (connector: Connector | CreateConnectorFn, id: string, name: string, mine: number) => {
    setSaid({ status: 'waiting', id, name })
    try {
      await connectAsync({ connector })
    } catch (err) {
      if (!open.current || (mine !== turn.current && !isAlreadyConnected(err))) return
      if (!isAlreadyConnected(err)) { setSaid({ status: 'refused', line: walletRefusal(err, name) }); return }
    }
    if (open.current) { open.current = false; onConnected() }
  }
  const pick = (connector: Connector, name: string) => { void connect(connector, connector.uid, name, ++turn.current) }
  // Coinbase Wallet and WalletConnect are loaded here, when the person picks one: never on a page load.
  const pickLater = (id: LaterWalletId, name: string) => {
    const mine = ++turn.current
    setSaid({ status: 'opening', id, name })
    void laterConnector(id).then(
      (connector) => { if (open.current && mine === turn.current) void connect(connector, id, name, mine) },
      () => { if (open.current && mine === turn.current) setSaid({ status: 'refused', line: WALLET_DIALOG.notLoaded(name) }) },
    )
  }
  const asking = said && said.status !== 'refused' ? said : null

  // Portal to document.body to escape any containing block (the navbar's backdrop-blur, a modal's transform).
  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
      data-testid="connect-wallet-modal"
      data-state={said?.status ?? (here.length > 0 ? 'choose' : 'no-wallet')}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="glass rounded-xl p-6 w-full max-w-md mx-4 focus:outline-none"
        ref={box}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="connect-wallet-title"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 id="connect-wallet-title" className="text-xl font-semibold">{WALLET_DIALOG.title}</h2>
            {reason && <p className="text-sm text-text-secondary mt-1 [overflow-wrap:anywhere]">{reason}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1 rounded-lg hover:bg-white/10 transition-colors">
            <X className="w-5 h-5 text-white/60" />
          </button>
        </div>
        {/* Before any wallet: this is a test, and what it costs. Both links open beside the page, so what was chosen here stays. */}
        <div className="mb-4" data-testid="connect-testnet">
          <p className="text-sm text-white">{WHAT_IS_TTRUST}</p>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
            <FaucetButton href={TESTNET_FAUCET_URL} small className="h-11" />
            <Link href={COST_HREF} target="_blank" rel="noopener" className="inline-flex min-h-[44px] items-center text-sm text-[#E8B84B] hover:underline" data-testid="connect-cost">{WALLET_DIALOG.cost}</Link>
          </p>
        </div>
        {here.length === 0 && (
          <div className="mb-4" data-testid="connect-no-wallet">
            <p className="text-sm text-white">{WALLET_DIALOG.none(LATER_WALLETS.some((w) => w.id === 'walletConnect'))}</p>
            <p className="mt-3">
              <CopyButton text={typeof window === 'undefined' ? '' : window.location.href} label={WALLET_DIALOG.copy} copied={WALLET_DIALOG.copied} refused={WALLET_DIALOG.copyRefused} testId="connect-copy-address" />
            </p>
          </div>
        )}
        {/* What the last tap led to, over the ways: said out loud too. */}
        <div aria-live="polite">
          {said && (
            <p className="mb-3 rounded-lg border border-[#C8963C]/40 bg-white/[0.04] p-3 text-sm text-white [overflow-wrap:anywhere]" data-testid="connect-said" data-status={said.status}>
              {said.status === 'refused' ? said.line : said.status === 'opening' ? WALLET_DIALOG.opening(said.name) : WALLET_DIALOG.waiting(said.name)}
            </p>
          )}
        </div>
        <div className="space-y-3">
          {here.map(({ connector, name }) => (
            <Way key={connector.uid} name={name} note={name === WALLET_DIALOG.here ? null : WALLET_DIALOG.hereNote} busy={asking?.id === connector.uid} onClick={() => pick(connector, name === WALLET_DIALOG.here ? WALLET_DIALOG.yours : name)} testId="connect-here" />
          ))}
          {LATER_WALLETS.map((wallet) => (
            <Way key={wallet.id} name={wallet.name} note={WALLET_DIALOG.later[wallet.id] ?? null} busy={asking?.id === wallet.id} onClick={() => pickLater(wallet.id, wallet.name)} testId={`connect-later-${wallet.id}`} />
          ))}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  )
}

/** One way to connect. A wallet's own picture is not drawn: a name is enough, and nothing is fetched for it. */
function Way({ name, note, busy, onClick, testId }: { name: string; note: string | null; busy: boolean; onClick: () => void; testId: string }) {
  return (
    <button onClick={onClick} aria-busy={busy} className="w-full glass glass-hover rounded-lg p-4 text-left transition-all flex items-center gap-3" data-testid={testId}>
      <span className="w-10 h-10 flex-shrink-0 rounded-lg bg-gradient-to-br from-[#C8963C] to-[#A87820] flex items-center justify-center">
        {busy ? <Loader2 className="w-5 h-5 text-white motion-safe:animate-spin" aria-hidden /> : <Wallet className="w-5 h-5 text-white" aria-hidden />}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-medium break-words">{name}</span>
        {note && <span className="text-sm text-text-secondary">{note}</span>}
      </span>
    </button>
  )
}
