/**
 * The wallet dialog's rules (Etap 17, the first visitor's path): which wallets of this browser are offered,
 * and the one plain sentence for a wallet that did not connect. Pure: the dialog is components/wallet/ConnectModal.tsx.
 *
 * A dialog that offers "Injected" to a browser with no wallet, and closes when it is tapped, is a dead end.
 */

import { WALLET_DIALOG } from './people-copy'

/** What the rules read of a wagmi connector. */
export interface ConnectorLike { id: string; name: string; type: string; icon?: string }

/** wagmi's id of the connector that takes whatever sits at `window.ethereum`. */
export const PLAIN_INJECTED_ID = 'injected'

/**
 * The wallets in this browser, each under its own name when it gives one (EIP-6963: wagmi adds a connector for
 * every wallet that announces itself). The plain one, "Wallet in this browser", stands in only when none did and
 * something sits at `window.ethereum`. Empty = no wallet here: nothing is offered that could not answer.
 */
export function walletsHere<C extends ConnectorLike>(connectors: readonly C[], hasEthereum: boolean): Array<{ connector: C; name: string }> {
  const injected = connectors.filter((c) => c.type === 'injected')
  const named = injected.filter((c) => c.id !== PLAIN_INJECTED_ID)
  if (named.length > 0) return named.map((connector) => ({ connector, name: connector.name.trim() || WALLET_DIALOG.here }))
  return hasEthereum ? injected.map((connector) => ({ connector, name: WALLET_DIALOG.here })) : []
}

/** Every error in a chain of causes: viem and wagmi wrap what the wallet said. */
function chainOf(err: unknown): Array<{ name?: unknown; code?: unknown; message?: unknown }> {
  const found: Array<{ name?: unknown; code?: unknown; message?: unknown }> = []
  let at: unknown = err
  while (at && typeof at === 'object' && found.length < 6) { found.push(at); at = (at as { cause?: unknown }).cause }
  return found
}

/** Already connected with this very wallet: there is nothing to refuse, the person goes on. */
export const isAlreadyConnected = (err: unknown): boolean => chainOf(err).some((e) => e.name === 'ConnectorAlreadyConnectedError')

/** One plain sentence for a wallet that did not connect. The error's own words are never printed: they are for developers. */
export function walletRefusal(err: unknown, name: string): string {
  const chain = chainOf(err)
  const has = (code: number, errName: string) => chain.some((e) => e.code === code || e.name === errName)
  if (has(4001, 'UserRejectedRequestError')) return WALLET_DIALOG.refused(name)
  if (has(-32002, 'ResourceUnavailableRpcError')) return WALLET_DIALOG.busy(name)
  if (chain.some((e) => e.name === 'ProviderNotFoundError')) return WALLET_DIALOG.gone(name)
  return WALLET_DIALOG.failed(name)
}
