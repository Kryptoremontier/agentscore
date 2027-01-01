/**
 * /admin/setup (Etap 12c): what is configured on this deployment, in the owner's words. Pure and
 * browser-safe: the answer's shape, the rule for each line and every string the page prints. The
 * reads themselves are server-side (lib/admin-setup-data.ts).
 *
 * Two rules:
 *  - No secret value is in an answer: a check says whether a variable is set and, for pinning,
 *    its NAME. The values never leave the server (a test puts marked values in and looks for them).
 *  - A check that could not be made is "couldn't check", never "ok" and never "not set".
 */

/** docs/OPS.md "The outside pinger": the two read-only URLs and how often (a test holds these to the document). */
export const PINGER_URLS = [
  'https://agentscore-gilt.vercel.app/api/v1/stats',
  'https://agentscore-gilt.vercel.app/api/v1/agents/page',
] as const
export const PINGER_INTERVAL = 'Every 10 minutes'
/** Older than this, nothing has asked for /api/v1/stats in a while: 10 minutes between pings plus the slowest TTL (300 s). */
export const PINGER_STALE_SECONDS = 15 * 60

/** The variables a pin backend is configured with, in the order lib/item-pin.ts tries them. Names only. */
export const PIN_VARIABLES = ['ITEM_PIN_SPONSOR_URL', 'INTUITION_PIN_API_KEY', 'PINATA_JWT'] as const
export type PinVariable = (typeof PIN_VARIABLES)[number]

export type SetupPinger =
  | { status: 'read'; ageSeconds: number; readAt: string }
  | { status: 'unread' }
export type SetupUpstash =
  /** The two variables are set and the store answered a PING. */
  | { status: 'connected' }
  | { status: 'not-connected' }
  /** Configured, and it did not answer: we do not know. */
  | { status: 'unread' }
/**
 * Etap 14g — the MultiVault's own settings, read from the contract now: its minimum deposit and what
 * creating an atom and a triple cost (wei, as decimal strings), with the time they were read. Its
 * admin changes them with no notice (testnet, 2026-12-15: every first Against failed for a night).
 */
export type SetupContract =
  | { status: 'read'; minDepositWei: string; atomCostWei: string; tripleCostWei: string; readAt: string }
  | { status: 'unread' }
export type SetupContractSeen =
  | { status: 'read'; seen: ContractSeen | null }
  | { status: 'not-connected' }
  | { status: 'unread' }
/** GITHUB_TOKEN (Etap 16, run 1c): whether it is set, never its value, and what GitHub says is left this hour. */
export interface SetupGithub {
  set: boolean
  limit:
    | { status: 'read'; limit: number; remaining: number; resetsAt: string }
    /** The token is set and GitHub does not accept it. */
    | { status: 'refused' }
    | { status: 'unread' }
}
export interface SetupAnswer {
  pinger: SetupPinger
  upstash: SetupUpstash
  pinning: { set: PinVariable[] }
  walletConnect: { set: boolean }
  /** Missing in an answer = not read ("couldn't check"). */
  github?: SetupGithub
  /** Missing in an answer = not read ("couldn't check"). */
  contract?: SetupContract
  /**
   * Etap 14h — the last values the owner saw, kept in Upstash so every device compares with the same
   * ones. `not-connected` or `unread` (or missing): the page falls back to what this browser stored.
   */
  contractSeen?: SetupContractSeen
  checkedAt: string
}

/** "Test pinning": one seed item with no atom, its document pinned, the URI compared. No transaction, no atom. */
export type PinTestAnswer =
  | { status: 'match'; address: string; uri: string; via: PinVariable; method?: PinTestMethod }
  | { status: 'mismatch'; address: string; uri: string; expected: string; via: PinVariable; method?: PinTestMethod }
  | { status: 'error'; error: PinTestError; address?: string; tried?: PinTestAttempt[] }
/** How the service was asked (lib/item-pin.ts `PinMethod`; a test holds the two lists together). */
export const PIN_METHOD_WORDS = {
  'pin-tool': 'its pin-tool route',
  pinThing: 'the pinThing mutation',
  'file-v1': 'a plain file upload with cid_version v1 (POST /v3/files)',
} as const
export type PinTestMethod = keyof typeof PIN_METHOD_WORDS
/** A request that pinned nothing: its HTTP status (0 = no answer). Never the answer's body. */
export interface PinTestAttempt { via: PinVariable; method: PinTestMethod; http: number }
export type PinTestError =
  /** None of the three variables is set. */
  | 'not-configured'
  /** A service is configured and none answered with a URI. */
  | 'pin-failed'
  /** Which seed items have an atom could not be read. */
  | 'atoms-unread'
  /** Every seed item has an atom: there is nothing to pin that creates nothing. */
  | 'no-seed-without-atom'
  | 'rate-limited'
  /** The request itself failed. */
  | 'request-failed'

export type SetupTone = 'ok' | 'warn' | 'unknown'
export interface SetupLine {
  tone: SetupTone
  /** The line's short state. */
  state: string
  detail: string
}

export const SETUP_COPY = {
  title: 'Setup',
  lead: 'What is configured on this deployment, read now. No secret value is printed: a line says whether a variable is set, never what it holds.',
  couldNotCheck: "couldn't check",
  checking: 'checking…',
  refresh: 'Check again',
  pingerTitle: 'Outside pinger',
  noPinger: 'No pinger seems to be running',
  pingerHow: 'Set one up once (docs/OPS.md, "The outside pinger"): a free uptime service calls these two URLs.',
  upstashTitle: 'Upstash',
  upstashOff: 'The snapshot is off and gateCalls7d is null.',
  upstashSteps: [
    'Vercel Marketplace: Storage → Upstash → Redis (free plan).',
    'Connect it to this project. That sets KV_REST_API_URL and KV_REST_API_TOKEN (UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are read too).',
    'Redeploy, then check again.',
  ],
  pinningTitle: 'Pinning',
  pinningNone: 'New items cannot be created. Items with an atom work.',
  pinningHow: 'Set one of ITEM_PIN_SPONSOR_URL, INTUITION_PIN_API_KEY or PINATA_JWT, server-side only (.env.example).',
  testPinning: 'Test pinning',
  testPinningNote: 'Pins the document of one seed item that has no atom and compares the returned URI with the derived one. It sends no transaction and creates no atom.',
  testing: 'Pinning…',
  walletConnectTitle: 'WalletConnect project id',
  mapTitle: 'The map',
  configTitle: 'The config check',
  githubTitle: 'GitHub token',
  githubOff: 'Without a token GitHub counts by address, and this server shares its address with others: the map may then read only a repo’s main folder, or nothing. Set GITHUB_TOKEN (no scopes) in Vercel and redeploy.',
  githubRefused: 'GitHub does not accept this token: it may be mistyped, expired or revoked. Until it is replaced, the map reads only a repo’s main folder.',
  contractTitle: 'The contract’s minimums',
  contractChanged: 'Changed since you last looked',
  contractMarkSeen: 'Mark these as seen',
  contractWhy: 'The MultiVault’s admin sets these, with no notice. The app reads them each time it uses them; nothing in the code holds one. A change moves what a first Trust or Against costs.',
  contractFirstSeen: 'First time seen in this browser: nothing to compare with yet.',
  contractFirstSeenStore: 'First time seen: nothing to compare with yet.',
  contractSignToMark: 'Marking them as seen asks the admin wallet for one signature of a plain message: no transaction.',
  contractMarkFailed: 'Not marked as seen: the signature was not given, or it was not the admin wallet’s. The warning stays.',
  contractBrowserOnly: 'The last values seen are kept in this browser only: the store is not connected or did not answer.',
  contractInStore: 'The last values seen are kept in Upstash: the same on every device.',
} as const

/** Where this browser keeps the values it saw last (localStorage). Nothing secret: three public numbers and a time. */
export const CONTRACT_SEEN_KEY = 'agentscore:setup:contract-minimums-seen'
export interface ContractSeen { minDepositWei: string; atomCostWei: string; tripleCostWei: string; seenAt: string }

const WEI_RE = /^\d{1,40}$/
/** Wei (a decimal string) as tTRUST, exact: "100000000001000000" → "0.100000000001". null for anything else. */
export function tTrustOfWei(wei: unknown): string | null {
  if (typeof wei !== 'string' || !WEI_RE.test(wei)) return null
  const padded = wei.padStart(19, '0')
  const whole = padded.slice(0, -18).replace(/^0+(?=\d)/, '')
  const frac = padded.slice(-18).replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : whole
}

/** How long a signed "mark as seen" request is good for. */
export const CONTRACT_SEEN_SIGN_WINDOW_MS = 10 * 60_000

/**
 * The plain message the admin wallet signs to mark the contract's values as seen (Etap 14h). It names
 * the three values and the time, so a signature is good for these values, for ten minutes, and for
 * nothing else. No transaction: a signature of text.
 */
export function contractSeenMessage(v: Omit<ContractSeen, 'seenAt'>, issuedAt: string): string {
  return [
    'AgentScore setup: I have seen the contract’s minimums.',
    `Minimum deposit: ${v.minDepositWei} wei`,
    `Creating an atom: ${v.atomCostWei} wei`,
    `Creating a triple: ${v.tripleCostWei} wei`,
    `Time: ${issuedAt}`,
    'This signs a message. It sends no transaction.',
  ].join('\n')
}

/** What this browser stored, or null: only our own shape comes out of storage. */
export function contractSeenOf(raw: string | null | undefined): ContractSeen | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<ContractSeen> | null
    if (!v || !tTrustOfWei(v.minDepositWei) || !tTrustOfWei(v.atomCostWei) || !tTrustOfWei(v.tripleCostWei)) return null
    if (typeof v.seenAt !== 'string' || Number.isNaN(Date.parse(v.seenAt))) return null
    return { minDepositWei: v.minDepositWei!, atomCostWei: v.atomCostWei!, tripleCostWei: v.tripleCostWei!, seenAt: v.seenAt }
  } catch {
    return null
  }
}

const CONTRACT_FIELDS = [
  ['minDepositWei', 'Minimum deposit'],
  ['atomCostWei', 'Creating an atom'],
  ['tripleCostWei', 'Creating a triple'],
] as const

export interface ContractLine extends SetupLine {
  /** The three values as printed, when read. */
  values: Array<{ label: string; amount: string }>
  /** One line per value that differs from the last one this browser saw: "Minimum deposit: 0.001 → 0.01 tTRUST". */
  changes: string[]
  /** What to store as seen (the values read now), or null when nothing was read. */
  seenNow: Omit<ContractSeen, 'seenAt'> | null
}

/**
 * The contract's three values with the time read, and a warning when any differs from the last
 * values this browser saw. Not read (or not in the answer) is "couldn't check": never a number.
 * `seen` = what the browser stored; null = nothing stored (the first look).
 */
export function contractLine(answer: SetupAnswer | null, seen: ContractSeen | null, where: 'store' | 'browser' = 'browser'): ContractLine {
  const c = answer?.contract
  const amounts = c?.status === 'read' ? CONTRACT_FIELDS.map(([key, label]) => ({ key, label, amount: tTrustOfWei(c[key]) })) : null
  if (!c || c.status !== 'read' || !amounts || amounts.some((a) => a.amount === null) || typeof c.readAt !== 'string' || Number.isNaN(Date.parse(c.readAt))) {
    return { ...unknown(), values: [], changes: [], seenNow: null }
  }
  const values = amounts.map((a) => ({ label: a.label, amount: `${a.amount} tTRUST` }))
  const seenNow = { minDepositWei: c.minDepositWei, atomCostWei: c.atomCostWei, tripleCostWei: c.tripleCostWei }
  const changes = seen
    ? amounts.filter((a) => seen[a.key] !== c[a.key]).map((a) => `${a.label}: ${tTrustOfWei(seen[a.key])} → ${a.amount} tTRUST`)
    : []
  const read = `Read from the contract ${c.readAt}.`
  if (changes.length > 0) {
    return { tone: 'warn', state: SETUP_COPY.contractChanged, detail: `${read} Last seen ${where === 'store' ? '' : 'in this browser '}${seen!.seenAt}.`, values, changes, seenNow }
  }
  const same = where === 'store' ? `The same as last seen ${seen?.seenAt}.` : `The same as this browser saw ${seen?.seenAt}.`
  return { tone: 'ok', state: 'read', detail: seen ? `${read} ${same}` : `${read} ${where === 'store' ? SETUP_COPY.contractFirstSeenStore : SETUP_COPY.contractFirstSeen}`, values, changes, seenNow }
}

/** "4 minutes", "1 hour 5 minutes", "under a minute". */
export function ageWords(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  if (minutes < 1) return 'under a minute'
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`
  if (minutes < 60) return plural(minutes, 'minute')
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? plural(hours, 'hour') : `${plural(hours, 'hour')} ${plural(rest, 'minute')}`
}

const unknown = (): SetupLine => ({ tone: 'unknown', state: SETUP_COPY.couldNotCheck, detail: '' })

/** `null` = the whole answer could not be read: every line is "couldn't check". */
export function pingerLine(answer: SetupAnswer | null): SetupLine & { showPingerSetup: boolean } {
  const p = answer?.pinger
  if (!p || p.status !== 'read' || !Number.isFinite(p.ageSeconds) || p.ageSeconds < 0) return { ...unknown(), showPingerSetup: false }
  const detail = `The /api/v1/stats data is ${ageWords(p.ageSeconds)} old (read ${p.readAt}).`
  if (p.ageSeconds > PINGER_STALE_SECONDS) return { tone: 'warn', state: SETUP_COPY.noPinger, detail, showPingerSetup: true }
  return { tone: 'ok', state: 'fresh', detail, showPingerSetup: false }
}

export function upstashLine(answer: SetupAnswer | null): SetupLine & { showSteps: boolean } {
  const u = answer?.upstash
  if (u?.status === 'connected') return { tone: 'ok', state: 'connected', detail: 'The last-good snapshot is on and outside gate calls are counted.', showSteps: false }
  if (u?.status === 'not-connected') return { tone: 'warn', state: 'not connected', detail: SETUP_COPY.upstashOff, showSteps: true }
  return { ...unknown(), detail: u?.status === 'unread' ? 'The store is configured and did not answer.' : '', showSteps: false }
}

export function pinningLine(answer: SetupAnswer | null): SetupLine {
  const set = answer?.pinning?.set
  if (!Array.isArray(set)) return unknown()
  const names = set.filter((n): n is PinVariable => (PIN_VARIABLES as readonly string[]).includes(n))
  if (names.length === 0) return { tone: 'warn', state: 'none set', detail: SETUP_COPY.pinningNone }
  return { tone: 'ok', state: `set: ${names.join(', ')}`, detail: names.length > 1 ? 'Tried in this order; the first that pins the right bytes wins.' : '' }
}

export function walletConnectLine(answer: SetupAnswer | null): SetupLine {
  const set = answer?.walletConnect?.set
  if (typeof set !== 'boolean') return unknown()
  return set
    ? { tone: 'ok', state: 'set', detail: '' }
    : { tone: 'warn', state: 'not set', detail: 'WalletConnect is not offered in the wallet list; browser wallets still work. Set NEXT_PUBLIC_WC_PROJECT_ID (.env.example).' }
}

/** Whether GITHUB_TOKEN is set, and how many requests GitHub still answers this hour. */
export function githubLine(answer: SetupAnswer | null): SetupLine {
  const g = answer?.github
  if (typeof g?.set !== 'boolean') return unknown()
  const l = g.limit
  const count = (n: number) => n.toLocaleString('en-US')
  const read = l?.status === 'read' && Number.isFinite(l.limit) && Number.isFinite(l.remaining) && typeof l.resetsAt === 'string' ? l : null
  const left = read ? `${count(read.remaining)} of ${count(read.limit)} requests left until ${read.resetsAt}.` : 'Couldn’t check how many requests are left.'
  if (!g.set) return { tone: 'warn', state: 'not set', detail: `${left} ${SETUP_COPY.githubOff}` }
  if (l?.status === 'refused') return { tone: 'warn', state: 'set, and refused', detail: SETUP_COPY.githubRefused }
  return { tone: read ? (read.remaining > 0 ? 'ok' : 'warn') : 'unknown', state: 'set', detail: left }
}

/** How many times a map was shared, by way (2026-12-30); an older answer has none, and nothing is said. */
const SHARED_WAYS = [['sheet', 'a phone’s share sheet'], ['x', 'X'], ['telegram', 'Telegram'], ['discord', 'Discord'], ['link', 'the link'], ['picture', 'the picture']] as const
function sharedWays(shares: unknown): string {
  const s = shares as Record<string, unknown> | null | undefined
  if (!s || SHARED_WAYS.some(([way]) => typeof s[way] !== 'number')) return ''
  return ` Share pressed: ${SHARED_WAYS.reduce((n, [way]) => n + (s[way] as number), 0)} (${SHARED_WAYS.map(([way, name]) => `${name} ${s[way]}`).join(', ')}). Which map, and who, is kept nowhere.`
}

/** How many times a public repo was put on the map (Etap 16, GET /api/admin/setup/map-asks). Only our own shape is read. */
export function mapAsksLine(body: unknown): SetupLine {
  const d = (body as { data?: { status?: unknown; repos?: unknown; lists?: unknown; says?: unknown; days?: unknown } } | null)?.data
  if (d?.status === 'not-connected') return { tone: 'warn', state: 'not counted', detail: 'Upstash is not connected, so nothing is counted.' }
  if (d?.status !== 'read' || typeof d.repos !== 'number' || typeof d.days !== 'number') return unknown()
  // Run 2: list links opened, and Trust or Against started from a list. Numbers only, as the first one.
  const lists = typeof d.lists === 'number' && typeof d.says === 'number' ? ` List links opened: ${d.lists}. Trust or Against started from a list: ${d.says}.` : ''
  const r = (d as { readmes?: unknown }).readmes
  const readmes = typeof r === 'number' ? ` READMEs on GitHub that show a map, seen in the last 12 months: ${r}.` : r === null && lists ? ' READMEs on GitHub that show a map: couldn’t check.' : ''
  const { presses, started } = d as { presses?: unknown; started?: unknown }
  const asked = typeof presses === 'number' && typeof started === 'number' ? ` Trust or Against pressed under the picture: ${presses}. Trust or Against started from any map: ${started}.` : ''
  return { tone: 'ok', state: `${d.repos} in the last ${d.days} days`, detail: `Times a public repo was put on the map. Which repo, and who asked, is kept nowhere.${lists}${readmes}${asked}${sharedWays((d as { shares?: unknown }).shares)}` }
}

/** The config check's three numbers (Etap 17, run B, GET /api/admin/setup/config-checks). Only our own shape is read. */
export function configChecksLine(body: unknown): SetupLine {
  const d = (body as { data?: { status?: unknown; checks?: unknown; warned?: unknown; said?: unknown; days?: unknown } } | null)?.data
  if (d?.status === 'not-connected') return { tone: 'warn', state: 'not counted', detail: 'Upstash is not connected, so nothing is counted.' }
  if (d?.status !== 'read' || typeof d.checks !== 'number' || typeof d.warned !== 'number' || typeof d.said !== 'number' || typeof d.days !== 'number') return unknown()
  return {
    tone: 'ok', state: `${d.checks} in the last ${d.days} days`,
    detail: `Configs checked: ${d.checks}. With at least one registry warning: ${d.warned}. Sessions that said something about a tool after a check: ${d.said}. Which addresses, and who, is kept nowhere.`,
  }
}

const PIN_TEST_ERRORS: Record<PinTestError, string> = {
  'not-configured': 'No pin service is configured, so nothing was pinned.',
  'pin-failed': 'The pin service did not answer with a URI.',
  'atoms-unread': "Couldn't check which seed items have an atom, so nothing was pinned.",
  'no-seed-without-atom': 'Every seed item has an atom, so there is nothing to pin without creating one.',
  'rate-limited': 'Too many tests in a minute. Try again shortly.',
  'request-failed': "Couldn't check: the test did not answer.",
}

/** What the page prints under the button. A mismatch and an error are never "match". */
/** " Method: …" for a method we know; nothing for one we do not (an untrusted body never prints its own words). */
function methodWords(method: unknown): string {
  const words = typeof method === 'string' && Object.prototype.hasOwnProperty.call(PIN_METHOD_WORDS, method) ? PIN_METHOD_WORDS[method as PinTestMethod] : null
  return words ? ` Method: ${words}.` : ''
}

/** " Tried: PINATA_JWT with a plain file upload… (HTTP 403); …" Only known names and whole-number statuses are printed. */
function triedWords(tried: unknown): string {
  if (!Array.isArray(tried)) return ''
  const parts = tried.flatMap((t: Partial<PinTestAttempt> | null) => {
    const via = PIN_VARIABLES.find((v) => v === t?.via)
    const words = typeof t?.method === 'string' && Object.prototype.hasOwnProperty.call(PIN_METHOD_WORDS, t.method) ? PIN_METHOD_WORDS[t.method] : null
    if (!via || !words) return []
    const http = Number.isInteger(t?.http) && t!.http! >= 100 && t!.http! <= 599 ? `HTTP ${t!.http}` : 'no usable answer'
    return [`${via} with ${words}: ${http}`]
  })
  return parts.length ? ` Tried: ${parts.join('; ')}.` : ''
}

export function pinTestLine(answer: PinTestAnswer): SetupLine {
  if (answer.status === 'match') {
    return { tone: 'ok', state: 'match', detail: `${answer.address}: ${answer.via} pinned ${answer.uri}, the derived URI.${methodWords(answer.method)}` }
  }
  if (answer.status === 'mismatch') {
    return { tone: 'warn', state: 'mismatch', detail: `${answer.address}: ${answer.via} pinned ${answer.uri}; the derived URI is ${answer.expected}. New items would be refused.${methodWords(answer.method)}` }
  }
  const text = (PIN_TEST_ERRORS[answer.error] ?? PIN_TEST_ERRORS['request-failed']) + triedWords(answer.tried)
  return { tone: answer.error === 'request-failed' || answer.error === 'atoms-unread' ? 'unknown' : 'warn', state: 'error', detail: answer.address ? `${answer.address}: ${text}` : text }
}

/** Only our own shape comes out of an untrusted response body; anything else is null ("couldn't check"). */
export function setupAnswerOf(body: unknown): SetupAnswer | null {
  const data = (body as { success?: unknown; data?: SetupAnswer } | null)?.data
  if (!data || (body as { success?: unknown }).success !== true) return null
  if (!data.pinger || !data.upstash || !data.pinning || !data.walletConnect) return null
  return data
}

// ─── "Create the missing seed atoms" (Etap 14h) ───────────────────────────────
// Option B of docs/CREATION_COST.md. The steps are lib/seed-atoms.ts; these are the page's words.
// No amount is typed: every number printed is read from the contract or counted from the list.
export const SEED_ATOMS_COPY = {
  title: 'Create the missing seed atoms',
  why: 'A tool on our list that nobody has spoken about has no atom on Intuition yet, so the first person pays to create it. Created here ahead of time, with nothing deposited, the first person pays for the statement only and signs once.',
  reading: 'Reading the contract…',
  unread: "couldn't check",
  unreadDetail: 'The contract did not answer which seed tools have an atom. Nothing can be created until it does.',
  none: 'Every seed tool has its atom. There is nothing to create.',
  missing: (missing: number, all: number) => `${missing} of ${all} seed tools have no atom yet`,
  prepare: 'Pin each document and simulate',
  preparing: 'Pinning and simulating…',
  pinned: 'pinned, the URI is the derived one',
  pinMismatch: (uri: string) => `pinned under ${uri}, not the derived URI`,
  pinError: (error: string) => (error === 'pin_not_configured' ? 'no pin service is configured' : error === 'rate_limited' ? 'too many requests, try again shortly' : 'the pin service did not pin it'),
  pinStopped: 'Not every document is pinned under its derived URI, so there is nothing to sign.',
  connect: 'Connect the admin wallet to simulate and sign.',
  simFailed: (error: string) => `The simulation did not go through (${error}), so there is nothing to sign.`,
  total: (count: number, total: string, each: string) => `Creating ${count} ${count === 1 ? 'atom' : 'atoms'} costs ${total} tTRUST in all, plus gas: ${each} tTRUST each, the contract’s creation cost, and no fee because nothing is deposited.`,
  sharesAfterSim: (shares: string) => `Simulated from your wallet, nothing sent. Your shares on them afterwards: ${shares}.`,
  sharesNotZero: 'The simulation leaves the creator with shares, so there is nothing to sign: a creator must hold nothing.',
  balanceShort: (have: string) => `Your wallet holds ${have} tTRUST, which is not enough.`,
  wrongNetwork: 'Switch the wallet to Intuition Testnet to sign.',
  sign: (count: number) => `Sign: create ${count} ${count === 1 ? 'atom' : 'atoms'}`,
  signing: 'Waiting for your wallet, then for the transaction…',
  signNote: 'One signature in your wallet. Nothing is deposited for anyone.',
  rejected: 'Not signed. Nothing was sent.',
  failed: (why: string) => `The transaction did not go through: ${why}`,
  done: (created: number, of: number, shares: string) => `Created: the contract now has ${created} of these ${of} atoms. Your shares on them: ${shares}.`,
  doneUnread: 'The transaction is confirmed. Couldn’t read the atoms back right now; press Check again.',
} as const
