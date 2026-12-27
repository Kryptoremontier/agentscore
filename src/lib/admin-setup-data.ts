/**
 * /admin/setup's reads (Etap 12c), server only. Each check is made now, on this deployment, and a
 * check that fails is `unread` ("couldn't check"), never a guess. What goes into an answer is a
 * state and, for pinning, the variable's NAME: no value of any variable is ever returned.
 */

import { runWithReadLedger, currentFreshness, type Freshness } from './server-cache'
import { getStatsWithNorthStar } from './north-star'
import { upstashCommandFromEnv, type UpstashCommand } from './snapshot-store'
import { pinBackends, pinItemDocument, type PinBackend } from './item-pin'
import { readSeedAtomIds } from './items-list'
import { SEED_ENTRIES, type SeedEntry } from './seed-items'
import { contractMinimumsNow, SETUP_CONTRACT_TIMEOUT_MS, type ContractMinimumsRead } from './admin-setup-contract'
import { readGithubLimit } from './admin-setup-github'
import { readContractSeen } from './admin-setup-seen'
import type { PinTestAnswer, PinVariable, SetupAnswer, SetupGithub, SetupContract, SetupPinger, SetupUpstash } from './admin-setup'

type Env = Record<string, string | undefined>

const VARIABLE_OF: Record<PinBackend, PinVariable> = {
  sponsor: 'ITEM_PIN_SPONSOR_URL',
  intuition: 'INTUITION_PIN_API_KEY',
  pinata: 'PINATA_JWT',
}
/** The wallet config treats these as "not set" (the placeholder of .env.example); a test holds the two lists together. */
const WC_PLACEHOLDERS = ['your_walletconnect_project_id', 'demo_project_id']

export interface SetupDeps {
  env?: Env
  /** The freshness of a /api/v1/stats answer built now. Throws when it could not be built. */
  statsFreshness?: () => Promise<Freshness>
  /** The store's command function, or null when it is not configured. */
  upstash?: () => UpstashCommand | null
  now?: () => number
  /** The contract's minimum deposit and creation costs, read now. Throws when they could not be read. */
  contractMinimums?: () => Promise<ContractMinimumsRead>
  /** Whether GITHUB_TOKEN is set and what GitHub says is left. */
  github?: (env: Env) => Promise<SetupGithub>
}

export async function readContract(read: () => Promise<ContractMinimumsRead>, timeoutMs = SETUP_CONTRACT_TIMEOUT_MS): Promise<SetupContract> {
  try {
    const m = await Promise.race([
      read(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timed out')), timeoutMs)),
    ])
    if (typeof m.minDepositWei !== 'bigint' || typeof m.atomCostWei !== 'bigint' || typeof m.tripleCostWei !== 'bigint' || !Number.isFinite(m.readAt)) return { status: 'unread' }
    return {
      status: 'read',
      minDepositWei: m.minDepositWei.toString(),
      atomCostWei: m.atomCostWei.toString(),
      tripleCostWei: m.tripleCostWei.toString(),
      readAt: new Date(m.readAt).toISOString(),
    }
  } catch {
    return { status: 'unread' }
  }
}

/** The same read as GET /api/v1/stats, in its own ledger: how old the data it answers with is. */
async function statsFreshnessNow(): Promise<Freshness> {
  return runWithReadLedger(async () => {
    await getStatsWithNorthStar()
    return currentFreshness()
  })
}

async function readPinger(read: () => Promise<Freshness>): Promise<SetupPinger> {
  try {
    const f = await read()
    if (!Number.isFinite(f.dataAgeSeconds)) return { status: 'unread' }
    return { status: 'read', ageSeconds: f.dataAgeSeconds, readAt: f.dataReadAt }
  } catch {
    return { status: 'unread' }
  }
}

async function readUpstash(command: UpstashCommand | null): Promise<SetupUpstash> {
  if (!command) return { status: 'not-connected' }
  try {
    return (await command(['PING'])) === 'PONG' ? { status: 'connected' } : { status: 'unread' }
  } catch {
    return { status: 'unread' }
  }
}

export async function readSetup(deps: SetupDeps = {}): Promise<SetupAnswer> {
  const env = deps.env ?? process.env
  const command = (deps.upstash ?? upstashCommandFromEnv)()
  const now = (deps.now ?? Date.now)()
  const [pinger, upstash, contract, github] = await Promise.all([
    readPinger(deps.statsFreshness ?? statsFreshnessNow),
    readUpstash(command),
    readContract(deps.contractMinimums ?? contractMinimumsNow),
    (deps.github ?? readGithubLimit)(env),
  ])
  // Etap 14h: the last values seen are in the store when there is one (the first read stores them).
  const contractSeen = await readContractSeen(command, contract, now)
  const wc = env.NEXT_PUBLIC_WC_PROJECT_ID
  return {
    pinger,
    upstash,
    pinning: { set: pinBackends(env).map((b) => VARIABLE_OF[b]) },
    walletConnect: { set: Boolean(wc) && !WC_PLACEHOLDERS.includes(wc!) },
    github,
    contract,
    contractSeen,
    checkedAt: new Date(now).toISOString(),
  }
}

export interface PinTestDeps {
  env?: Env
  /** The derived atom ids (lowercase) of the seeds whose atom exists. Throws when unread. */
  seedAtomIds?: () => Promise<Set<string>>
  pin?: typeof pinItemDocument
  seeds?: readonly SeedEntry[]
}

/**
 * "Test pinning": the document of the first seed item that has no atom is pinned and the URI the
 * service answers with is compared with the derived one (pinItemDocument does the comparing).
 * Nothing is signed, no transaction is sent and no atom is created: a pinned document is only
 * bytes on IPFS, the same bytes the first person to speak about that item would pin.
 */
export async function testPinning(deps: PinTestDeps = {}): Promise<PinTestAnswer> {
  const env = deps.env ?? process.env
  if (pinBackends(env).length === 0) return { status: 'error', error: 'not-configured' }
  let withAtom: Set<string>
  try {
    withAtom = await (deps.seedAtomIds ?? readSeedAtomIds)()
  } catch {
    return { status: 'error', error: 'atoms-unread' }
  }
  const seed = (deps.seeds ?? SEED_ENTRIES).find((s) => !withAtom.has(s.item.atomId.toLowerCase()))
  if (!seed) return { status: 'error', error: 'no-seed-without-atom' }
  const { url, address, atomUri } = seed.item
  const pinned = await (deps.pin ?? pinItemDocument)({ url, address, atomUri }, env)
  if (pinned.status === 'pinned') return { status: 'match', address, uri: pinned.uri, via: VARIABLE_OF[pinned.via], method: pinned.method }
  if (pinned.status === 'mismatch') return { status: 'mismatch', address, uri: pinned.uri, expected: pinned.expected, via: VARIABLE_OF[pinned.via], method: pinned.method }
  const tried = (pinned.tried ?? []).map((t) => ({ via: VARIABLE_OF[t.via], method: t.method, http: t.http }))
  return { status: 'error', error: pinned.why === 'not-configured' ? 'not-configured' : 'pin-failed', address, ...(tried.length ? { tried } : {}) }
}
