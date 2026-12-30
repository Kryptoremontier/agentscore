/**
 * What a registry says about a thing, read once and shared (Etap 17, run B): the category (Etap 14c)
 * and the registry's facts both come from this one document, so neither costs a request of its own.
 *
 * Asked ONLY of three fixed hosts (the GitHub API, the npm registry, PyPI) with a path built from
 * name parts that already passed lib/item-address.ts's patterns. An address a person typed is never
 * fetched (SSRF): a website, an MCP server URL or a Docker image has no document here.
 *
 * Only what is used is kept (a PyPI answer can be megabytes of release files): the declared words,
 * and what the registry itself marks: deprecated, a placeholder, yanked, archived, and dates.
 *
 * Reads wait their turn in one queue (lib/registry-queue.ts), and go through the complete-reads cache (lib/server-cache.ts): 24 h at most, kept in the snapshot
 * store, and a failed read is never stored. GitHub's limit is respected: GITHUB_TOKEN when it is set,
 * and after GitHub says the limit is reached, no request is sent to it until the reset time it named.
 */

import { completeReadCache, SERVER_CACHE_CEILING, SERVER_CACHE_TTL, SNAPSHOT_VERSION } from './server-cache'
import { inRegistryQueue, isTimeout } from './registry-queue'
import type { ItemExistenceRef } from './item-address'

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>

/** The only hosts this module may request. Checked on every request, a redirect included. */
export const REGISTRY_HOSTS = ['api.github.com', 'registry.npmjs.org', 'pypi.org'] as const

const TIMEOUT_MS = 6_000
const USER_AGENT = 'agentscore-item-category'
/** At most this many declared words are kept from one source, each at most WORD_MAX characters. */
const WORDS_MAX = 40
const WORD_MAX = 80
/** A registry's own message is kept this long at most here; what is shown is cut again (lib/registry-facts.ts). */
const MESSAGE_MAX = 600
/** At most this many of a package's dependencies are kept. */
const NEEDS_MAX = 300
/** How much of a PyPI answer is read: its list of release files grows with every release. */
const PYPI_BYTES = 24 * 1024 * 1024

export type GithubDoc =
  | { source: 'github'; found: false }
  | {
      source: 'github'; found: true
      /** GitHub's own spelling (`Owner/Repo`), after a rename too; null = the answer did not carry one. */
      fullName: string | null
      words: string[]
      /** null = the answer did not say (never read as "not archived"). */
      archived: boolean | null
      createdAt: string | null
      pushedAt: string | null
    }

export type NpmDoc =
  | { source: 'npm'; found: false }
  | {
      source: 'npm'; found: true
      words: string[]
      /** The latest version (the `latest` dist-tag). */
      version: string | null
      /** The registry's own deprecation message for that version; null = not deprecated. */
      deprecated: string | null
      description: string | null
      /** What the package names as its repository, as it wrote it. */
      repository: { url: string; directory: string | null } | null
      /** The packages the latest version names in `dependencies` and `peerDependencies`, lowercased (lib/map-families.ts). */
      needs: string[]
    }

export type PypiDoc =
  | { source: 'pypi'; found: false }
  | {
      source: 'pypi'; found: true
      words: string[]
      version: string | null
      /** The latest release is yanked (PEP 592), with the reason its maintainers gave. */
      yanked: boolean
      yankedReason: string | null
      /** Every address the project lists (`project_urls`, then `home_page`), in its own order. */
      urls: Array<{ label: string; url: string }>
      /** The earliest and the latest upload among its release files; null = it lists none. */
      firstReleaseAt: string | null
      lastReleaseAt: string | null
      /** PyPI's own "Development Status :: 7 - Inactive" classifier. */
      inactive: boolean
      /** The accounts PyPI lists as its owners and maintainers today, lowercased (an organization as `org:<name>`); null = it lists none. */
      maintainers: string[] | null
    }

export type RegistryDoc = GithubDoc | NpmDoc | PypiDoc

function allowed(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && (REGISTRY_HOSTS as readonly string[]).includes(u.hostname)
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

export class RegistryReadError extends Error {}

const WHO: Record<string, string> = { 'api.github.com': 'GitHub', 'registry.npmjs.org': 'npm', 'pypi.org': 'PyPI' }
/** Why a body could not be read. Our own time limit is named as what it is: the registry's answer was not at fault. */
const unreadable = (who: string, err: unknown): RegistryReadError =>
  (err instanceof RegistryReadError ? err : new RegistryReadError(isTimeout(err) ? `${who} not read in ${TIMEOUT_MS / 1000} s` : `${who} answer unreadable`))

async function ask(fetchImpl: FetchLike, url: string, headers: Record<string, string>): Promise<Response> {
  if (!allowed(url)) throw new RegistryReadError(`not a registry host: ${url}`)
  try {
    return await fetchImpl(url, { method: 'GET', headers: { 'user-agent': USER_AGENT, ...headers }, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch (err) {
    if (isTimeout(err)) throw unreadable(WHO[new URL(url).hostname], err)
    throw new RegistryReadError(`request failed: ${err instanceof Error ? err.message : String(err)}`)
  }
}

const words = (list: unknown): string[] =>
  (Array.isArray(list) ? list : []).filter((w): w is string => typeof w === 'string' && w.trim() !== '').map((w) => w.trim().slice(0, WORD_MAX)).slice(0, WORDS_MAX)

const text = (v: unknown, max = MESSAGE_MAX): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim().slice(0, max) : null)

/** An ISO time as the registry wrote it, when it is one. */
const isoTime = (v: unknown): string | null => {
  if (typeof v !== 'string') return null
  const at = Date.parse(v)
  return Number.isFinite(at) ? new Date(at).toISOString() : null
}

/** GitHub's REST API: the repository's `topics`, its primary `language`, and what GitHub marks. 404 = nothing there. */
async function github(fetchImpl: FetchLike, owner: string, repo: string, now: () => number): Promise<GithubDoc> {
  const pause = githubPause()
  if (now() < pause.until) throw new RegistryReadError('GitHub rate limit: paused')
  const token = process.env.GITHUB_TOKEN
  const headers = { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) }
  let res = await ask(fetchImpl, `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, headers)
  if ([301, 302, 307].includes(res.status)) {
    const next = res.headers.get('location') ?? ''
    res.body?.cancel().catch(() => {})
    if (!next.startsWith('https://api.github.com/repositories/') && !next.startsWith('https://api.github.com/repos/')) throw new RegistryReadError('GitHub redirect elsewhere')
    res = await ask(fetchImpl, next, headers)
  }
  const remaining = res.headers.get('x-ratelimit-remaining')
  const reset = Number(res.headers.get('x-ratelimit-reset'))
  if (res.status === 403 || res.status === 429 || remaining === '0') {
    // GitHub's own reset time when it named one, else ten minutes.
    pause.until = Number.isFinite(reset) && reset > 0 ? reset * 1000 : now() + 10 * 60_000
    if (res.status !== 200) {
      res.body?.cancel().catch(() => {})
      throw new RegistryReadError(`GitHub answered ${res.status}`)
    }
  }
  if (res.status === 404) {
    res.body?.cancel().catch(() => {})
    return { source: 'github', found: false }
  }
  if (res.status !== 200) {
    res.body?.cancel().catch(() => {})
    throw new RegistryReadError(`GitHub answered ${res.status}`)
  }
  const body = (await res.json().catch((err) => { throw unreadable('GitHub', err) })) as { topics?: unknown; language?: unknown; private?: unknown; archived?: unknown; created_at?: unknown; pushed_at?: unknown; full_name?: unknown } | null
  if (!body) throw new RegistryReadError('GitHub answer unreadable')
  // A private repository says nothing here: nothing of it is kept.
  if (body.private === true) return { source: 'github', found: true, fullName: null, words: [], archived: null, createdAt: null, pushedAt: null }
  return {
    source: 'github', found: true,
    fullName: text(body.full_name, 200),
    words: [...words(body.topics), ...words([body.language])],
    archived: typeof body.archived === 'boolean' ? body.archived : null,
    createdAt: isoTime(body.created_at),
    pushedAt: isoTime(body.pushed_at),
  }
}

/** The npm registry: the latest version's own document. 404 = nothing there. */
async function npm(fetchImpl: FetchLike, name: string): Promise<NpmDoc> {
  const res = await ask(fetchImpl, `https://registry.npmjs.org/${name.replace('/', '%2f')}/latest`, { accept: 'application/json' })
  if (res.status === 404) return { source: 'npm', found: false }
  if (res.status !== 200) throw new RegistryReadError(`npm answered ${res.status}`)
  const body = (await res.json().catch((err) => { throw unreadable('npm', err) })) as { keywords?: unknown; version?: unknown; deprecated?: unknown; description?: unknown; repository?: unknown; dependencies?: unknown; peerDependencies?: unknown } | null
  if (!body) throw new RegistryReadError('npm answer unreadable')
  const repo = body.repository
  const url = typeof repo === 'string' ? text(repo, 300) : text((repo as { url?: unknown } | null)?.url, 300)
  const directory = typeof repo === 'object' && repo ? text((repo as { directory?: unknown }).directory, 200) : null
  return {
    source: 'npm', found: true,
    words: words(body.keywords),
    version: text(body.version, 100),
    deprecated: text(body.deprecated),
    description: text(body.description, 300),
    repository: url ? { url, directory } : null,
    needs: needsOf(body.dependencies, body.peerDependencies),
  }
}

/** The names two dependency lists hold: only what is a package's name, each once. */
function needsOf(...lists: unknown[]): string[] {
  const names = lists.flatMap((l) => (l && typeof l === 'object' && !Array.isArray(l) ? Object.keys(l) : []))
  return [...new Set(names.filter((n) => n.length <= 214 && NPM_PART.test(n)).map((n) => n.toLowerCase()))].slice(0, NEEDS_MAX)
}

/** A body's text, read up to a limit; past it the read is a failed read (never a part of an answer). */
async function textUpTo(res: Response, limit: number): Promise<string> {
  const reader = res.body?.getReader()
  if (!reader) return res.text()
  const decoder = new TextDecoder()
  let out = ''
  let seen = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    seen += value.byteLength
    if (seen > limit) {
      reader.cancel().catch(() => {})
      throw new RegistryReadError('answer too long')
    }
    out += decoder.decode(value, { stream: true })
  }
  return out + decoder.decode()
}

/** PyPI's JSON API: the project's own `info`, and when its release files were uploaded. 404 = nothing there. */
async function pypi(fetchImpl: FetchLike, name: string): Promise<PypiDoc> {
  const res = await ask(fetchImpl, `https://pypi.org/pypi/${name}/json`, { accept: 'application/json' })
  if (res.status === 404) return { source: 'pypi', found: false }
  if (res.status !== 200) throw new RegistryReadError(`PyPI answered ${res.status}`)
  let body: { info?: Record<string, unknown>; releases?: unknown; ownership?: unknown } | null
  try {
    body = JSON.parse(await textUpTo(res, PYPI_BYTES)) as typeof body
  } catch (err) {
    throw unreadable('PyPI', err)
  }
  const info = body?.info
  if (!info) throw new RegistryReadError('PyPI answer unreadable')
  const classifiers = words(info.classifiers)
  const topics = classifiers.filter((c) => c.startsWith('Topic ::')).map((c) => c.slice('Topic ::'.length).trim())
  const kw = typeof info.keywords === 'string' ? info.keywords : ''
  const keywords = kw.includes(',') ? kw.split(',') : kw.split(/\s+/)
  const urls: Array<{ label: string; url: string }> = []
  const listed = info.project_urls && typeof info.project_urls === 'object' ? Object.entries(info.project_urls as Record<string, unknown>) : []
  for (const [label, url] of [...listed, ['Homepage', info.home_page] as [string, unknown]]) {
    const u = text(url, 300)
    if (u && urls.length < 20) urls.push({ label: label.slice(0, 60), url: u })
  }
  let first: number | null = null
  let last: number | null = null
  const releases = body?.releases && typeof body.releases === 'object' ? Object.values(body.releases as Record<string, unknown>) : []
  for (const files of releases) {
    for (const file of Array.isArray(files) ? files : []) {
      const at = Date.parse(String((file as { upload_time_iso_8601?: unknown })?.upload_time_iso_8601 ?? ''))
      if (!Number.isFinite(at)) continue
      if (first === null || at < first) first = at
      if (last === null || at > last) last = at
    }
  }
  return {
    source: 'pypi', found: true,
    words: words([...topics, ...keywords]),
    version: text(info.version, 100),
    yanked: info.yanked === true,
    yankedReason: text(info.yanked_reason),
    urls,
    firstReleaseAt: first === null ? null : new Date(first).toISOString(),
    lastReleaseAt: last === null ? null : new Date(last).toISOString(),
    inactive: classifiers.some((c) => /^Development Status :: 7 - Inactive$/i.test(c)),
    maintainers: pypiOwners(body?.ownership),
  }
}

/** PyPI's `ownership`: who holds a role on the project, and the organization it belongs to. */
function pypiOwners(raw: unknown): string[] | null {
  const o = raw as { organization?: unknown; roles?: unknown } | null | undefined
  const names = (Array.isArray(o?.roles) ? o.roles : []).map((r) => text((r as { user?: unknown } | null)?.user, 100)).filter((u): u is string => u !== null)
  const org = text(o?.organization, 100)
  const all = [...names.slice(0, 200), ...(org ? [`org:${org}`] : [])].map((n) => n.toLowerCase())
  return all.length > 0 ? all : null
}

// The only characters a name part may put in a path here (the parser's own patterns, checked again at the door).
export const GITHUB_PART = /^[A-Za-z0-9._-]{1,100}$/
export const NPM_PART = /^(?:@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]*$/i
export const PYPI_PART = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/i

/** May this name be put in a request to its registry? */
export function askable(ref: ItemExistenceRef): boolean {
  if (ref.host === 'github') return GITHUB_PART.test(ref.owner) && GITHUB_PART.test(ref.repo) && !/^\.+$/.test(ref.owner) && !/^\.+$/.test(ref.repo)
  return (ref.host === 'npm' ? NPM_PART : PYPI_PART).test(ref.name)
}

/** One registry's document. Throws when the read failed or the name is not one we ask about. */
export async function readRegistryDoc(ref: ItemExistenceRef, fetchImpl: FetchLike = fetch, now: () => number = Date.now): Promise<RegistryDoc> {
  if (!askable(ref)) throw new RegistryReadError(ref.host === 'github' ? 'not a GitHub name' : ref.host === 'npm' ? 'not an npm name' : 'not a PyPI name')
  if (ref.host === 'github') return github(fetchImpl, ref.owner, ref.repo, now)
  return ref.host === 'npm' ? npm(fetchImpl, ref.name) : pypi(fetchImpl, ref.name)
}

/** The cache's argument: one string per source (lowercased: GitHub and the registries fold case). */
export function refKey(ref: ItemExistenceRef): string {
  return (ref.host === 'github' ? `github:${ref.owner}/${ref.repo}` : `${ref.host}:${ref.name}`).toLowerCase()
}

export function refOfKey(key: string): ItemExistenceRef {
  const [host, rest] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)]
  if (host === 'github') {
    const [owner, repo] = rest.split('/')
    return { host: 'github', owner, repo }
  }
  if (host === 'npm' || host === 'pypi') return { host, name: rest }
  throw new RegistryReadError(`unknown source key: ${key}`)
}

/** One registry's document, cached: 24 h at most, kept in the snapshot store. A failed read throws and is never stored. */
export const loadRegistryDoc = completeReadCache(
  'registry-doc',
  async (key: string) => ({ value: await inRegistryQueue(() => readRegistryDoc(refOfKey(key))), complete: true }),
  { ownRefill: true, revalidate: SERVER_CACHE_TTL.itemDeclared, hardCeilingSeconds: SERVER_CACHE_CEILING.itemDeclared, snapshot: SNAPSHOT_VERSION.itemDeclared, tags: () => [] },
)
