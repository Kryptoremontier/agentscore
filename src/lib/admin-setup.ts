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
export interface SetupAnswer {
  pinger: SetupPinger
  upstash: SetupUpstash
  pinning: { set: PinVariable[] }
  walletConnect: { set: boolean }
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
  car: 'a CAR file holding the one raw block (POST /v3/files, car=true)',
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
} as const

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

/** " Tried: PINATA_JWT with a CAR file… (HTTP 403); …" Only known names and whole-number statuses are printed. */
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
