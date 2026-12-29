/**
 * Etap 17: no third party is told about a visit. With Coinbase's and WalletConnect's connectors in the
 * config, every page asked cca-lite.coinbase.com (and pulse.walletconnect.org, api.web3modal.org when
 * WalletConnect is configured) with no wallet action. Only the browser's own wallet is set up on load;
 * the other two are made when the person picks one, or comes back still connected with one.
 * The harness checks the hosts a page really asks (`outside-hosts`); here, the rules.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { LATER_WALLETS, config, laterWalletToRestore } from '../wagmi'

const wagmi = readFileSync('src/lib/wagmi.ts', 'utf8')
const store = (current: unknown) => JSON.stringify({ state: { current, connections: { __type: 'Map', value: [] } }, version: 2 })

describe('what is set up when a page loads', () => {
  it('only the browser\'s own wallet is in the config', () => {
    expect(config.connectors.map((c) => c.type)).toEqual(['injected'])
    expect(wagmi).toMatch(/connectors: \[injected\(\)\],/)
  })
  it('the other two are made in one place, after a dynamic import, and nowhere at the top of a module', () => {
    expect(wagmi.match(/coinbaseWallet\(/g)).toHaveLength(1)
    expect(wagmi.match(/walletConnect\(/g)).toHaveLength(1)
    const made = wagmi.slice(wagmi.indexOf('export async function laterConnector'))
    expect(made).toMatch(/await import\('wagmi\/connectors'\)/)
    expect(made.indexOf('coinbaseWallet(')).toBeGreaterThan(0)
    expect(made.indexOf('walletConnect(')).toBeGreaterThan(0)
  })
  it('Coinbase\'s SDK is told not to load its telemetry, with the option its own types name', () => {
    expect(wagmi).toMatch(/coinbaseWallet\(\{ appName: 'AgentScore', preference: \{ options: 'all', telemetry: false \} \}\)/)
    // The installed SDK's own declaration of the option (read, not guessed).
    const types = readFileSync('node_modules/@coinbase/wallet-sdk/dist/core/provider/interface.d.ts', 'utf8')
    expect(types).toMatch(/telemetry\?: boolean/)
  })
  it('wagmi does not reconnect every connector on mount: the page does it once, with what is needed', () => {
    const providers = readFileSync('src/app/providers.tsx', 'utf8')
    expect(providers).toMatch(/<WagmiProvider config=\{config\} reconnectOnMount=\{false\}>/)
    expect(providers).toMatch(/laterWalletToRestore\(/)
    expect(providers).toMatch(/let cancelled = false/)
  })
  it('the dialog offers them, and loads one only when it is picked', () => {
    const modal = readFileSync('src/components/wallet/ConnectModal.tsx', 'utf8')
    expect(modal).toMatch(/laterConnector\(id\)\.then\(/)
    expect(modal).toMatch(/LATER_WALLETS\.map\(/)
    expect(LATER_WALLETS.map((w) => w.id)).toContain('coinbaseWalletSDK')
  })
})

describe('coming back still connected', () => {
  it('the wallet this browser is connected with is loaded, and only that one', () => {
    expect(laterWalletToRestore('coinbaseWalletSDK', store('uid-1'))).toBe('coinbaseWalletSDK')
  })
  it('a wallet the person disconnected is not: wagmi keeps its id after a disconnect, the live connection says', () => {
    expect(laterWalletToRestore('coinbaseWalletSDK', store(null))).toBeNull()
    expect(laterWalletToRestore('coinbaseWalletSDK', store(''))).toBeNull()
    expect(laterWalletToRestore('coinbaseWalletSDK', null)).toBeNull()
  })
  it('the browser\'s own wallet, nothing, and what cannot be read load neither', () => {
    for (const recent of ['injected', 'io.metamask', null, undefined, 42, '']) expect(laterWalletToRestore(recent, store('uid-1'))).toBeNull()
    expect(laterWalletToRestore('coinbaseWalletSDK', '{ not json')).toBeNull()
    expect(laterWalletToRestore('coinbaseWalletSDK', 'null')).toBeNull()
  })
  it('WalletConnect is offered and restored only when its project id is set', () => {
    // No id in the tests' environment.
    expect(LATER_WALLETS.some((w) => w.id === 'walletConnect')).toBe(false)
    expect(laterWalletToRestore('walletConnect', store('uid-1'))).toBeNull()
  })
})
