/**
 * The reads behind a category (Etap 14c): what a thing says about itself, asked ONLY of fixed hosts —
 * the GitHub API, the npm registry, PyPI — with a path built from name parts that already passed
 * lib/item-address.ts's patterns. An address a person typed is never fetched (SSRF): a website, an MCP
 * server URL or a Docker image has no source here. The mapping is pure: lib/item-category.ts.
 *
 * Reads go through the complete-reads cache (lib/server-cache.ts): 24 h at most, kept in the
 * snapshot store, and a failed read is never stored (the card says "couldn't read its category").
 * GitHub's limit is respected: GITHUB_TOKEN when it is set, and after GitHub says the limit is
 * reached, no request is sent to it until the reset time it named.
 */

import { completeReadCache, SERVER_CACHE_CEILING, SERVER_CACHE_TTL, SNAPSHOT_VERSION } from './server-cache'
import { parseItemAddress, type ItemExistenceRef } from './item-address'
import { categoryOf, type CategoryView, type DeclaredWords } from './item-category'
import { ourCategoryOf } from './seed-items'

type FetchLike = (url: string, init: RequestInit) => Promise<Response>

/** The only hosts this module may request. Checked on every request, a redirect included. */
export const CATEGORY_HOSTS = ['api.github.com', 'registry.npmjs.org', 'pypi.org'] as const

const TIMEOUT_MS = 6_000
const USER_AGENT = 'agentscore-item-category'
/** At most this many declared words are kept from one source, each at most WORD_MAX characters. */
const WORDS_MAX = 40
const WORD_MAX = 80

function allowed(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && (CATEGORY_HOSTS as readonly string[]).includes(u.hostname)
  } catch {
    return false
  }
}

/** Until when GitHub is not asked (epoch ms), per server process: set when GitHub says its limit is reached. */
function githubPause(): { until: number } {
  const g = globalThis as { __agentscoreGithubPause?: { until: number } }
  return (g.__agentscoreGithubPause ??= { until: 0 })
}

/** Tests only. */
export function resetGithubPauseForTests(): void {
  githubPause().until = 0
}

class CategoryReadError extends Error {}

async function ask(fetchImpl: FetchLike, url: string, headers: Record<string, string>): Promise<Response> {
  if (!allowed(url)) throw new CategoryReadError(`not a category host: ${url}`)
  try {
    return await fetchImpl(url, { method: 'GET', headers: { 'user-agent': USER_AGENT, ...headers }, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch (err) {
    throw new CategoryReadError(`request failed: ${err instanceof Error ? err.message : String(err)}`)
  }
}

const words = (list: unknown): string[] =>
  (Array.isArray(list) ? list : []).filter((w): w is string => typeof w === 'string' && w.trim() !== '').map((w) => w.trim().slice(0, WORD_MAX)).slice(0, WORDS_MAX)

/** GitHub's REST API: the repository's `topics` and its primary `language`. 404 = nothing to read. */
async function github(fetchImpl: FetchLike, owner: string, repo: string, now: () => number): Promise<DeclaredWords> {
  const pause = githubPause()
  if (now() < pause.until) throw new CategoryReadError('GitHub rate limit: paused')
  const token = process.env.GITHUB_TOKEN
  const headers = { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) }
  let res = await ask(fetchImpl, `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, headers)
  if ([301, 302, 307].includes(res.status)) {
    const next = res.headers.get('location') ?? ''
    res.body?.cancel().catch(() => {})
    if (!next.startsWith('https://api.github.com/repositories/') && !next.startsWith('https://api.github.com/repos/')) throw new CategoryReadError('GitHub redirect elsewhere')
    res = await ask(fetchImpl, next, headers)
  }
  const remaining = res.headers.get('x-ratelimit-remaining')
  const reset = Number(res.headers.get('x-ratelimit-reset'))
  if (res.status === 403 || res.status === 429 || remaining === '0') {
    // GitHub's own reset time when it named one, else ten minutes.
    pause.until = Number.isFinite(reset) && reset > 0 ? reset * 1000 : now() + 10 * 60_000
    if (res.status !== 200) {
      res.body?.cancel().catch(() => {})
      throw new CategoryReadError(`GitHub answered ${res.status}`)
    }
  }
  if (res.status === 404) {
    res.body?.cancel().catch(() => {})
    return { source: 'github', words: [] }
  }
  if (res.status !== 200) {
    res.body?.cancel().catch(() => {})
    throw new CategoryReadError(`GitHub answered ${res.status}`)
  }
  const body = (await res.json().catch(() => null)) as { topics?: unknown; language?: unknown; private?: unknown } | null
  if (!body) throw new CategoryReadError('GitHub answer unreadable')
  if (body.private === true) return { source: 'github', words: [] }
  return { source: 'github', words: [...words(body.topics), ...words([body.language])] }
}

/** The npm registry: the latest version's `keywords`. 404 = nothing to read. */
async function npm(fetchImpl: FetchLike, name: string): Promise<DeclaredWords> {
  const res = await ask(fetchImpl, `https://registry.npmjs.org/${name.replace('/', '%2f')}/latest`, { accept: 'application/json' })
  if (res.status === 404) return { source: 'npm', words: [] }
  if (res.status !== 200) throw new CategoryReadError(`npm answered ${res.status}`)
  const body = (await res.json().catch(() => null)) as { keywords?: unknown } | null
  if (!body) throw new CategoryReadError('npm answer unreadable')
  return { source: 'npm', words: words(body.keywords) }
}

/** PyPI's JSON API: the `Topic ::` classifiers (without "Topic ::") and the keywords. 404 = nothing to read. */
async function pypi(fetchImpl: FetchLike, name: string): Promise<DeclaredWords> {
  const res = await ask(fetchImpl, `https://pypi.org/pypi/${name}/json`, { accept: 'application/json' })
  if (res.status === 404) return { source: 'pypi', words: [] }
  if (res.status !== 200) throw new CategoryReadError(`PyPI answered ${res.status}`)
  const body = (await res.json().catch(() => null)) as { info?: { classifiers?: unknown; keywords?: unknown } } | null
  if (!body?.info) throw new CategoryReadError('PyPI answer unreadable')
  const topics = words(body.info.classifiers).filter((c) => c.startsWith('Topic ::')).map((c) => c.slice('Topic ::'.length).trim())
  const kw = typeof body.info.keywords === 'string' ? body.info.keywords : ''
  const keywords = kw.includes(',') ? kw.split(',') : kw.split(/\s+/)
  return { source: 'pypi', words: words([...topics, ...keywords]) }
}

// The only characters a name part may put in a path here (the parser's own patterns, checked again at the door).
const GITHUB_PART = /^[A-Za-z0-9._-]{1,100}$/
const NPM_PART = /^(?:@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]*$/i
const PYPI_PART = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/i

/** One source's words. Throws when the read failed or the name is not one we ask about. */
export async function readDeclaredWords(ref: ItemExistenceRef, fetchImpl: FetchLike = fetch, now: () => number = Date.now): Promise<DeclaredWords> {
  if (ref.host === 'github') {
    if (!GITHUB_PART.test(ref.owner) || !GITHUB_PART.test(ref.repo) || /^\.+$/.test(ref.owner) || /^\.+$/.test(ref.repo)) throw new CategoryReadError('not a GitHub name')
    return github(fetchImpl, ref.owner, ref.repo, now)
  }
  if (ref.host === 'npm') {
    if (!NPM_PART.test(ref.name)) throw new CategoryReadError('not an npm name')
    return npm(fetchImpl, ref.name)
  }
  if (!PYPI_PART.test(ref.name)) throw new CategoryReadError('not a PyPI name')
  return pypi(fetchImpl, ref.name)
}

/** The cache's argument: one string per source (lowercased: GitHub and the registries fold case). */
export function refKey(ref: ItemExistenceRef): string {
  return (ref.host === 'github' ? `github:${ref.owner}/${ref.repo}` : `${ref.host}:${ref.name}`).toLowerCase()
}

function refOfKey(key: string): ItemExistenceRef {
  const [host, rest] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)]
  if (host === 'github') {
    const [owner, repo] = rest.split('/')
    return { host: 'github', owner, repo }
  }
  if (host === 'npm' || host === 'pypi') return { host, name: rest }
  throw new CategoryReadError(`unknown source key: ${key}`)
}

/** One source's words, cached: 24 h at most, kept in the snapshot store. A failed read throws and is never stored. */
export const loadDeclaredWords = completeReadCache(
  'item-declared',
  async (key: string) => ({ value: await readDeclaredWords(refOfKey(key)), complete: true }),
  { revalidate: SERVER_CACHE_TTL.itemDeclared, hardCeilingSeconds: SERVER_CACHE_CEILING.itemDeclared, snapshot: SNAPSHOT_VERSION.itemDeclared, tags: () => [] },
)

/**
 * The category of a thing named by its address. Never throws: a failed read is `unread`. Our own
 * label is looked up here, by the address, in the seed file and nowhere else (Etap 14d): a caller
 * cannot hand one in, so nothing outside the seed list ever gets it.
 */
export async function categoryOfAddress(address: string): Promise<CategoryView> {
  const parsed = parseItemAddress(address)
  const ref = parsed.status === 'item' ? parsed.item.existence : null
  const ours = ourCategoryOf(address)
  if (!ref) return categoryOf('no-source', ours)
  try {
    return categoryOf(await loadDeclaredWords(refKey(ref)), ours)
  } catch {
    return categoryOf(null, ours)
  }
}

/** Every listed item's category, by its id (lowercased). Each read on its own: one failure is one `unread`. */
export async function categoriesOfItems(items: ReadonlyArray<{ id: string; address: string }>): Promise<Record<string, CategoryView>> {
  const out: Record<string, CategoryView> = {}
  await Promise.all(items.map(async (i) => { out[i.id.toLowerCase()] = await categoryOfAddress(i.address) }))
  return out
}

/**
 * Tags an ERC-8004 registration carries beside its OASF skills that say how to trust or pay it, not
 * what it does: the three trust models of the ERC-8004 spec (`supportedTrust`) and the x402 flag
 * (`x402support`). Read on the 2026-12-15 cohort (e.g. Clawnch: crypto-economic, reputation,
 * tee-attestation, x402). Left out of the category, whole tags only.
 */
export const ERC8004_NOT_WHAT_IT_DOES: readonly string[] = ['reputation', 'crypto-economic', 'tee-attestation', 'x402']

/** An ERC-8004 agent's category from its OASF data (`has tag` skills, `has category` domains); null = that read failed. */
export function categoryOfOasf(declaredSkills: readonly string[] | null, declaredDomains: readonly string[] | null): CategoryView {
  if (declaredSkills === null || declaredDomains === null) return categoryOf(null)
  const said = [...declaredSkills, ...declaredDomains].filter((w) => !ERC8004_NOT_WHAT_IT_DOES.includes(w.trim().toLowerCase()))
  return categoryOf({ source: 'oasf', words: said })
}
