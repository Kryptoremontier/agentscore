/**
 * Etap 17: no third party is told about a visit. Every host a shot's page asks is kept from before
 * the page loads; a shot that takes no wallet action may ask only the hosts written here: ours, the
 * indexer, and the chain's RPC. (Before Etap 17 every page asked cca-lite.coinbase.com, and with
 * WalletConnect configured pulse.walletconnect.org and api.web3modal.org as well.)
 */
import { expect, type Page } from '@playwright/test'

/** The written list. Anything else a page asks with no wallet action fails the shot. */
export const OUR_HOSTS: readonly string[] = [
  'localhost', '127.0.0.1', // this app (and the harness's own queue)
  'testnet.intuition.sh', // the indexer
  'testnet.rpc.intuition.systems', // the chain's RPC
]

const asked = new WeakMap<Page, Map<string, number>>()

/** Before the page loads: keep the host of every request it makes. */
export function watchHosts(page: Page): void {
  const hosts = new Map<string, number>()
  asked.set(page, hosts)
  page.on('request', (r) => {
    const url = r.url()
    if (!/^(?:https?|wss?):/.test(url)) return
    const host = new URL(url).hostname
    hosts.set(host, (hosts.get(host) ?? 0) + 1)
  })
  page.on('websocket', (ws) => {
    const host = new URL(ws.url()).hostname
    hosts.set(host, (hosts.get(host) ?? 0) + 1)
  })
}

/** Every host this page has asked so far, with how many times. */
export const hostsAsked = (page: Page): Record<string, number> => Object.fromEntries(asked.get(page) ?? [])

/** A page with no wallet action asked only the hosts on the written list. Waits a moment first: a script that phones home does it after the page is drawn. */
export async function onlyOurHosts(page: Page): Promise<void> {
  await page.waitForTimeout(2_500)
  const all = hostsAsked(page)
  expect(Object.keys(all).length, 'the page asked somebody').toBeGreaterThan(0)
  const outside = Object.entries(all).filter(([host]) => !OUR_HOSTS.includes(host)).map(([host, n]) => `${host} x${n}`)
  expect(outside, 'hosts asked with no wallet action that are not ours, the indexer or the chain\'s RPC').toEqual([])
}
