/**
 * Does the thing behind an address exist? (Etap 10b, plan §5.2.)
 *
 * Asked ONLY of three fixed hosts — GitHub, the npm registry, PyPI — and only with a path built
 * from name parts that already passed lib/item-address.ts's patterns. The server never fetches an
 * address a person typed (SSRF): a website, an MCP server URL, a Docker image or an X account is
 * never requested, and has no answer here (`ItemAddress.existence === null`).
 *
 * Three answers, never a guess: the host says it exists (with the host's own spelling, where it
 * has one), the host says there is nothing there, or we could not ask (a timeout, a rate limit, an
 * answer we don't know). Only the first two are remembered.
 */

import type { ItemExistenceRef } from './item-address'

export type ItemExistence =
  /** `canonical`: the address in the host's own letter case (`github.com/Owner/Repo`); null = the host has no other spelling. */
  | { status: 'exists'; canonical: string | null }
  | { status: 'missing' }
  | { status: 'unchecked' }

type FetchLike = (url: string, init: RequestInit) => Promise<Response>

/** The only hosts this module may request. Checked on every request, redirects included. */
export const EXISTENCE_HOSTS = ['api.github.com', 'github.com', 'registry.npmjs.org', 'pypi.org'] as const

const TIMEOUT_MS = 6_000
const USER_AGENT = 'agentscore-item-check'
/** How much of a GitHub page is read for its canonical address. */
const PAGE_BYTES = 96_000

function allowed(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && (EXISTENCE_HOSTS as readonly string[]).includes(u.hostname)
  } catch {
    return false
  }
}

/** One request to a fixed host. Redirects are never followed by the runtime: the caller reads `location` and asks `allowed` again. */
async function ask(fetchImpl: FetchLike, url: string, headers: Record<string, string> = {}): Promise<Response | null> {
  if (!allowed(url)) return null
  try {
    return await fetchImpl(url, {
      method: 'GET',
      headers: { 'user-agent': USER_AGENT, ...headers },
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    return null
  }
}

function drop(res: Response | null): void {
  res?.body?.cancel().catch(() => {})
}

const GITHUB_PART = /^[A-Za-z0-9._-]{1,100}$/
const githubAddress = (fullName: unknown): string | null => {
  if (typeof fullName !== 'string') return null
  const [owner, repo, ...rest] = fullName.split('/')
  return owner && repo && rest.length === 0 && GITHUB_PART.test(owner) && GITHUB_PART.test(repo) ? `github.com/${owner}/${repo}` : null
}

/** GitHub's REST API: 200 with `full_name` (GitHub's spelling; a renamed repository answers 301 to its id, followed once on the same host). */
async function githubApi(fetchImpl: FetchLike, owner: string, repo: string): Promise<ItemExistence> {
  const token = process.env.GITHUB_TOKEN
  const headers = { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) }
  let res = await ask(fetchImpl, `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, headers)
  if (res && [301, 302, 307].includes(res.status)) {
    const next = res.headers.get('location') ?? ''
    drop(res)
    res = next.startsWith('https://api.github.com/') ? await ask(fetchImpl, next, headers) : null
  }
  if (!res) return { status: 'unchecked' }
  if (res.status === 404) { drop(res); return { status: 'missing' } }
  if (res.status !== 200) { drop(res); return { status: 'unchecked' } }
  const body = await res.json().catch(() => null) as { full_name?: unknown; private?: unknown } | null
  if (!body || body.private === true) return body ? { status: 'missing' } : { status: 'unchecked' }
  const canonical = githubAddress(body.full_name)
  return canonical ? { status: 'exists', canonical } : { status: 'unchecked' }
}

/** The first PAGE_BYTES of a page, as text. */
async function head(res: Response): Promise<string> {
  const reader = res.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  let text = ''
  let read = 0
  try {
    while (read < PAGE_BYTES) {
      const { done, value } = await reader.read()
      if (done) break
      read += value.byteLength
      text += decoder.decode(value, { stream: true })
    }
  } catch {
    return text
  } finally {
    reader.cancel().catch(() => {})
  }
  return text
}

/**
 * The repository's own page, when the API would not answer (its unauthenticated limit is 60 an hour
 * per address): 404 = nothing there; 200 = the page names its own address (`og:url`), in GitHub's
 * spelling. A page without one is not an answer.
 */
async function githubPage(fetchImpl: FetchLike, owner: string, repo: string): Promise<ItemExistence> {
  let res = await ask(fetchImpl, `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, { accept: 'text/html' })
  if (res && [301, 302].includes(res.status)) {
    const next = res.headers.get('location') ?? ''
    drop(res)
    res = /^https:\/\/github\.com\/[^/?#]+\/[^/?#]+$/.test(next) ? await ask(fetchImpl, next, { accept: 'text/html' }) : null
  }
  if (!res) return { status: 'unchecked' }
  if (res.status === 404) { drop(res); return { status: 'missing' } }
  if (res.status !== 200) { drop(res); return { status: 'unchecked' } }
  const m = /<meta\s+property="og:url"\s+content="https:\/\/github\.com\/([^"/?#]+\/[^"/?#]+)"/i.exec(await head(res))
  const canonical = m ? githubAddress(m[1]) : null
  return canonical ? { status: 'exists', canonical } : { status: 'unchecked' }
}

async function github(fetchImpl: FetchLike, owner: string, repo: string): Promise<ItemExistence> {
  if (!GITHUB_PART.test(owner) || !GITHUB_PART.test(repo) || /^\.+$/.test(owner) || /^\.+$/.test(repo)) return { status: 'missing' }
  const api = await githubApi(fetchImpl, owner, repo)
  return api.status === 'unchecked' ? githubPage(fetchImpl, owner, repo) : api
}

/** The registry's document for a package: 200 or 404. The body is never read. */
async function plain(fetchImpl: FetchLike, url: string, headers: Record<string, string> = {}): Promise<ItemExistence> {
  const res = await ask(fetchImpl, url, headers)
  const status = res?.status
  drop(res)
  return status === 200 ? { status: 'exists', canonical: null } : status === 404 ? { status: 'missing' } : { status: 'unchecked' }
}

// The only characters a package name may put in a path here (the parser's own patterns, checked again at the door).
const NPM_PART = /^(?:@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]*$/i
const PYPI_PART = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/i

// Definite answers only, per instance: a thing that exists rarely stops existing; a missing one may be published.
const TTL_MS = { exists: 24 * 3_600_000, missing: 10 * 60_000 } as const
const MAX_ENTRIES = 1_000
const remembered = new Map<string, { at: number; value: ItemExistence }>()

/** Tests only. */
export function forgetItemExistenceForTests(): void {
  remembered.clear()
}

export async function checkItemExists(ref: ItemExistenceRef, fetchImpl: FetchLike = fetch, now: () => number = Date.now): Promise<ItemExistence> {
  const key = ref.host === 'github' ? `github:${ref.owner}/${ref.repo}`.toLowerCase() : `${ref.host}:${ref.name}`
  const hit = remembered.get(key)
  if (hit && hit.value.status !== 'unchecked' && now() - hit.at < TTL_MS[hit.value.status]) return hit.value
  const value = ref.host === 'github'
    ? await github(fetchImpl, ref.owner, ref.repo)
    // A scoped name is one path segment for the registry: `@scope%2fname`.
    : ref.host === 'npm'
      ? NPM_PART.test(ref.name)
        ? await plain(fetchImpl, `https://registry.npmjs.org/${ref.name.replace('/', '%2f')}`, { accept: 'application/vnd.npm.install-v1+json' })
        : { status: 'missing' as const }
      : PYPI_PART.test(ref.name)
        ? await plain(fetchImpl, `https://pypi.org/pypi/${ref.name}/json`)
        : { status: 'missing' as const }
  if (value.status !== 'unchecked') {
    if (remembered.size >= MAX_ENTRIES) remembered.delete(remembered.keys().next().value as string)
    remembered.set(key, { at: now(), value })
  }
  return value
}
