/**
 * The reads behind a registry's facts (Etap 17, run B). Asked ONLY of FACTS_HOSTS, with paths and
 * bodies built from name parts that already passed lib/item-address.ts's patterns: an address a
 * person typed is never fetched (SSRF), and no redirect is followed.
 *
 * - The registry's own document (npm's latest version, PyPI's project, GitHub's repository) is
 *   lib/registry-docs.ts's: read once, shared with the category.
 * - npm's release times: the package's full document, read as a stream and only for its top-level
 *   `time` (a popular package's document is tens of megabytes; none of it is kept).
 * - Advisories: OSV, `POST /v1/querybatch` (ids only). Every package asked about in the same moment
 *   goes in one request. Chosen over deps.dev after reading both: OSV is the source deps.dev copies
 *   its advisories from, it answers many packages in one request, and its documentation states no
 *   rate limit (google/osv.dev docs/api, read 2026-12-29).
 * - The repository a package names: one file of that repository (`package.json` in the folder the
 *   package names, `pyproject.toml` or `setup.cfg`), from raw.githubusercontent.com, to see whether
 *   the repository names the package back.
 *
 * Cached like the category reads (6 h, 24 h at most). A failed read throws inside and is never kept;
 * to a caller it is `null` in the parts, which lib/registry-facts.ts prints as "unread".
 */

import { completeReadCache, SERVER_CACHE_CEILING, SERVER_CACHE_TTL } from './server-cache'
import { parseItemAddress, type ItemExistenceRef } from './item-address'
import {
  askable, GITHUB_PART, loadRegistryDoc, NPM_PART, PYPI_PART, refKey, type FetchLike, type GithubDoc, type RegistryDoc,
} from './registry-docs'
import { loadRepo, type RepoAnswer } from './repo-read'
import { factsOf, githubRepoOf, isSecurityHold, NO_FACTS, pypiName, pypiRepoOf, type FactsParts, type FactsView } from './registry-facts'

/** The only hosts a fact is read from. Checked on every request. */
export const FACTS_HOSTS = ['api.github.com', 'registry.npmjs.org', 'pypi.org', 'raw.githubusercontent.com', 'api.osv.dev'] as const
/** The advisory source, and the one path asked of it. */
export const OSV_QUERY_URL = 'https://api.osv.dev/v1/querybatch'

const TIMEOUT_MS = 8_000
const USER_AGENT = 'agentscore-registry-facts'
/** A package's full npm document is read up to here (next's is 32 MB on 2026-12-29); past it the times are unread. */
const NPM_DOCUMENT_BYTES = 96 * 1024 * 1024
const FILE_BYTES = 256 * 1024
const OSV_BYTES = 2 * 1024 * 1024
/** OSV takes many queries in one request; ours go in groups of this many. */
const OSV_BATCH = 100
/** How long a query waits for others to share its request. */
const OSV_WAIT_MS = 15

export class FactsReadError extends Error {}

function allowed(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && (FACTS_HOSTS as readonly string[]).includes(u.hostname)
  } catch {
    return false
  }
}

async function ask(fetchImpl: FetchLike, url: string, init: { method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string } = {}): Promise<Response> {
  if (!allowed(url)) throw new FactsReadError(`not a facts host: ${url}`)
  try {
    return await fetchImpl(url, {
      method: init.method ?? 'GET', headers: { 'user-agent': USER_AGENT, ...init.headers }, body: init.body,
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (err) {
    throw new FactsReadError(`request failed: ${err instanceof Error ? err.message : String(err)}`)
  }
}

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
      throw new FactsReadError('answer too long')
    }
    out += decoder.decode(value, { stream: true })
  }
  return out + decoder.decode()
}

// ─── npm's release times ──────────────────────────────────────────────────────

/**
 * The value of one top-level key of a JSON object that arrives in pieces, as its own JSON text;
 * null = the object ended without it. Nothing else of the document is kept: strings and nested
 * values are walked, not stored. Pure (fed chunk by chunk), so it is tested without a network.
 */
export function topLevelValueScanner(wanted: string): { feed: (chunk: string) => boolean; value: () => string | null } {
  let depth = 0
  let inString = false
  let escaped = false
  /** The text of the string being read at depth 1 (a key, or a short value), up to a few characters past `wanted`. */
  let current = ''
  let lastString: string | null = null
  /** At depth 1: the last string was followed by a colon, so it was a key. */
  let key: string | null = null
  let capturing = false
  let captured = ''
  let found: string | null = null
  const keep = wanted.length + 2

  const feed = (chunk: string): boolean => {
    for (let i = 0; i < chunk.length && found === null; i++) {
      const c = chunk[i]
      if (capturing) captured += c
      if (inString) {
        if (escaped) escaped = false
        else if (c === '\\') escaped = true
        else if (c === '"') {
          inString = false
          if (depth === 1 && !capturing) lastString = current
        } else if (depth === 1 && !capturing && current.length < keep) current += c
        continue
      }
      if (c === '"') {
        inString = true
        current = ''
      } else if (c === ':' && depth === 1) {
        key = lastString
      } else if (c === '{' || c === '[') {
        if (depth === 1 && key === wanted && !capturing) {
          capturing = true
          captured = c
        }
        depth++
      } else if (c === '}' || c === ']') {
        depth--
        if (capturing && depth === 1) {
          found = captured
          capturing = false
        }
      } else if (c === ',' && depth === 1) {
        key = null
        lastString = null
      }
    }
    return found !== null
  }
  return { feed, value: () => found }
}

/** The earliest and the latest release in npm's own `time` map (`created` and `modified` are the document's, not a release's). */
export function npmTimesOf(time: unknown): { firstReleaseAt: string | null; lastReleaseAt: string | null } {
  let first: number | null = null
  let last: number | null = null
  const entries = time && typeof time === 'object' ? Object.entries(time as Record<string, unknown>) : []
  for (const [version, at] of entries) {
    if (version === 'modified' || version === 'unpublished') continue
    const t = typeof at === 'string' ? Date.parse(at) : NaN
    if (!Number.isFinite(t)) continue
    if (first === null || t < first) first = t
    if (version !== 'created' && (last === null || t > last)) last = t
  }
  return { firstReleaseAt: first === null ? null : new Date(first).toISOString(), lastReleaseAt: last === null ? null : new Date(last).toISOString() }
}

/** npm's times for a package. Throws when the read failed; a package that is not there has none. */
export async function readNpmTimes(name: string, fetchImpl: FetchLike = fetch): Promise<{ firstReleaseAt: string | null; lastReleaseAt: string | null }> {
  if (!NPM_PART.test(name)) throw new FactsReadError('not an npm name')
  const res = await ask(fetchImpl, `https://registry.npmjs.org/${name.replace('/', '%2f')}`, { headers: { accept: 'application/json' } })
  if (res.status === 404) {
    res.body?.cancel().catch(() => {})
    return { firstReleaseAt: null, lastReleaseAt: null }
  }
  if (res.status !== 200) {
    res.body?.cancel().catch(() => {})
    throw new FactsReadError(`npm answered ${res.status}`)
  }
  const scanner = topLevelValueScanner('time')
  const reader = res.body?.getReader()
  if (!reader) scanner.feed(await res.text())
  else {
    const decoder = new TextDecoder()
    let seen = 0
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        seen += value.byteLength
        if (seen > NPM_DOCUMENT_BYTES) throw new FactsReadError('npm document too long')
        if (scanner.feed(decoder.decode(value, { stream: true }))) break
      }
    } catch (err) {
      throw err instanceof FactsReadError ? err : new FactsReadError(`npm document cut off: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      reader.cancel().catch(() => {})
    }
  }
  const raw = scanner.value()
  if (raw === null) throw new FactsReadError('npm document has no times')
  try {
    return npmTimesOf(JSON.parse(raw))
  } catch {
    throw new FactsReadError('npm times unreadable')
  }
}

export const loadNpmTimes = completeReadCache(
  'npm-times',
  async (name: string) => ({ value: await readNpmTimes(name), complete: true }),
  { revalidate: SERVER_CACHE_TTL.itemDeclared, hardCeilingSeconds: SERVER_CACHE_CEILING.itemDeclared, tags: () => [] },
)

// ─── Advisories (OSV) ─────────────────────────────────────────────────────────

export interface OsvQuery { ecosystem: 'npm' | 'PyPI'; name: string; version: string }
export interface OsvAnswer { ids: string[]; more: boolean }

/** A version as a registry writes one: nothing else goes into a request. */
const VERSION = /^[A-Za-z0-9][A-Za-z0-9.+!_-]{0,99}$/

const validQuery = (q: OsvQuery): boolean => (q.ecosystem === 'npm' ? NPM_PART : PYPI_PART).test(q.name) && VERSION.test(q.version)

/** One request to OSV for many packages. Its answers are in the order of the questions. Throws when the read failed. */
export async function readAdvisories(queries: readonly OsvQuery[], fetchImpl: FetchLike = fetch): Promise<OsvAnswer[]> {
  if (queries.length === 0) return []
  if (queries.length > OSV_BATCH || !queries.every(validQuery)) throw new FactsReadError('not an OSV query')
  const body = JSON.stringify({ queries: queries.map((q) => ({ package: { name: q.name, ecosystem: q.ecosystem }, version: q.version })) })
  const res = await ask(fetchImpl, OSV_QUERY_URL, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body })
  if (res.status !== 200) {
    res.body?.cancel().catch(() => {})
    throw new FactsReadError(`OSV answered ${res.status}`)
  }
  let parsed: { results?: unknown }
  try {
    parsed = JSON.parse(await textUpTo(res, OSV_BYTES)) as { results?: unknown }
  } catch (err) {
    throw err instanceof FactsReadError ? err : new FactsReadError('OSV answer unreadable')
  }
  const results = Array.isArray(parsed.results) ? parsed.results : null
  if (!results || results.length !== queries.length) throw new FactsReadError('OSV answer does not match the questions')
  return results.map((r) => {
    const vulns = Array.isArray((r as { vulns?: unknown })?.vulns) ? ((r as { vulns: unknown[] }).vulns) : []
    const ids = vulns.map((v) => (v as { id?: unknown })?.id).filter((id): id is string => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9:._-]{0,79}$/.test(id))
    return { ids: Array.from(new Set(ids)), more: typeof (r as { next_page_token?: unknown })?.next_page_token === 'string' }
  })
}

const osvKey = (q: OsvQuery) => `${q.ecosystem}|${q.name.toLowerCase()}|${q.version}`
const queryOfKey = (key: string): OsvQuery => {
  const [ecosystem, name, version] = key.split('|')
  return { ecosystem: ecosystem as OsvQuery['ecosystem'], name, version }
}

interface OsvQueue { waiting: Map<string, Array<{ resolve: (a: OsvAnswer) => void; reject: (e: unknown) => void }>>; timer: ReturnType<typeof setTimeout> | null }

/** The queries waiting to share a request: the process's, not a module instance's (`next dev` evaluates a module per route). */
function osvQueue(): OsvQueue {
  const g = globalThis as { __agentscoreOsvQueue?: OsvQueue }
  return (g.__agentscoreOsvQueue ??= { waiting: new Map(), timer: null })
}

async function flushOsv(): Promise<void> {
  const queue = osvQueue()
  queue.timer = null
  const batch = [...queue.waiting.entries()]
  queue.waiting.clear()
  for (let i = 0; i < batch.length; i += OSV_BATCH) {
    const group = batch.slice(i, i + OSV_BATCH)
    try {
      const answers = await readAdvisories(group.map(([key]) => queryOfKey(key)))
      group.forEach(([, waiters], n) => waiters.forEach((w) => w.resolve(answers[n])))
    } catch (err) {
      group.forEach(([, waiters]) => waiters.forEach((w) => w.reject(err)))
    }
  }
}

/** One package's advisories, asked together with every other package asked about in the same moment. */
function askOsvTogether(key: string): Promise<OsvAnswer> {
  const queue = osvQueue()
  return new Promise<OsvAnswer>((resolve, reject) => {
    const waiters = queue.waiting.get(key) ?? []
    waiters.push({ resolve, reject })
    queue.waiting.set(key, waiters)
    queue.timer ??= setTimeout(() => { void flushOsv() }, OSV_WAIT_MS)
  })
}

export const loadAdvisories = completeReadCache(
  'osv-advisories',
  async (key: string) => ({ value: await askOsvTogether(key), complete: true }),
  { revalidate: SERVER_CACHE_TTL.itemDeclared, hardCeilingSeconds: SERVER_CACHE_CEILING.itemDeclared, tags: () => [] },
)

// ─── Does the repository name the package back? ───────────────────────────────

/** A folder inside a repository, as a package names it: plain folder names only, a few levels. */
export function safeFolder(raw: string | null | undefined): string | null {
  const parts = (raw ?? '').replace(/^\.\//, '').replace(/\/+$/, '').split('/').filter((p) => p !== '')
  if (parts.length === 0 || parts.length > 6) return null
  return parts.every((p) => /^[A-Za-z0-9._-]{1,100}$/.test(p) && !/^\.+$/.test(p)) ? parts.join('/') : null
}

/** One file of a repository; null = it is not there. Throws when the read failed. */
async function readRepoFile(owner: string, repo: string, path: string, fetchImpl: FetchLike): Promise<string | null> {
  if (!GITHUB_PART.test(owner) || !GITHUB_PART.test(repo) || /^\.+$/.test(owner) || /^\.+$/.test(repo)) throw new FactsReadError('not a GitHub name')
  const res = await ask(fetchImpl, `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/${path}`)
  if (res.status === 404) {
    res.body?.cancel().catch(() => {})
    return null
  }
  if (res.status !== 200) {
    res.body?.cancel().catch(() => {})
    throw new FactsReadError(`GitHub answered ${res.status}`)
  }
  return textUpTo(res, FILE_BYTES)
}

/** The `name` of one table of a TOML or INI file: the first `name = …` after `[table]` and before the next table. */
export function nameInTable(text: string, table: string): string | null {
  let inside = false
  for (const line of text.split(/\r?\n/)) {
    const header = /^\s*\[\s*([^\]]+?)\s*\]\s*(?:#.*)?$/.exec(line)
    if (header) {
      inside = header[1] === table
      continue
    }
    const m = inside ? /^\s*name\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s#;]+))/.exec(line) : null
    if (m) return (m[1] ?? m[2] ?? m[3] ?? '').trim() || null
  }
  return null
}

/** What a repository's own file says its package is. `root`: the file is a workspace's root, not a package to publish. */
export interface RepoNames { name: string | null; root: boolean }

/** `kind|owner/repo|folder` → the package that repository's own file names; `name: null` = it names none there. */
export async function readRepoNames(key: string, fetchImpl: FetchLike = fetch): Promise<RepoNames> {
  const [kind, repoPath, folder = ''] = key.split('|')
  const [owner, repo] = (repoPath ?? '').split('/')
  if (kind === 'npm') {
    const dir = folder ? safeFolder(folder) : null
    if (folder && !dir) throw new FactsReadError('not a folder')
    const text = await readRepoFile(owner, repo, `${dir ? `${dir}/` : ''}package.json`, fetchImpl)
    if (text === null) return { name: null, root: false }
    try {
      const json = JSON.parse(text) as { name?: unknown; private?: unknown; workspaces?: unknown }
      return { name: typeof json.name === 'string' && json.name.trim() ? json.name.trim().slice(0, 214) : null, root: json.private === true || json.workspaces != null }
    } catch {
      return { name: null, root: false }
    }
  }
  if (kind === 'pypi') {
    const toml = await readRepoFile(owner, repo, 'pyproject.toml', fetchImpl)
    const fromToml = toml ? nameInTable(toml, 'project') ?? nameInTable(toml, 'tool.poetry') : null
    if (fromToml) return { name: fromToml.slice(0, 214), root: false }
    const cfg = await readRepoFile(owner, repo, 'setup.cfg', fetchImpl)
    const fromCfg = cfg ? nameInTable(cfg, 'metadata') : null
    // A pyproject.toml with no project name is a workspace's root, or a build file: it names no package of its own.
    return { name: fromCfg ? fromCfg.slice(0, 214) : null, root: toml !== null && !fromCfg }
  }
  throw new FactsReadError(`unknown kind: ${kind}`)
}

export const loadRepoNames = completeReadCache(
  'repo-names-package',
  async (key: string) => ({ value: await readRepoNames(key), complete: true }),
  { revalidate: SERVER_CACHE_TTL.itemDeclared, hardCeilingSeconds: SERVER_CACHE_CEILING.itemDeclared, tags: () => [] },
)

const sameName = (kind: 'npm' | 'pypi', a: string, b: string): boolean => (kind === 'pypi' ? pypiName(a) === pypiName(b) : a.toLowerCase() === b.toLowerCase())

export interface FactsDeps {
  doc?: (key: string) => Promise<RegistryDoc>
  times?: (name: string) => Promise<{ firstReleaseAt: string | null; lastReleaseAt: string | null }>
  advisories?: (key: string) => Promise<OsvAnswer>
  repoNames?: (key: string) => Promise<RepoNames>
  /** The map's own read of a repository (lib/repo-read.ts): the names its package files declare. */
  repo?: (key: string) => Promise<RepoAnswer>
}

/**
 * Does the repository a package names name the package back? One file first: the `package.json` in
 * the folder the package names (`pyproject.toml`, then `setup.cfg`, for PyPI). When that file is a
 * workspace's root or is not there, the map's own read of the repository says which packages its
 * files declare (lib/repo-read.ts, the same kept answer the map uses).
 *
 * `confirmed: null` = it could not be read. `names`: the other package the file names, only when
 * that file is a package of its own: a workspace's root says nothing against this one.
 */
async function repositoryOf(kind: 'npm' | 'pypi', name: string, address: string, folder: string | null, deps: FactsDeps): Promise<NonNullable<FactsParts['repository']>> {
  const repoPath = address.slice('github.com/'.length)
  let said: RepoNames
  try {
    said = await (deps.repoNames ?? loadRepoNames)(`${kind}|${repoPath}|${kind === 'npm' ? safeFolder(folder) ?? '' : ''}`)
  } catch {
    return { address, confirmed: null, names: null }
  }
  if (said.name && sameName(kind, said.name, name)) return { address, confirmed: true, names: null }
  if (said.name && !said.root) return { address, confirmed: false, names: said.name }
  try {
    const repo = await (deps.repo ?? loadRepo)(repoPath.toLowerCase())
    if (repo.status === 'read') {
      const declared = repo.declares[kind].some((n) => sameName(kind, n, name))
      if (declared) return { address, confirmed: true, names: null }
      // GitHub did not answer for part of it: not read. Read, but not every folder looked into: not known, and said so.
      if (repo.mainOnly || repo.unreadFiles.length > 0) return { address, confirmed: null, names: null }
      const whole = repo.moreFiles === 0 && repo.moreFolders === 0 && repo.deeper === 0
      return whole ? { address, confirmed: false, names: null } : { address, confirmed: null, names: null, looked: true }
    }
    if (repo.status === 'no-files' || repo.status === 'missing') return { address, confirmed: false, names: null }
    return { address, confirmed: null, names: null }
  } catch {
    return { address, confirmed: null, names: null }
  }
}

/**
 * What the reads bring back for one registry name. `full: false` asks only the registry's own
 * document and OSV (one request each at most, both shared): what the map's marks need. Never throws.
 */
export async function factsPartsOf(ref: ItemExistenceRef, full: boolean, deps: FactsDeps = {}): Promise<FactsParts> {
  if (!askable(ref)) return { ref, doc: null }
  const doc = await (deps.doc ?? loadRegistryDoc)(refKey(ref)).catch(() => null)
  if (!doc || !doc.found || doc.source === 'github') return { ref, doc }

  const kind = doc.source
  const name = (ref as { name: string }).name
  const hold = doc.source === 'npm' && isSecurityHold(doc)
  const repoAddress = hold ? null : doc.source === 'npm' ? githubRepoOf(doc.repository?.url) : pypiRepoOf(doc.urls)
  const query: OsvQuery | null = doc.version ? { ecosystem: kind === 'npm' ? 'npm' : 'PyPI', name, version: doc.version } : null
  const [advisories, times, repository] = await Promise.all([
    query && validQuery(query) ? (deps.advisories ?? loadAdvisories)(osvKey(query)).catch(() => null) : undefined,
    full && kind === 'npm' ? (deps.times ?? loadNpmTimes)(name.toLowerCase()).catch(() => null) : undefined,
    full && repoAddress ? repositoryOf(kind, name, repoAddress, doc.source === 'npm' ? doc.repository?.directory ?? null : null, deps) : undefined,
  ])
  let repositoryDoc: GithubDoc | null | undefined
  if (repository?.confirmed) {
    const [owner, repo] = repository.address.slice('github.com/'.length).split('/')
    repositoryDoc = await (deps.doc ?? loadRegistryDoc)(refKey({ host: 'github', owner, repo })).then((d) => (d.source === 'github' ? d : null)).catch(() => null)
  }
  return { ref, doc, advisories, times, repository, repositoryDoc }
}

/**
 * Many addresses at once (a config check, a batch): every registry document first, then every
 * advisory question in the same moment, so OSV gets one request for all of them. What it reads is
 * kept by the caches the single reads use; nothing is returned and nothing is thrown.
 */
export async function warmFacts(addresses: readonly string[], deps: FactsDeps = {}): Promise<void> {
  const refs = addresses.map(registryRefOf).filter((r): r is ItemExistenceRef => r !== null && askable(r))
  const docs = await Promise.all(refs.map((ref) => (deps.doc ?? loadRegistryDoc)(refKey(ref)).catch(() => null)))
  await Promise.all(docs.map((doc, i) => {
    const ref = refs[i]
    if (!doc?.found || doc.source === 'github' || ref.host === 'github' || !doc.version) return null
    const query: OsvQuery = { ecosystem: doc.source === 'npm' ? 'npm' : 'PyPI', name: ref.name, version: doc.version }
    return validQuery(query) ? (deps.advisories ?? loadAdvisories)(osvKey(query)).catch(() => null) : null
  }))
}

/** The registry name behind an address; null = no registry stands behind it. */
export function registryRefOf(address: string | null | undefined): ItemExistenceRef | null {
  const parsed = parseItemAddress(address ?? '')
  return parsed.status === 'item' ? parsed.item.existence : null
}

/** What a thing's registry says, by its address. Never throws: a failed read is `unread` in the facts. */
export async function factsOfAddress(address: string | null | undefined, full: boolean = true, deps: FactsDeps = {}, now: number = Date.now()): Promise<FactsView & { parts: FactsParts | null }> {
  const ref = registryRefOf(address)
  if (!ref) return { facts: NO_FACTS, warnings: [], parts: null }
  const parts = await factsPartsOf(ref, full, deps)
  return { ...factsOf(parts, now), parts }
}

/**
 * The package a repository's own file names, when that package names the repository back; null =
 * none, or it could not be read. The other half of `repository.confirmed`, asked from the repository.
 */
export async function packageOfRepo(owner: string, repo: string, deps: FactsDeps = {}): Promise<string | null> {
  const here = `github.com/${owner}/${repo}`.toLowerCase()
  for (const kind of ['npm', 'pypi'] as const) {
    try {
      const said = await (deps.repoNames ?? loadRepoNames)(`${kind}|${owner}/${repo}|`)
      if (!said.name || said.root || !(kind === 'npm' ? NPM_PART : PYPI_PART).test(said.name)) continue
      const doc = await (deps.doc ?? loadRegistryDoc)(refKey({ host: kind, name: said.name }))
      if (!doc.found) continue
      const names = doc.source === 'npm' ? (doc.repository?.directory ? null : githubRepoOf(doc.repository?.url)) : doc.source === 'pypi' ? pypiRepoOf(doc.urls) : null
      if (names?.toLowerCase() === here) return kind === 'npm' ? `npmjs.com/package/${said.name}` : `pypi.org/project/${said.name}`
    } catch {
      // Not read: no package is named on a guess.
    }
  }
  return null
}
