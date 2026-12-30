/** The wallet dialog answers every tap (Etap 17): what it offers in this browser, and what it says when a wallet does not connect. */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { ConnectorAlreadyConnectedError, ProviderNotFoundError } from 'wagmi'
import { ResourceUnavailableRpcError, UserRejectedRequestError } from 'viem'
import { isAlreadyConnected, walletRefusal, walletsHere } from '../wallet-dialog'
import { WALLET_DIALOG } from '../people-copy'

const plain = { id: 'injected', name: 'Injected', type: 'injected' }
const rabby = { id: 'io.rabby', name: 'Rabby Wallet', type: 'injected' }
const coinbase = { id: 'coinbaseWalletSDK', name: 'Coinbase Wallet', type: 'coinbaseWallet' }

describe('the wallets of this browser', () => {
  it('no wallet here: none is offered, and no screen says "Injected"', () => {
    expect(walletsHere([plain], false)).toEqual([])
    expect(readFileSync('src/components/wallet/ConnectModal.tsx', 'utf8')).not.toMatch(/['">]Injected/)
  })
  it('a wallet that announces itself stands under its own name, and the plain one is left out', () => {
    expect(walletsHere([plain, rabby, coinbase], true)).toEqual([{ connector: rabby, name: 'Rabby Wallet' }])
    expect(walletsHere([plain, rabby], false).map((w) => w.name)).toEqual(['Rabby Wallet'])
  })
  it('one that gives no name is "Wallet in this browser"', () => {
    expect(walletsHere([plain], true)).toEqual([{ connector: plain, name: 'Wallet in this browser' }])
    expect(walletsHere([{ ...rabby, name: '  ' }], true)[0].name).toBe('Wallet in this browser')
  })
})

describe('one plain sentence', () => {
  const cause = new Error('MetaMask: inpage.js 0x -32000 user_rejected')
  it('for each way a wallet can fail, named, with a way on, and none of the error\'s own words', () => {
    const said = [
      walletRefusal(new UserRejectedRequestError(cause), 'Rabby Wallet'),
      walletRefusal(Object.assign(new Error('x'), { code: 4001 }), 'Rabby Wallet'),
      walletRefusal(new ResourceUnavailableRpcError(cause), 'Rabby Wallet'),
      walletRefusal(new ProviderNotFoundError(), 'Rabby Wallet'),
      walletRefusal(cause, 'Rabby Wallet'),
      walletRefusal(undefined, 'Rabby Wallet'),
    ]
    expect(said).toEqual([
      WALLET_DIALOG.refused('Rabby Wallet'), WALLET_DIALOG.refused('Rabby Wallet'), WALLET_DIALOG.busy('Rabby Wallet'),
      WALLET_DIALOG.gone('Rabby Wallet'), WALLET_DIALOG.failed('Rabby Wallet'), WALLET_DIALOG.failed('Rabby Wallet'),
    ])
    expect(said.join(' ')).not.toMatch(/inpage|-32000|0x/)
  })
  it('a wallet with no name of its own is "your wallet"', () => {
    expect(WALLET_DIALOG.refused(WALLET_DIALOG.yours)).toBe('Your wallet was told no, so nothing is connected. Try again, or pick another way.')
    expect(WALLET_DIALOG.waiting(WALLET_DIALOG.yours)).toBe('Waiting for your wallet. Say yes there, or pick another way.')
    expect(WALLET_DIALOG.refused('imToken')).toMatch(/^imToken /)
  })
  it('already connected with it is not a refusal: the person goes on', () => {
    expect(isAlreadyConnected(new ConnectorAlreadyConnectedError())).toBe(true)
    expect(isAlreadyConnected(new UserRejectedRequestError(cause))).toBe(false)
  })
  it('with no wallet: what to do, and WalletConnect only when it is offered', () => {
    expect(WALLET_DIALOG.none(true)).toBe('No wallet in this browser. On a phone, open this page inside your wallet’s own browser, or use WalletConnect.')
    expect(WALLET_DIALOG.none(false)).not.toMatch(/WalletConnect/)
  })
})
