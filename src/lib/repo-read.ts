/**
 * What a public repo or a published package runs on (Etap 16), read by our server: a repo's MCP
 * configs and package files, or what a package lists in its registry.
 *
 * A package is one request to its own registry (PACKAGE_HOSTS): npm's `dependencies` of the latest
 * version, PyPI's `requires_dist` without the optional extras. Everything below is about a repo.
 *
 * Asked ONLY of two hosts: api.github.com (is it there, is it public, which files it has) and
 * raw.githubusercontent.com (the files). The path is built from an owner and a repo that passed the
 * address parser, from folder names GitHub's own listing gave, and from the names in FILES below. A redirect
 * is never followed to another host. GITHUB_TOKEN goes to api.github.com only: what the raw host
 * answers without it is what anybody can read. Nothing in a repo is run, and nothing of it is kept
 * but the public addresses it names (lib/map-read.ts).
 *
 * The whole tree is never asked for (openclaw's has 73,000 entries, about 19 MB): the main folder is
 * listed, then apps, packages and services, one level each, and in every folder found there FILES are
 * asked for by name. So a repo of any size answers, in the same few requests.
 *
 * Limits: FILES_MAX files, FILE_BYTES each, FOLDERS_MAX workspace folders looked into, TREE_BYTES for one
 * listing, LANES requests at a time, REPO_MS for all of it.
 * A file that could not be read is named in the answer; when none could, the whole read failed.
 * Kept 6 hours when complete (SERVER_CACHE_TTL.mapRepo; served once more while it is read again, never
 * past 12); a missing repo or a failed read is never kept.
 */

import { completeReadCache, SERVER_CACHE_TTL } from './server-cache'
import { itemOfAddress, parseItemAddress } from './item-address'
import { joinRead, packageLedger, packageNameOf, readMcpConfig, readPackageJson, readPyproject, readRequirements, type NamedTool, type PackageLedger, type ReadTools } from './map-read'
import { FOLDERS_MAX, WORKSPACE_FOLDERS, folderOf } from './map-tools'

type FetchLike = (url: string, init: RequestInit) => Promise<Response>

/** The only hosts this module may request. Checked on every request, a redirect included. */
export const REPO_HOSTS = ['api.github.com', 'raw.githubusercontent.com'] as const
export const PACKAGE_HOSTS = ['registry.npmjs.org', 'pypi.org'] as const

/** The file names read, in the order they are read when there are too many. */
export const FILES = ['.mcp.json', '.cursor/mcp.json', '.vscode/mcp.json', 'package.json', 'requirements.txt', 'pyproject.toml'] as const

export const FILES_MAX = 20
const LANES = 24
export const FILE_BYTES = 256 * 1024
const REPO_BYTES = 256 * 1024
export const TREE_BYTES = 12 * 1024 * 1024
export const REPO_MS = 12_000
const USER_AGENT = 'agentscore-map'

/** The packages the headline's tools were named by, and how many tools those are: several packages can be one tool on our list. */
export interface PackageCount { names: number; tools: number }

export type RepoAnswer =
  /**
   * `files`: the files read; `unreadFiles`: files and folders (`apps/`) that did not answer;
   * `moreFiles`, `moreFolders`: how many more there were than we read or looked into.
   */
  | {
      status: 'read'
      /** `owner/name`, GitHub's spelling. */
      repo: string
      files: string[]
      unreadFiles: string[]
      moreFiles: number
      moreFolders: number
      /** GitHub cut one of its listings: folders may be missing. */
      listCut: boolean
      /** `from`: the files that name it, main folder first. */
      tools: Array<NamedTool & { from: string[] }>
      packages: PackageCount
      /** Packages of the repo's own makers that its files name: they are not tools other people made. */
      ownPackages: number
      own: number
      unnamed: number
    }
  /** The repo is there, and has none of FILES. */
  | { status: 'no-files'; repo: string }
  /** There is no public repo at this address. */
  | { status: 'missing' }
  | { status: 'unread' }

class RepoReadError extends Error {}

function allowed(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && ([...REPO_HOSTS, ...PACKAGE_HOSTS] as readonly string[]).includes(u.hostname)
  } catch {
    return false
  }
}

async function ask(fetchImpl: FetchLike, url: string, signal: AbortSignal): Promise<Response> {
  if (!allowed(url)) throw new RepoReadError('not a host this reader asks')
  const api = new URL(url).hostname === 'api.github.com'
  const token = process.env.GITHUB_TOKEN
  try {
    return await fetchImpl(url, {
      method: 'GET', redirect: 'manual', cache: 'no-store', signal,
      headers: { 'user-agent': USER_AGENT, ...(api ? { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) } : {}) },
    })
  } catch {
    throw new RepoReadError('no answer')
  }
}

const drop = (res: Response) => { res.body?.cancel().catch(() => {}) }

/** A body up to `max` bytes. A longer one is not read at all: half a file names half its tools. */
async function bodyOf(res: Response, max: number): Promise<string> {
  if (Number(res.headers.get('content-length') ?? 0) > max) { drop(res); throw new RepoReadError('too large') }
  const reader = res.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  let text = ''
  let read = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return text + decoder.decode()
      read += value.byteLength
      if (read > max) throw new RepoReadError('too large')
      text += decoder.decode(value, { stream: true })
    }
  } catch (err) {
    reader.cancel().catch(() => {})
    throw err instanceof RepoReadError ? err : new RepoReadError('cut off')
  }
}

/** One GitHub API answer. A renamed repo answers with a redirect on the same host: followed once. */
async function api<T>(fetchImpl: FetchLike, path: string, max: number, signal: AbortSignal): Promise<T | 404 | 409> {
  let res = await ask(fetchImpl, `https://api.github.com${path}`, signal)
  if ([301, 302, 307, 308].includes(res.status)) {
    const next = res.headers.get('location') ?? ''
    drop(res)
    if (!next.startsWith('https://api.github.com/')) throw new RepoReadError('redirected away')
    res = await ask(fetchImpl, next, signal)
  }
  if (res.status === 404 || res.status === 409) { drop(res); return res.status }
  if (res.status !== 200) { drop(res); throw new RepoReadError(`GitHub answered ${res.status}`) }
  try { return JSON.parse(await bodyOf(res, max)) as T } catch (err) { throw err instanceof RepoReadError ? err : new RepoReadError('unreadable') }
}

/** `f` on every item, LANES at a time, answers in the items' order. */
async function inLanes<T, R>(items: readonly T[], f: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = []
  let at = 0
  await Promise.all(Array.from({ length: Math.min(LANES, items.length) }, async () => {
    for (let i = at++; i < items.length; i = at++) out[i] = await f(items[i])
  }))
  return out
}

/** One file by its path: its text (null = there, and past our limit of files, so not read), that it is not there, or that we couldn't tell. */
type FileText = { path: string; there: true; text: string | null } | { path: string; there: false } | { path: string; there: 'unread' }

function readFileText(path: string, text: string, ledger: PackageLedger): ReadTools | null {
  if (path.endsWith('mcp.json')) return readMcpConfig(text)
  if (path.endsWith('package.json')) return readPackageJson(text, ledger)
  return path.endsWith('requirements.txt') ? readRequirements(text, ledger) : readPyproject(text, ledger)
}

interface Repo { full_name?: unknown; private?: unknown }
interface Tree { truncated?: unknown; tree?: Array<{ path?: unknown; type?: unknown; sha?: unknown }> }

function packagesOf(tools: readonly NamedTool[], ledgers: readonly PackageLedger[]): PackageCount {
  const named = tools.map((t) => new Set(ledgers.flatMap((l) => [...(l.names.get(t.address.toLowerCase()) ?? [])])).size).filter((n) => n > 0)
  return { names: named.reduce((a, n) => a + n, 0), tools: named.length }
}

/** Read one repo now. Never throws. */
export async function readRepo(owner: string, name: string, fetchImpl: FetchLike = fetch): Promise<RepoAnswer> {
  const parsed = parseItemAddress(`github.com/${owner}/${name}`)
  const ref = parsed.status === 'item' && parsed.item.kind === 'github-repo' ? parsed.item.existence : null
  // What is asked for is what was given: `a/b` + `c` would parse as the repo a/b.
  if (ref?.host !== 'github' || ref.owner !== owner || ref.repo !== name) return { status: 'missing' }
  const signal = AbortSignal.timeout(REPO_MS)
  const path = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`
  try {
    // Is it there and public, and what its main folder has: asked together. A private repo (a token may see one) is not there.
    const [repo, top] = await Promise.all([
      api<Repo>(fetchImpl, path, REPO_BYTES, signal),
      api<Tree>(fetchImpl, `${path}/git/trees/HEAD`, TREE_BYTES, signal),
    ])
    if (repo === 404 || repo === 409 || repo.private !== false) return { status: 'missing' }
    const full = typeof repo.full_name === 'string' ? parseItemAddress(`github.com/${repo.full_name}`) : null
    if (full?.status !== 'item') throw new RepoReadError('no name')
    const spelled = full.item.address.slice('github.com/'.length)
    // 409: a repo with no commits yet.
    if (top === 409) return { status: 'no-files', repo: spelled }
    if (top === 404 || !Array.isArray(top.tree)) throw new RepoReadError('no tree')
    let listCut = top.truncated === true
    const blobs = new Set(top.tree.filter((e) => e.type === 'blob').map((e) => e.path))
    const trees = new Map(top.tree.filter((e) => e.type === 'tree').map((e) => [e.path, e.sha]))

    const unreadFiles: string[] = []
    const children = (await inLanes(WORKSPACE_FOLDERS.filter((f) => trees.has(f)), async (folder) => {
      const sha = trees.get(folder)
      const list = typeof sha === 'string' && /^[0-9a-f]{40,64}$/.test(sha)
        ? await api<Tree>(fetchImpl, `/repos/${spelled.split('/').map(encodeURIComponent).join('/')}/git/trees/${sha}`, TREE_BYTES, signal).catch(() => null) : null
      if (!list || typeof list !== 'object' || !Array.isArray(list.tree)) { unreadFiles.push(`${folder}/`); return [] }
      if (list.truncated === true) listCut = true
      return list.tree.filter((e) => e.type === 'tree' && typeof e.path === 'string' && /^(?!\.{1,2}$)[^/]+$/.test(e.path)).map((e) => `${folder}/${e.path as string}`)
    })).flat()
    const folders = children.slice(0, FOLDERS_MAX)

    /** `sure`: the listing names it, so a 404 is a failed read. Otherwise it was asked for by name, and a 404 says it is not there. */
    const file = async (at: string, sure: boolean, keep: boolean): Promise<FileText> => {
      try {
        const res = await ask(fetchImpl, `https://raw.githubusercontent.com/${spelled}/HEAD/${at.split('/').map(encodeURIComponent).join('/')}`, signal)
        if (res.status === 404 && !sure) { drop(res); return { path: at, there: false } }
        if (res.status !== 200) { drop(res); return { path: at, there: 'unread' } }
        if (!keep) { drop(res); return { path: at, there: true, text: null } }
        return await bodyOf(res, FILE_BYTES).then((text) => ({ path: at, there: true as const, text }), () => ({ path: at, there: 'unread' as const }))
      } catch {
        return { path: at, there: 'unread' }
      }
    }

    // The main folder first, then every workspace folder, one file name at a time in FILES' order: which
    // FILES_MAX are read depends on their names, never on which answered first.
    const read: Array<{ path: string; text: string }> = []
    let moreFiles = 0
    const take = (answers: readonly FileText[]) => {
      for (const a of answers) {
        if (a.there === 'unread') unreadFiles.push(a.path)
        else if (a.there && a.text !== null && read.length < FILES_MAX) read.push({ path: a.path, text: a.text })
        else if (a.there) moreFiles++
      }
    }
    const inMain = FILES.filter((f) => blobs.has(f) || listCut || (f.includes('/') && trees.has(f.split('/')[0])))
    take(await inLanes(inMain, (f) => file(f, blobs.has(f), true)))
    for (const name of FILES) take(await inLanes(folders, (folder) => file(`${folder}/${name}`, false, read.length < FILES_MAX)))
    if (!read.length) return unreadFiles.length ? { status: 'unread' } : { status: 'no-files', repo: spelled }

    const workspace = new Set(read.map((f) => (f.path.endsWith('package.json') ? packageNameOf(f.text) : null)).filter((n): n is string => n !== null))
    const scope = spelled.split('/')[0].toLowerCase()
    const good: Array<{ path: string; tools: ReadTools; ledger: PackageLedger }> = []
    for (const f of read) {
      const ledger = packageLedger(workspace, scope)
      const tools = readFileText(f.path, f.text, ledger)
      if (tools) good.push({ path: f.path, tools, ledger }); else unreadFiles.push(f.path)
    }
    if (!good.length) return { status: 'unread' }
    const joined = joinRead(good.map((g) => g.tools))
    // The repo itself is in the middle, never around it; a package under its makers' scope is theirs in a config too.
    const self = itemOfAddress(`github.com/${spelled}`).address.toLowerCase()
    const theirs = `npmjs.com/package/@${scope}/`
    const own = new Set(good.flatMap((g) => [...g.ledger.own]))
    for (const t of joined.tools) if (t.address.toLowerCase().startsWith(theirs)) own.add(t.address.toLowerCase().slice('npmjs.com/package/'.length))
    const from = new Map<string, string[]>()
    for (const g of good) for (const key of new Set(g.tools.tools.map((t) => t.address.toLowerCase()))) from.set(key, [...(from.get(key) ?? []), g.path])
    const tools = joined.tools
      .filter((t) => t.address.toLowerCase() !== self && !t.address.toLowerCase().startsWith(theirs))
      .map((t) => ({ ...t, from: from.get(t.address.toLowerCase()) ?? [] }))
    // The packages of the headline's tools: the main folder's, or every file's when the main folder names none.
    const main = tools.filter((t) => t.from.some((f) => folderOf(f) === null))
    const counted = main.length ? good.filter((g) => folderOf(g.path) === null) : good
    return {
      status: 'read', repo: spelled, files: good.map((g) => g.path), unreadFiles, moreFiles, moreFolders: children.length - folders.length, listCut,
      tools, packages: packagesOf(main.length ? main : tools, counted.map((g) => g.ledger)), ownPackages: own.size, own: joined.own, unnamed: joined.unnamed,
    }
  } catch {
    return { status: 'unread' }
  }
}

/** One repo, kept 6 hours when it was read whole. The key is lowercased: GitHub folds case. */
export const loadRepo = completeReadCache(
  'map-repo-2', // -2: the answer changed shape in run 1b; an older kept one is never read
  async (key: string) => {
    const [owner, name] = key.split('/')
    const value = await readRepo(owner, name)
    return { value, complete: value.status === 'no-files' || (value.status === 'read' && value.unreadFiles.length === 0) }
  },
  { revalidate: SERVER_CACHE_TTL.mapRepo, tags: () => [] },
)

export type PackageHost = 'npm' | 'pypi'

export type PackageAnswer =
  /** `address`: the package's own; `tools` may be empty: it lists none. */
  | { status: 'read'; address: string; tools: NamedTool[]; packages: PackageCount }
  | { status: 'missing' }
  | { status: 'unread' }

/** An optional extra (`; extra == "tools"`) is not installed unless somebody asks for it. */
const EXTRA = /;.*\bextra\s*==/

/** Read what one published package lists. Never throws. */
export async function readPackage(host: PackageHost, name: string, fetchImpl: FetchLike = fetch): Promise<PackageAnswer> {
  const parsed = parseItemAddress(host === 'npm' ? `npmjs.com/package/${name}` : `pypi.org/project/${name}`)
  const ref = parsed.status === 'item' ? parsed.item.existence : null
  if (parsed.status !== 'item' || ref?.host !== host || ref.name.toLowerCase() !== name.toLowerCase()) return { status: 'missing' }
  const url = host === 'npm' ? `https://registry.npmjs.org/${ref.name.replace('/', '%2f')}/latest` : `https://pypi.org/pypi/${ref.name}/json`
  try {
    const res = await ask(fetchImpl, url, AbortSignal.timeout(REPO_MS))
    if (res.status === 404) { drop(res); return { status: 'missing' } }
    if (res.status !== 200) { drop(res); return { status: 'unread' } }
    const text = await bodyOf(res, TREE_BYTES)
    const body = JSON.parse(text) as { version?: unknown; info?: { requires_dist?: unknown } }
    if (host === 'npm' ? typeof body.version !== 'string' : !body.info) return { status: 'unread' }
    const listed = body.info?.requires_dist
    const ledger = packageLedger()
    const read = host === 'npm' ? readPackageJson(text, ledger)
      : readRequirements((Array.isArray(listed) ? listed : []).filter((l): l is string => typeof l === 'string' && !EXTRA.test(l)).join('\n'), ledger)
    if (!read) return { status: 'unread' }
    const tools = joinRead([read]).tools.filter((t) => t.address.toLowerCase() !== parsed.item.address.toLowerCase())
    return { status: 'read', address: parsed.item.address, tools, packages: packagesOf(tools, [ledger]) }
  } catch {
    return { status: 'unread' }
  }
}

/** One package, kept as long as a repo. The key is `npm:<name>` or `pypi:<name>`. */
export const loadPackage = completeReadCache(
  'map-package-2',
  async (key: string) => {
    const at = key.indexOf(':')
    const value = await readPackage(key.slice(0, at) as PackageHost, key.slice(at + 1))
    return { value, complete: value.status === 'read' }
  },
  { revalidate: SERVER_CACHE_TTL.mapRepo, tags: () => [] },
)

/** What a person typed in the repo box: `owner/name`, or its address in any form. null = not a repo. */
export function repoOf(raw: string | null | undefined): { owner: string; name: string } | null {
  const typed = (raw ?? '').trim().replace(/^git@github\.com:/i, 'github.com/')
  const parsed = parseItemAddress(/^[^/\s.]+\/[^/\s]+$/.test(typed) ? `github.com/${typed}` : typed)
  if (parsed.status !== 'item' || parsed.item.existence?.host !== 'github' || parsed.item.kind !== 'github-repo') return null
  return { owner: parsed.item.existence.owner, name: parsed.item.existence.repo }
}
