/**
 * Etap 12c — /admin/setup: what is configured on this deployment, read live. Each state of each
 * line; a check that failed is "couldn't check", never "ok"; no secret value reaches the client.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import {
  PINGER_URLS, PINGER_INTERVAL, PINGER_STALE_SECONDS, PIN_VARIABLES, SETUP_COPY,
  ageWords, pingerLine, upstashLine, pinningLine, walletConnectLine, githubLine, pinTestLine, setupAnswerOf,
  contractLine, contractSeenOf, tTrustOfWei, CONTRACT_SEEN_KEY,
  type PinTestError, type SetupAnswer,
} from '../admin-setup'
import { readSetup, testPinning } from '../admin-setup-data'
import { LIMIT_ASKED_OF, readGithubLimit } from '../admin-setup-github'
import { pinItemDocument } from '../item-pin'
import { SEED_ENTRIES } from '../seed-items'

const ROOT = path.join(__dirname, '..', '..', '..')
const SRC = path.join(ROOT, 'src')
const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8')

const answer = (over: Partial<SetupAnswer> = {}): SetupAnswer => ({
  pinger: { status: 'read', ageSeconds: 240, readAt: '2026-12-12T20:00:00.000Z' },
  upstash: { status: 'connected' },
  pinning: { set: ['PINATA_JWT'] },
  walletConnect: { set: true },
  checkedAt: '2026-12-12T20:04:00.000Z',
  ...over,
})
const fresh = (ageSeconds: number) => async () => ({ dataAgeSeconds: ageSeconds, dataReadAt: '2026-12-12T20:00:00.000Z', complete: true })
const pong = () => async () => 'PONG'
// Etap 14g: the contract's settings as testnet answered them on 2026-12-16. Every readSetup of this
// file reads these (the module that asks the chain is mocked: no test goes to the network).
const MINIMUMS = { minDepositWei: 10n ** 16n, atomCostWei: 100_000_000_001_000_000n, tripleCostWei: 100_000_000_002_000_000n, readAt: Date.parse('2026-12-16T08:02:47.000Z') }
const CONTRACT_READ = { status: 'read', minDepositWei: '10000000000000000', atomCostWei: '100000000001000000', tripleCostWei: '100000000002000000', readAt: '2026-12-16T08:02:47.000Z' } as const
const { contractMinimumsNow } = vi.hoisted(() => ({ contractMinimumsNow: vi.fn() }))
vi.mock('../admin-setup-contract', () => ({ contractMinimumsNow, SETUP_CONTRACT_TIMEOUT_MS: 50 }))
// Etap 16, run 1c: the headers of an ordinary answer of GitHub's. No test asks GitHub.
const github = vi.fn<typeof fetch>()
const LEFT = (limit: number | string, remaining: number | string, status = 200) => new Response('{}', { status, headers: { 'x-ratelimit-limit': `${limit}`, 'x-ratelimit-remaining': `${remaining}`, 'x-ratelimit-reset': '1798401503' } })
beforeEach(() => { github.mockReset().mockImplementation(async () => LEFT(5000, 4987)); vi.stubGlobal('fetch', github) })
afterEach(() => vi.unstubAllGlobals())
beforeEach(() => { contractMinimumsNow.mockReset().mockResolvedValue(MINIMUMS) })

/** Marked values: none of them may be in anything that goes to the browser. */
const SECRETS = {
  ITEM_PIN_SPONSOR_URL: 'https://sponsor.SECRET-SPONSOR.example/base',
  INTUITION_PIN_API_KEY: 'SECRET-INTUITION-KEY',
  INTUITION_PIN_API_URL: 'https://pin.SECRET-URL.example/graphql',
  INTUITION_PIN_API_KEY_HEADER: 'x-SECRET-HEADER',
  PINATA_JWT: 'SECRET-PINATA-JWT',
  KV_REST_API_URL: 'https://SECRET-KV.upstash.io',
  KV_REST_API_TOKEN: 'SECRET-KV-TOKEN',
  UPSTASH_REDIS_REST_URL: 'https://SECRET-UPSTASH.upstash.io',
  UPSTASH_REDIS_REST_TOKEN: 'SECRET-UPSTASH-TOKEN',
  GITHUB_TOKEN: 'SECRET-GITHUB-TOKEN',
  NEXT_PUBLIC_WC_PROJECT_ID: 'SECRET-WC-PROJECT-ID',
}
const noSecretIn = (value: unknown) => {
  const text = JSON.stringify(value)
  expect(text).not.toMatch(/SECRET/)
  for (const v of Object.values(SECRETS)) expect(text).not.toContain(v)
}

describe('the outside pinger', () => {
  it('prints the age of the /api/v1/stats data', () => {
    const line = pingerLine(answer())
    expect(line).toMatchObject({ tone: 'ok', showPingerSetup: false })
    expect(line.detail).toBe('The /api/v1/stats data is 4 minutes old (read 2026-12-12T20:00:00.000Z).')
  })
  it('over 15 minutes: "No pinger seems to be running", with the two URLs and the interval', () => {
    expect(PINGER_STALE_SECONDS).toBe(900)
    expect(pingerLine(answer({ pinger: { status: 'read', ageSeconds: 900, readAt: 'x' } })).tone).toBe('ok')
    const stale = pingerLine(answer({ pinger: { status: 'read', ageSeconds: 901, readAt: 'x' } }))
    expect(stale).toMatchObject({ tone: 'warn', state: 'No pinger seems to be running', showPingerSetup: true })
    expect(pingerLine(answer({ pinger: { status: 'read', ageSeconds: 28_881, readAt: 'x' } })).detail).toContain('8 hours 1 minute old')
  })
  it('the URLs and the interval are the ones in docs/OPS.md', () => {
    const ops = readFileSync(path.join(ROOT, 'docs', 'OPS.md'), 'utf8')
    expect(PINGER_URLS).toHaveLength(2)
    for (const url of PINGER_URLS) expect(ops).toContain(`\`${url}\` | ${PINGER_INTERVAL} | GET`)
    const client = code('components/admin/SetupAdminClient.tsx')
    expect(client).toMatch(/PINGER_URLS\.map/)
    expect(client).toMatch(/\{PINGER_INTERVAL\}/)
  })
  it('an age that could not be read is "couldn\'t check", never fresh', () => {
    for (const a of [answer({ pinger: { status: 'unread' } }), null, answer({ pinger: { status: 'read', ageSeconds: Number.NaN, readAt: 'x' } })]) {
      expect(pingerLine(a)).toMatchObject({ tone: 'unknown', state: "couldn't check", showPingerSetup: false })
    }
  })
  it('ageWords', () => {
    expect([0, 59, 60, 119, 3600, 3660, 7320].map(ageWords)).toEqual(['under a minute', 'under a minute', '1 minute', '1 minute', '1 hour', '1 hour 1 minute', '2 hours 2 minutes'])
  })
})

describe('Upstash', () => {
  it('connected', () => {
    expect(upstashLine(answer())).toMatchObject({ tone: 'ok', state: 'connected', showSteps: false })
  })
  it('not connected: the snapshot is off, gateCalls7d is null, and the steps of .env.example', () => {
    const line = upstashLine(answer({ upstash: { status: 'not-connected' } }))
    expect(line).toMatchObject({ tone: 'warn', state: 'not connected', detail: 'The snapshot is off and gateCalls7d is null.', showSteps: true })
    const env = readFileSync(path.join(ROOT, '.env.example'), 'utf8')
    const steps = SETUP_COPY.upstashSteps.join(' ')
    for (const word of ['Vercel Marketplace', 'Storage → Upstash → Redis', 'free plan', 'KV_REST_API_URL', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']) {
      expect(env, word).toContain(word)
      expect(steps, word).toContain(word)
    }
  })
  it('configured and not answering is "couldn\'t check", never connected and never "not connected"', () => {
    expect(upstashLine(answer({ upstash: { status: 'unread' } }))).toMatchObject({ tone: 'unknown', state: "couldn't check", showSteps: false })
    expect(upstashLine(null)).toMatchObject({ tone: 'unknown', state: "couldn't check", showSteps: false })
  })
})

describe('pinning', () => {
  it('names the variable that is set, and only its name', () => {
    for (const name of PIN_VARIABLES) expect(pinningLine(answer({ pinning: { set: [name] } }))).toMatchObject({ tone: 'ok', state: `set: ${name}` })
    expect(pinningLine(answer({ pinning: { set: ['ITEM_PIN_SPONSOR_URL', 'PINATA_JWT'] } })).state).toBe('set: ITEM_PIN_SPONSOR_URL, PINATA_JWT')
    // anything that is not one of the three names is not printed
    expect(pinningLine(answer({ pinning: { set: ['SECRET-VALUE' as never] } })).state).toBe('none set')
  })
  it('none: "New items cannot be created. Items with an atom work."', () => {
    expect(pinningLine(answer({ pinning: { set: [] } }))).toEqual({ tone: 'warn', state: 'none set', detail: 'New items cannot be created. Items with an atom work.' })
  })
  it('unread is "couldn\'t check"', () => {
    expect(pinningLine(null)).toMatchObject({ tone: 'unknown', state: "couldn't check" })
  })
})

describe('WalletConnect project id', () => {
  it('set, not set, unread', () => {
    expect(walletConnectLine(answer())).toMatchObject({ tone: 'ok', state: 'set' })
    expect(walletConnectLine(answer({ walletConnect: { set: false } }))).toMatchObject({ tone: 'warn', state: 'not set' })
    expect(walletConnectLine(null)).toMatchObject({ tone: 'unknown', state: "couldn't check" })
  })
})

describe('the GitHub token (Etap 16, run 1c)', () => {
  const env = { GITHUB_TOKEN: SECRETS.GITHUB_TOKEN }
  it('set: how many requests are left, asked of api.github.com alone', async () => {
    const got = await readGithubLimit(env)
    expect(githubLine(answer({ github: got }))).toEqual({ tone: 'ok', state: 'set', detail: '4,987 of 5,000 requests left until 2026-12-27T19:58:23.000Z.' })
    expect(github.mock.calls.map(([url, init]) => [url, (init!.headers as Record<string, string>).authorization, init!.redirect])).toEqual([[LIMIT_ASKED_OF, `Bearer ${SECRETS.GITHUB_TOKEN}`, 'manual']])
    noSecretIn(got)
  })
  it('the number is the one that decides: the headers of a counted request, never /rate_limit, whose count is behind', async () => {
    expect(new URL(LIMIT_ASKED_OF)).toMatchObject({ host: 'api.github.com', pathname: '/repos/Kryptoremontier/agentscore' })
    // A refusal carries them too.
    github.mockResolvedValueOnce(LEFT(60, 0, 403))
    expect(await readGithubLimit({})).toMatchObject({ set: false, limit: { status: 'read', limit: 60, remaining: 0 } })
  })
  it('not set: what the shared limit has left, and what to do', async () => {
    github.mockResolvedValueOnce(LEFT(60, 0))
    const line = githubLine(answer({ github: await readGithubLimit({}) }))
    expect(line).toMatchObject({ tone: 'warn', state: 'not set' })
    expect(line.detail).toMatch(/^0 of 60 requests left until .+ Set GITHUB_TOKEN \(no scopes\) in Vercel/)
    expect((github.mock.calls[0][1]!.headers as Record<string, string>).authorization).toBeUndefined()
  })
  it('none left is a warning; a token GitHub does not know is said', async () => {
    github.mockResolvedValueOnce(LEFT(5000, 0))
    expect(githubLine(answer({ github: await readGithubLimit(env) })).tone).toBe('warn')
    github.mockResolvedValueOnce(new Response('{"message":"Bad credentials"}', { status: 401 }))
    const refused = await readGithubLimit(env)
    expect(refused).toEqual({ set: true, limit: { status: 'refused' } })
    expect(githubLine(answer({ github: refused }))).toMatchObject({ tone: 'warn', state: 'set, and refused' })
  })
  it('a number that was not read is never a number, and never "ok"', async () => {
    for (const bad of [async () => { throw new Error(SECRETS.GITHUB_TOKEN) }, async () => new Response('{}'), async () => new Response('', { status: 500 }), async () => LEFT(5000, 'many'), async () => LEFT(5000, '-1')]) {
      github.mockImplementationOnce(bad)
      const got = await readGithubLimit(env)
      expect(got).toEqual({ set: true, limit: { status: 'unread' } })
      expect(githubLine(answer({ github: got }))).toEqual({ tone: 'unknown', state: 'set', detail: 'Couldn’t check how many requests are left.' })
    }
    expect(githubLine(null)).toMatchObject({ tone: 'unknown', state: "couldn't check" })
    expect(githubLine(answer())).toMatchObject({ tone: 'unknown', state: "couldn't check" })
  })
})

describe('the answer as the browser reads it', () => {
  it('anything but our own complete answer is null: every line is then "couldn\'t check"', () => {
    expect(setupAnswerOf({ success: true, data: answer() })).toEqual(answer())
    for (const body of [null, 'x', {}, { success: false, error: 'could_not_check' }, { success: true }, { success: true, data: { pinger: { status: 'read' } } }, { success: false, data: answer() }]) {
      expect(setupAnswerOf(body)).toBeNull()
    }
    const client = code('components/admin/SetupAdminClient.tsx')
    expect(client).toMatch(/\.catch\(\(\) => \{ if \(!cancelled\) setRead\(\{ status: 'done', answer: null \}\) \}\)/)
    const lines = [pingerLine(null), upstashLine(null), pinningLine(null), walletConnectLine(null)]
    expect(lines.map((l) => l.state)).toEqual(Array(4).fill("couldn't check"))
    expect(lines.some((l) => l.tone === 'ok')).toBe(false)
  })
})

describe('readSetup (server)', () => {
  it('everything configured', async () => {
    const got = await readSetup({ env: SECRETS, statsFreshness: fresh(240), upstash: pong, now: () => Date.parse('2026-12-12T20:04:00Z') })
    expect(got).toEqual({
      pinger: { status: 'read', ageSeconds: 240, readAt: '2026-12-12T20:00:00.000Z' },
      upstash: { status: 'connected' },
      pinning: { set: ['ITEM_PIN_SPONSOR_URL', 'INTUITION_PIN_API_KEY', 'PINATA_JWT'] },
      walletConnect: { set: true },
      github: { set: true, limit: { status: 'read', limit: 5000, remaining: 4987, resetsAt: '2026-12-27T19:58:23.000Z' } },
      contract: CONTRACT_READ,
      // Etap 14h: the store answered and held nothing, so these values became the first seen (the mock keeps nothing).
      contractSeen: { status: 'read', seen: null },
      checkedAt: '2026-12-12T20:04:00.000Z',
    })
  })
  it('Etap 14g: the contract read failed, timed out or answered something else → unread; the other lines still answer', async () => {
    for (const bad of [async () => { throw new Error('rpc down') }, () => new Promise<never>(() => {}), async () => ({ minDepositWei: 1, atomCostWei: 2n, tripleCostWei: 3n, readAt: 0 }) as never]) {
      const got = await readSetup({ env: {}, statsFreshness: fresh(1), upstash: pong, contractMinimums: bad })
      expect(got.contract).toEqual({ status: 'unread' })
      expect(got.upstash).toEqual({ status: 'connected' })
      expect(contractLine(got, null)).toMatchObject({ tone: 'unknown', state: "couldn't check", values: [], changes: [], seenNow: null })
    }
  })
  it('nothing configured', async () => {
    const got = await readSetup({ env: {}, statsFreshness: fresh(5000), upstash: () => null })
    expect(got).toMatchObject({ pinger: { status: 'read', ageSeconds: 5000 }, upstash: { status: 'not-connected' }, pinning: { set: [] }, walletConnect: { set: false } })
  })
  it('the placeholder of .env.example is not a project id', async () => {
    for (const id of ['your_walletconnect_project_id', 'demo_project_id', '']) {
      expect((await readSetup({ env: { NEXT_PUBLIC_WC_PROJECT_ID: id }, statsFreshness: fresh(1), upstash: () => null })).walletConnect.set).toBe(false)
    }
    expect(code('lib/wagmi.ts')).toMatch(/PLACEHOLDER_IDS = \['your_walletconnect_project_id', 'demo_project_id'\]/)
  })
  it('a stats read that fails is unread; the other lines still answer', async () => {
    const got = await readSetup({ env: {}, statsFreshness: async () => { throw new Error('indexer') }, upstash: pong })
    expect(got.pinger).toEqual({ status: 'unread' })
    expect(got.upstash).toEqual({ status: 'connected' })
  })
  it('a store that throws, or answers anything but PONG, is unread: never connected', async () => {
    const throws = await readSetup({ env: {}, statsFreshness: fresh(1), upstash: () => async () => { throw new Error('HTTP 401') } })
    expect(throws.upstash).toEqual({ status: 'unread' })
    const odd = await readSetup({ env: {}, statsFreshness: fresh(1), upstash: () => async () => null })
    expect(odd.upstash).toEqual({ status: 'unread' })
  })
  it('asks the store one PING; the only key it touches is the contract\'s last values seen, written once when nothing is there', async () => {
    const kept = new Map<string, string>()
    const command = vi.fn(async (c: (string | number)[]) => {
      if (c[0] === 'PING') return 'PONG'
      if (c[0] === 'GET') return kept.get(String(c[1])) ?? null
      if (c[0] === 'SET') { if (c[3] === 'NX' && kept.has(String(c[1]))) return null; kept.set(String(c[1]), String(c[2])); return 'OK' }
      throw new Error(`unexpected ${c[0]}`)
    })
    const first = await readSetup({ env: {}, statsFreshness: fresh(1), upstash: () => command, now: () => Date.parse('2026-12-16T10:00:00Z') })
    expect(command.mock.calls.map((c) => c[0][0])).toEqual(['PING', 'GET', 'SET', 'GET'])
    expect(command.mock.calls.filter((c) => c[0][0] !== 'PING').every((c) => c[0][1] === 'agentscore:setup:contract-minimums-seen:testnet')).toBe(true)
    expect(command.mock.calls[2][0][3]).toBe('NX')
    expect(first.contractSeen).toEqual({ status: 'read', seen: { minDepositWei: CONTRACT_READ.minDepositWei, atomCostWei: CONTRACT_READ.atomCostWei, tripleCostWei: CONTRACT_READ.tripleCostWei, seenAt: '2026-12-16T10:00:00.000Z' } })
    // A second read finds them and writes nothing.
    command.mockClear()
    const second = await readSetup({ env: {}, statsFreshness: fresh(1), upstash: () => command, now: () => Date.parse('2026-12-17T10:00:00Z') })
    expect(command.mock.calls.map((c) => c[0][0])).toEqual(['PING', 'GET'])
    expect(second.contractSeen).toEqual(first.contractSeen)
  })
})

describe('"Test pinning"', () => {
  const [first, second] = SEED_ENTRIES
  const env = { PINATA_JWT: SECRETS.PINATA_JWT }
  const noAtoms = async () => new Set<string>()

  it('match: the service answered with the derived URI', async () => {
    const pin = vi.fn(async () => ({ status: 'pinned' as const, uri: first.item.atomUri, via: 'pinata' as const, method: 'file-v1' as const }))
    const got = await testPinning({ env, seedAtomIds: noAtoms, pin })
    expect(got).toEqual({ status: 'match', address: first.item.address, uri: first.item.atomUri, via: 'PINATA_JWT', method: 'file-v1' })
    expect(pinTestLine(got).detail).toBe(`${first.item.address}: PINATA_JWT pinned ${first.item.atomUri}, the derived URI. Method: a plain file upload with cid_version v1 (POST /v3/files).`)
    expect(pinTestLine(got)).toMatchObject({ tone: 'ok', state: 'match' })
    expect(pin).toHaveBeenCalledTimes(1)
    expect(pin).toHaveBeenCalledWith({ url: first.item.url, address: first.item.address, atomUri: first.item.atomUri }, env)
  })
  it('pins a seed item that has no atom: one with an atom is skipped', async () => {
    const pin = vi.fn(async () => ({ status: 'pinned' as const, uri: second.item.atomUri, via: 'pinata' as const, method: 'file-v1' as const }))
    const got = await testPinning({ env, seedAtomIds: async () => new Set([first.item.atomId.toLowerCase()]), pin })
    expect(got).toMatchObject({ status: 'match', address: second.item.address })
    expect(pin).toHaveBeenCalledWith(expect.objectContaining({ atomUri: second.item.atomUri }), env)
  })
  it('mismatch: another URI came back', async () => {
    const pin = vi.fn(async () => ({ status: 'mismatch' as const, uri: 'ipfs://other', expected: first.item.atomUri, via: 'sponsor' as const, method: 'pin-tool' as const }))
    const got = await testPinning({ env, seedAtomIds: noAtoms, pin })
    expect(got).toEqual({ status: 'mismatch', address: first.item.address, uri: 'ipfs://other', expected: first.item.atomUri, via: 'ITEM_PIN_SPONSOR_URL', method: 'pin-tool' })
    expect(pinTestLine(got)).toMatchObject({ tone: 'warn', state: 'mismatch' })
  })
  it('the errors: nothing configured (nothing read, nothing pinned), atoms unread (nothing pinned), no seed left, the service failed', async () => {
    const pin = vi.fn()
    const seedAtomIds = vi.fn(noAtoms)
    expect(await testPinning({ env: {}, seedAtomIds, pin })).toEqual({ status: 'error', error: 'not-configured' })
    expect(seedAtomIds).not.toHaveBeenCalled()
    expect(await testPinning({ env, seedAtomIds: async () => { throw new Error('indexer') }, pin })).toEqual({ status: 'error', error: 'atoms-unread' })
    expect(await testPinning({ env, seedAtomIds: async () => new Set(SEED_ENTRIES.map((s) => s.item.atomId.toLowerCase())), pin })).toEqual({ status: 'error', error: 'no-seed-without-atom' })
    expect(pin).not.toHaveBeenCalled()
    const failed = await testPinning({ env, seedAtomIds: noAtoms, pin: async () => ({ status: 'unavailable', why: 'failed' }) })
    expect(failed).toEqual({ status: 'error', error: 'pin-failed', address: first.item.address })
  })
  it('every error has its own sentence, and none of them reads as a match', () => {
    const errors: PinTestError[] = ['not-configured', 'pin-failed', 'atoms-unread', 'no-seed-without-atom', 'rate-limited', 'request-failed']
    const lines = errors.map((error) => pinTestLine({ status: 'error', error }))
    expect(new Set(lines.map((l) => l.detail)).size).toBe(errors.length)
    for (const l of lines) expect(l).toMatchObject({ state: 'error' })
    expect(lines.some((l) => l.tone === 'ok')).toBe(false)
    expect(pinTestLine({ status: 'error', error: 'request-failed' }).detail).toMatch(/^Couldn't check/)
    expect(pinTestLine({ status: 'error', error: 'something-new' as never }).state).toBe('error')
  })
  it('sends no transaction and creates no atom: no write rail, no wallet and no chain client is in its code', () => {
    // Etap 14g: the one module that asks the chain is reads only, and takes one read from lib/intuition.ts.
    const chain = code('lib/admin-setup-contract.ts')
    expect(chain).not.toMatch(/writeContract|sendTransaction|createAtom|createTriple|WalletClient|wagmi|privateKey/)
    expect(chain.match(/import \{[^}]*\} from '\.\/intuition'/g)).toEqual(["import { getContractMinimums, type ContractMinimums } from './intuition'"])
    for (const f of ['lib/admin-setup-data.ts', 'lib/admin-setup.ts', 'app/api/admin/setup/test-pin/route.ts', 'app/api/admin/setup/route.ts', 'app/admin/setup/page.tsx']) {
      expect(code(f), f).not.toMatch(/writeContract|sendTransaction|createAtom|createTriple|from '@\/lib\/intuition'|from '\.\/intuition'|wagmi|viem|privateKey/)
    }
    // Etap 14h: the page's own component asks the wallet for one thing, a signature of a plain message (mark as seen).
    const client = code('components/admin/SetupAdminClient.tsx')
    expect(client).not.toMatch(/writeContract|sendTransaction|createAtom|createTriple|from '@\/lib\/intuition'|viem|privateKey/)
    expect(client.match(/import \{[^}]*\} from 'wagmi'/g)).toEqual(["import { useSignMessage } from 'wagmi'"])
    expect(code('lib/item-pin.ts')).not.toMatch(/writeContract|sendTransaction|viem|wagmi/)
  })
})

describe('no secret value reaches the client', () => {
  it('readSetup: marked values in, none out', async () => {
    noSecretIn(await readSetup({ env: SECRETS, statsFreshness: fresh(240), upstash: pong }))
    noSecretIn(await readSetup({ env: SECRETS, statsFreshness: async () => { throw new Error(`failed with ${SECRETS.KV_REST_API_TOKEN}`) }, upstash: () => async () => { throw new Error(SECRETS.KV_REST_API_TOKEN) } }))
  })
  it('the pin test, through the real pinItemDocument with each service answering, failing and answering another URI', async () => {
    const seed = SEED_ENTRIES[0].item
    const seen: string[] = []
    const respond = (body: unknown, ok = true) => async (url: string) => { seen.push(url); return { ok, json: async () => body } as Response }
    const cid = seed.atomUri.replace('ipfs://', '')
    const cases: Array<[Record<string, string>, ReturnType<typeof respond>, string]> = [
      [{ ITEM_PIN_SPONSOR_URL: SECRETS.ITEM_PIN_SPONSOR_URL }, respond({ uri: seed.atomUri }), 'match'],
      [{ ITEM_PIN_SPONSOR_URL: SECRETS.ITEM_PIN_SPONSOR_URL }, respond({ uri: 'ipfs://other' }), 'mismatch'],
      [{ INTUITION_PIN_API_KEY: SECRETS.INTUITION_PIN_API_KEY, INTUITION_PIN_API_URL: SECRETS.INTUITION_PIN_API_URL, INTUITION_PIN_API_KEY_HEADER: SECRETS.INTUITION_PIN_API_KEY_HEADER }, respond({ data: { pinThing: { uri: seed.atomUri } } }), 'match'],
      [{ PINATA_JWT: SECRETS.PINATA_JWT }, respond({ data: { cid } }), 'match'],
      [{ PINATA_JWT: SECRETS.PINATA_JWT }, respond({ error: `bad token ${SECRETS.PINATA_JWT}` }, false), 'error'],
      [SECRETS, respond({ error: SECRETS.INTUITION_PIN_API_KEY }, false), 'error'],
    ]
    for (const [env, fetchImpl, status] of cases) {
      const got = await testPinning({ env, seedAtomIds: async () => new Set<string>(), pin: (item, e) => pinItemDocument(item, e, fetchImpl) })
      expect(got.status).toBe(status)
      noSecretIn(got)
      noSecretIn(pinTestLine(got))
    }
    expect(seen.length).toBeGreaterThan(0) // the services were really asked, with the marked values
    expect(seen.some((u) => u.includes('SECRET-SPONSOR'))).toBe(true)
  })
  it('the page and its component read no environment and import nothing that does', () => {
    for (const f of ['components/admin/SetupAdminClient.tsx', 'app/admin/setup/page.tsx', 'lib/admin-setup.ts']) {
      const text = code(f)
      expect(text, f).not.toMatch(/process\.env/)
      expect(text, f).not.toMatch(/from '[^']*(admin-setup-data|item-pin|snapshot-store|gate-calls|server-cache)'/)
    }
    expect(code('lib/admin-setup.ts')).not.toMatch(/^import /m)
  })
  it('the routes send only what readSetup and testPinning return, uncached; an exception is logged, not sent', () => {
    const get = code('app/api/admin/setup/route.ts')
    expect(get).toMatch(/json\(\{ success: true, data: await readSetup\(\) \}, 200\)/)
    const post = code('app/api/admin/setup/test-pin/route.ts')
    expect(post).toMatch(/json\(\{ success: true, data: await testPinning\(\) \}, 200\)/)
    for (const route of [get, post]) {
      expect(route).toMatch(/'Cache-Control': 'no-store'/)
      expect(route).toMatch(/limiter\.take\(clientIp\(request\.headers\)\)/)
      expect(route).not.toMatch(/process\.env|request\.json|searchParams/)
      expect(route).not.toMatch(/error: error|message \}|String\(error\)/)
    }
    // the data layer names variables and never returns one
    const data = code('lib/admin-setup-data.ts')
    expect(data.match(/env\.[A-Z_]+/g)).toEqual(['env.NEXT_PUBLIC_WC_PROJECT_ID'])
    expect(data).toMatch(/walletConnect: \{ set: Boolean\(wc\) && !WC_PLACEHOLDERS\.includes\(wc!\) \}/)
  })
})

describe('Etap 14g: the contract\'s minimums, the time read, and a warning when they changed', () => {
  const read = answer({ contract: CONTRACT_READ })
  const before = { minDepositWei: '1000000000000000', atomCostWei: '1000000001000000', tripleCostWei: '1000000002000000', seenAt: '2026-12-15T20:00:00.000Z' }
  it('prints the three values exactly, with the time they were read', () => {
    const line = contractLine(read, null)
    expect(line.values).toEqual([
      { label: 'Minimum deposit', amount: '0.01 tTRUST' },
      { label: 'Creating an atom', amount: '0.100000000001 tTRUST' },
      { label: 'Creating a triple', amount: '0.100000000002 tTRUST' },
    ])
    expect(line).toMatchObject({ tone: 'ok', state: 'read', changes: [] })
    expect(line.detail).toBe(`Read from the contract 2026-12-16T08:02:47.000Z. ${SETUP_COPY.contractFirstSeen}`)
    expect(line.seenNow).toEqual({ minDepositWei: CONTRACT_READ.minDepositWei, atomCostWei: CONTRACT_READ.atomCostWei, tripleCostWei: CONTRACT_READ.tripleCostWei })
  })
  it('differs from the last values seen: a warning that names each change, old → new', () => {
    const line = contractLine(read, before)
    expect(line).toMatchObject({ tone: 'warn', state: 'Changed since you last looked' })
    expect(line.changes).toEqual([
      'Minimum deposit: 0.001 → 0.01 tTRUST',
      'Creating an atom: 0.001000000001 → 0.100000000001 tTRUST',
      'Creating a triple: 0.001000000002 → 0.100000000002 tTRUST',
    ])
    expect(line.detail).toContain('Last seen in this browser 2026-12-15T20:00:00.000Z.')
    // One value moved: one line.
    expect(contractLine(read, { ...CONTRACT_READ, minDepositWei: '1000000000000000', seenAt: before.seenAt }).changes).toEqual(['Minimum deposit: 0.001 → 0.01 tTRUST'])
  })
  it('the same as last seen: no warning', () => {
    const line = contractLine(read, { ...CONTRACT_READ, seenAt: '2026-12-16T07:00:00.000Z' })
    expect(line).toMatchObject({ tone: 'ok', changes: [] })
    expect(line.detail).toContain('The same as this browser saw 2026-12-16T07:00:00.000Z.')
  })
  it('not read, missing or malformed is "couldn\'t check": never a number, never a warning', () => {
    for (const contract of [undefined, { status: 'unread' } as const, { ...CONTRACT_READ, minDepositWei: '0.01' }, { ...CONTRACT_READ, readAt: 'yesterday' }, { ...CONTRACT_READ, atomCostWei: '-1' }]) {
      expect(contractLine(answer({ contract }), before)).toMatchObject({ tone: 'unknown', values: [], changes: [], seenNow: null })
    }
    expect(contractLine(null, before).tone).toBe('unknown')
  })
  it('what the browser stored: only our own shape comes out', () => {
    expect(contractSeenOf(JSON.stringify(before))).toEqual(before)
    for (const raw of [null, '', 'x', '{}', JSON.stringify({ ...before, seenAt: 'x' }), JSON.stringify({ ...before, minDepositWei: 1 }), JSON.stringify({ ...before, atomCostWei: '<b>' })]) expect(contractSeenOf(raw)).toBeNull()
    expect(tTrustOfWei('10000000000000000')).toBe('0.01')
    expect(tTrustOfWei('1000000000000000000')).toBe('1')
    expect(tTrustOfWei('0')).toBe('0')
    expect(tTrustOfWei('1')).toBe('0.000000000000000001')
    expect(tTrustOfWei(10n as never)).toBeNull()
  })
  it('the component keeps what it saw in this browser, and only the owner dismisses a change', () => {
    const client = code('components/admin/SetupAdminClient.tsx')
    expect(client).toMatch(/contractSeenOf\(window\.localStorage\.getItem\(CONTRACT_SEEN_KEY\)\)/)
    // Stored values that differ are left as they are: no write on that branch.
    expect(client).toMatch(/if \(stored\) \{ setSeen\(stored\); return \}/)
    expect(client).toMatch(/onClick=\{markSeen\} disabled=\{marking\} data-testid="setup-contract-mark-seen"/)
    // Etap 14h: with the store answering, the browser's copy is not read or written.
    expect(client).toMatch(/if \(!seenNowKey \|\| where === 'store'\) return/)
    expect(CONTRACT_SEEN_KEY).toBe('agentscore:setup:contract-minimums-seen')
    // No number of tTRUST is typed in the page's words or its code.
    for (const f of ['components/admin/SetupAdminClient.tsx', 'lib/admin-setup-contract.ts']) expect(code(f), f).not.toMatch(/\d\s*tTRUST/)
  })
})

describe('the page', () => {
  it('lives under /admin (behind AdminGuard) and is in the Admin nav', () => {
    expect(existsSync(path.join(SRC, 'app', 'admin', 'setup', 'page.tsx'))).toBe(true)
    expect(code('app/admin/layout.tsx')).toMatch(/<AdminGuard>\{children\}<\/AdminGuard>/)
    expect(code('components/layout/nav-items.ts')).toMatch(/href: '\/admin\/setup'/)
  })
  it('the async work stops with the component (the cancelled flag)', () => {
    const client = code('components/admin/SetupAdminClient.tsx')
    expect(client).toMatch(/let cancelled = false/)
    expect(client).toMatch(/return \(\) => \{ cancelled = true \}/)
  })
})
