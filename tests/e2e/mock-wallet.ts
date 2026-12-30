/**
 * A wallet for the harness (Etap 9b: the trust dialog's states). Test-side only.
 *
 * An EIP-1193 provider injected into the page: it answers its account and Intuition Testnet's chain
 * id, and refuses every signature or transaction (user rejected, code 4001). No key exists anywhere.
 * The app's own reads go to the real testnet RPC (the fee is read live from the FeeProxy). The
 * harness changes only these answers, inside the app's Multicall3 batches too: the harness account's
 * balance (1 tTRUST), and, when asked, the fee read or any other read by selector (it fails).
 *
 * Etap 9c: `account` presents a real public address instead (read-only — what that wallet holds on
 * chain is read as it is; its balance is not changed). The wallet still signs nothing: no key exists.
 *
 * Etap 9d: `simulateFixedFeeChange` stands in for a fee change, in this browser only: the wallet
 * answers `eth_sendTransaction` with a made-up hash (nothing is signed or sent), the receipt for that
 * hash reads as successful, and the FeeProxy's fixed fee reads as `before` until then, `after` from then on.
 */
import type { Page, Route } from '@playwright/test'
import { parseAbi, decodeFunctionData, decodeFunctionResult, encodeFunctionResult, encodeAbiParameters } from 'viem'

/** Not a real account: no key exists for it. */
export const MOCK_ACCOUNT = '0x00000000000000000000000000000000000a9e57'
const CHAIN_HEX = '0x350b' // 13579
const RPC = 'https://testnet.rpc.intuition.systems/http'
/** depositFixedFee() / depositPercentageFee() on the FeeProxy. */
const FEE_SELECTORS = ['0x02ef36c7', '0x63173be7']

export interface MockWalletOptions {
  feeReadFails?: boolean
  /** A public address to present (read-only). Default: the harness account. */
  account?: string
  /** 4-byte selectors whose eth_call reads fail (e.g. previewRedeem). */
  failSelectors?: string[]
  /** Etap 9d: pretend a setDepositFixedFee went through (see above). */
  simulateFixedFeeChange?: { before: bigint; after: bigint }
  /**
   * 2026-12-30: every send is answered with the made-up hash and reads as gone through (nothing is signed
   * or sent, and the chain holds nothing of it). Only on a shot named `standin-*`: the dialog's last step.
   */
  standInSend?: boolean
  /** Etap 10a: JSON-RPC methods that fail (e.g. `eth_simulateV1`, the trust dialog's two amounts). */
  failMethods?: string[]
  /**
   * Etap 10a: stand-in answers for exact `eth_call`s — lowercase calldata → return data
   * (tests/e2e/early-trust-standin.ts). In this browser only; alone or inside a Multicall3 batch.
   */
  callAnswers?: Record<string, `0x${string}`>
  /**
   * Etap 14h: a stand-in balance (wei) for every `eth_getBalance` of this browser. Only on a shot named `standin-*`.
   * Etap 14j: read from this object on every request, so a test can raise it while the page is open.
   */
  balanceStandIn?: bigint
  /**
   * Etap 14k: the chain id the wallet answers (hex). Default: Intuition Testnet's. Only on a shot named `standin-*`:
   * the wallet still has no key and signs nothing, whichever chain it says it is on.
   */
  chainHex?: string
  /** Etap 17: the wallet announces itself under this name (EIP-6963), as an installed wallet does. Default: it only sits at `window.ethereum`. */
  announce?: string
  /** Etap 17: the first time it is asked to connect it says no (code 4001), after `answerAfterMs`; the next time yes. */
  refuseFirst?: boolean
  /** Etap 17: how long it takes to answer a request to connect. */
  answerAfterMs?: number
}

/** The made-up hash a simulated send answers with — no transaction has it. */
export const SIMULATED_TX_HASH = `0x${'5e'.repeat(32)}`
const FIXED_FEE_SELECTOR = '0x02ef36c7'

export async function installMockWallet(page: Page, opts: MockWalletOptions = {}) {
  const account = (opts.account ?? MOCK_ACCOUNT).toLowerCase()
  const state = { sent: false }
  await page.addInitScript(({ account, chainHex, simulate, hash, announce, refuseFirst, answerAfterMs }) => {
    let refused = false
    // An installed wallet names no account before the person said yes to it; the older mock always does.
    let allowed = !announce
    const listeners: Record<string, Array<(v: unknown) => void>> = {}
    const provider = {
      isMetaMask: false,
      request: async ({ method }: { method: string }) => {
        if (method === 'wallet_requestPermissions') {
          if (answerAfterMs) await new Promise((r) => setTimeout(r, answerAfterMs))
          if (refuseFirst && !refused) { refused = true; throw Object.assign(new Error('User rejected the request.'), { code: 4001 }) }
          allowed = true
        }
        if (simulate && method === 'eth_sendTransaction') return hash // nothing signed, nothing sent
        switch (method) {
          case 'eth_requestAccounts': return [account]
          case 'eth_accounts': return allowed ? [account] : []
          case 'eth_chainId': return chainHex
          case 'net_version': return String(parseInt(chainHex, 16))
          case 'wallet_switchEthereumChain':
          case 'wallet_addEthereumChain': return null
          case 'wallet_getPermissions':
          case 'wallet_requestPermissions': return [{ parentCapability: 'eth_accounts' }]
          default: throw Object.assign(new Error('The harness wallet signs nothing.'), { code: 4001 })
        }
      },
      on: (e: string, f: (v: unknown) => void) => { (listeners[e] ??= []).push(f) },
      removeListener: (e: string, f: (v: unknown) => void) => { listeners[e] = (listeners[e] ?? []).filter((g) => g !== f) },
    }
    Object.defineProperty(window, 'ethereum', { value: provider, configurable: true })
    if (announce) {
      const detail = Object.freeze({ info: Object.freeze({ uuid: '0a9e5700-0000-4000-8000-000000000000', name: announce, icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>', rdns: 'app.agentscore.harness' }), provider })
      const say = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }))
      window.addEventListener('eip6963:requestProvider', say)
      say()
    }
  }, { account, chainHex: opts.chainHex ?? CHAIN_HEX, simulate: opts.simulateFixedFeeChange !== undefined || !!opts.standInSend, hash: SIMULATED_TX_HASH, announce: opts.announce, refuseFirst: opts.refuseFirst ?? false, answerAfterMs: opts.answerAfterMs ?? 0 })

  await page.route(RPC, async (route: Route) => {
    const body = route.request().postDataJSON() as RpcCall | RpcCall[]
    if (opts.simulateFixedFeeChange !== undefined || opts.standInSend) {
      const calls = Array.isArray(body) ? body : [body]
      if (calls.some((c) => c.method === 'eth_getTransactionReceipt' && String(c.params?.[0]).toLowerCase() === SIMULATED_TX_HASH)) {
        state.sent = true
        const answers = calls.map((c) => ({ jsonrpc: '2.0', id: c.id, result: simulatedReceipt(account) }))
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify(Array.isArray(body) ? answers : answers[0]) })
      }
    }
    if (opts.failMethods?.length) {
      const calls = Array.isArray(body) ? body : [body]
      if (calls.some((c) => opts.failMethods!.includes(c.method))) {
        // The batch's other calls stay real; only the named methods fail.
        const real = calls.every((c) => opts.failMethods!.includes(c.method)) ? [] : (await (await route.fetch()).json()) as RpcAnswer | RpcAnswer[]
        const realOf = (id: number) => (Array.isArray(real) ? real : [real]).find((x) => x.id === id)
        const answers = calls.map((c) => opts.failMethods!.includes(c.method)
          ? { jsonrpc: '2.0', id: c.id, error: { code: -32603, message: 'harness: this read fails' } }
          : realOf(c.id) ?? { jsonrpc: '2.0', id: c.id, error: { code: -32603, message: 'harness: no answer' } })
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify(Array.isArray(body) ? answers : answers[0]) })
      }
    }
    const sim = opts.simulateFixedFeeChange
    const patchOpts = { ...opts, fixedFeeNow: sim ? (state.sent ? sim.after : sim.before) : undefined }
    if (!needsPatch(body, patchOpts)) return route.continue()
    // The real answer first (the batch's other reads stay real), then only our entries changed.
    // Etap 14j: a dialog that is short of tTRUST reads the balance again every few seconds, so a read can be in
    // flight when the shot is taken and its page closed. That one request has nobody left to answer: not a failure.
    try {
      const real = await route.fetch()
      const answer = (await real.json()) as RpcAnswer | RpcAnswer[]
      const patched = Array.isArray(body)
        ? body.map((c) => patch(c, (answer as RpcAnswer[]).find((x) => x.id === c.id), patchOpts))
        : patch(body, answer as RpcAnswer, patchOpts)
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(patched) })
    } catch (err) {
      if (!/has been closed/.test(String((err as Error)?.message ?? err))) throw err
    }
  })
}

interface RpcCall { id: number; method: string; params?: unknown[] }
interface RpcAnswer { id: number; result?: string; error?: unknown; jsonrpc?: string }

const AGGREGATE3 = parseAbi(['function aggregate3((address target, bool allowFailure, bytes callData)[] calls) payable returns ((bool success, bytes returnData)[] returnData)'])
export const GET_ETH_BALANCE = '0x4d2301cc' // Multicall3 getEthBalance(address)
const ONE_TTRUST = 10n ** 18n

type PatchOptions = MockWalletOptions & { fixedFeeNow?: bigint }

/** A successful receipt for the simulated send (viem formats it like a real one). */
function simulatedReceipt(from: string) {
  return {
    transactionHash: SIMULATED_TX_HASH, transactionIndex: '0x0', blockHash: `0x${'11'.repeat(32)}`, blockNumber: '0x1',
    from, to: '0x2f76ef07df7b3904c1350e24ad192e507fd4ec41', cumulativeGasUsed: '0x7a12', gasUsed: '0x7a12', effectiveGasPrice: '0x1',
    contractAddress: null, logs: [], logsBloom: `0x${'00'.repeat(256)}`, status: '0x1', type: '0x2',
  }
}

/** The selectors whose reads fail under these options. */
const failing = (opts: MockWalletOptions) => [...(opts.feeReadFails ? FEE_SELECTORS : []), ...(opts.failSelectors ?? [])].map((s) => s.toLowerCase())

/** Does this request read the harness account's balance, or something that should fail? */
function needsPatch(body: RpcCall | RpcCall[], opts: PatchOptions): boolean {
  const text = JSON.stringify(body).toLowerCase()
  return text.includes(MOCK_ACCOUNT.slice(2)) || failing(opts).some((s) => text.includes(s.slice(2)))
    || (opts.fixedFeeNow !== undefined && text.includes(FIXED_FEE_SELECTOR.slice(2)))
    || Object.keys(opts.callAnswers ?? {}).some((data) => text.includes(data.slice(2)))
    || (opts.balanceStandIn !== undefined && (text.includes('eth_getbalance') || text.includes(GET_ETH_BALANCE.slice(2))))
}

function patch(call: RpcCall, answer: RpcAnswer | undefined, opts: PatchOptions): RpcAnswer {
  if (!answer) return { jsonrpc: '2.0', id: call.id, error: { code: -32603, message: 'harness: no answer' } }
  const p0 = (call.params?.[0] ?? {}) as { to?: string; data?: `0x${string}` }
  if (call.method === 'eth_getBalance' && opts.balanceStandIn !== undefined) return { ...answer, result: '0x' + opts.balanceStandIn.toString(16) }
  if (call.method === 'eth_getBalance' && String(call.params?.[0]).toLowerCase() === MOCK_ACCOUNT) {
    return { ...answer, result: '0x' + ONE_TTRUST.toString(16) }
  }
  // A stand-in answer for this exact call (the real one may well revert: nothing is there on chain).
  const standIn = call.method === 'eth_call' && p0.data ? opts.callAnswers?.[p0.data.toLowerCase()] : undefined
  if (standIn) return { jsonrpc: '2.0', id: call.id, result: standIn }
  if (call.method !== 'eth_call' || !p0.data || answer.result === undefined) return answer
  const fails = (data: string) => failing(opts).some((s) => data.toLowerCase().startsWith(s))
  if (fails(p0.data)) return { jsonrpc: '2.0', id: call.id, error: { code: -32603, message: 'harness: this read fails' } }
  const feeNow = opts.fixedFeeNow
  if (feeNow !== undefined && p0.data.toLowerCase().startsWith(FIXED_FEE_SELECTOR)) return { ...answer, result: encodeAbiParameters([{ type: 'uint256' }], [feeNow]) }
  if (!p0.data.startsWith('0x82ad56cb')) return answer
  // A Multicall3 batch: change only our entries.
  const { args } = decodeFunctionData({ abi: AGGREGATE3, data: p0.data })
  const results = [...decodeFunctionResult({ abi: AGGREGATE3, functionName: 'aggregate3', data: answer.result as `0x${string}` })]
  args[0].forEach((c, i) => {
    const data = c.callData.toLowerCase()
    if (data.startsWith(GET_ETH_BALANCE) && fails(data)) {
      // Etap 14j: the balance read itself fails when its selector is asked to (the dialog then offers no signature).
      results[i] = { success: false, returnData: '0x' }
    } else if (data.startsWith(GET_ETH_BALANCE) && opts.balanceStandIn !== undefined) {
      results[i] = { success: true, returnData: encodeAbiParameters([{ type: 'uint256' }], [opts.balanceStandIn]) }
    } else if (data.startsWith(GET_ETH_BALANCE) && data.endsWith(MOCK_ACCOUNT.slice(2))) {
      results[i] = { success: true, returnData: encodeAbiParameters([{ type: 'uint256' }], [ONE_TTRUST]) }
    } else if (opts.callAnswers?.[data]) {
      results[i] = { success: true, returnData: opts.callAnswers[data] }
    } else if (fails(data)) {
      results[i] = { success: false, returnData: '0x' }
    } else if (feeNow !== undefined && data.startsWith(FIXED_FEE_SELECTOR)) {
      results[i] = { success: true, returnData: encodeAbiParameters([{ type: 'uint256' }], [feeNow]) }
    }
  })
  return { ...answer, result: encodeFunctionResult({ abi: AGGREGATE3, functionName: 'aggregate3', result: results }) }
}
