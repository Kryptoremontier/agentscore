/**
 * What a public repo runs on (Etap 16): its MCP configs and package files, read by our server.
 *
 * Asked ONLY of two hosts: api.github.com (is it there, is it public, which files it has) and
 * raw.githubusercontent.com (the files). The path is built from an owner and a repo that passed the
 * address parser and from file paths GitHub's own tree gave, matched against FILES below. A redirect
 * is never followed to another host. GITHUB_TOKEN goes to api.github.com only: what the raw host
 * answers without it is what anybody can read. Nothing in a repo is run, and nothing of it is kept
 * but the public addresses it names (lib/map-read.ts).
 *
 * Limits: FILES_MAX files, FILE_BYTES each, TREE_BYTES for the list of files, REPO_MS for all of it.
 * A file that could not be read is named in the answer; when none could, the whole read failed.
 * Kept 6 hours when complete (SERVER_CACHE_TTL.mapRepo; served once more while it is read again, never
 * past 12); a missing repo or a failed read is never kept.
 */

import { completeReadCache, SERVER_CACHE_TTL } from './server-cache'
import { itemOfAddress, parseItemAddress } from './item-address'
import { joinRead, NOTHING_READ, packageNameOf, readMcpConfig, readPackageJson, readPyproject, readRequirements, type NamedTool, type ReadTools } from './map-read'

type FetchLike = (url: string, init: RequestInit) => Promise<Response>

/** The only hosts this module may request. Checked on every request, a redirect included. */
export const REPO_HOSTS = ['api.github.com', 'raw.githubusercontent.com'] as const

/** The file names read, in the order they are read when there are too many. */
export const FILES = ['.mcp.json', '.cursor/mcp.json', '.vscode/mcp.json', 'package.json', 'requirements.txt', 'pyproject.toml'] as const
/** The folders of a monorepo whose direct children are read too. */
export const WORKSPACE_FOLDERS = ['apps', 'packages', 'services'] as const

export const FILES_MAX = 20
export const FILE_BYTES = 256 * 1024
const REPO_BYTES = 256 * 1024
export const TREE_BYTES = 12 * 1024 * 1024
export const REPO_MS = 12_000
const USER_AGENT = 'agentscore-map'

export type RepoAnswer =
  /** `files`: the files read; `unreadFiles`: found and not read; `moreFiles`: how many more there were than we read. */
  | {
      status: 'read'
      /** `owner/name`, GitHub's spelling. */
      repo: string
      files: string[]
      unreadFiles: string[]
      moreFiles: number
      /** GitHub's list of files was cut (a very large repo): only the main folder is sure to be complete. */
      listCut: boolean
      tools: NamedTool[]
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
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && (REPO_HOSTS as readonly string[]).includes(u.hostname)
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

/** Is this path one of FILES, in the main folder or in a direct child of a workspace folder? */
const WANTED = new RegExp(`^(?:(?:${WORKSPACE_FOLDERS.join('|')})/[^/]+/)?(${FILES.map((f) => f.replace(/\./g, '\\.')).join('|')})$`)

/** The files to read out of a repo's tree, main folder first, then by FILES' order: at most FILES_MAX, and how many more there were. */
export function filesToRead(paths: readonly string[]): { files: string[]; more: number } {
  const rank = (p: string) => {
    const name = WANTED.exec(p)![1]
    return (p === name ? 0 : FILES.length) + (FILES as readonly string[]).indexOf(name)
  }
  const wanted = [...new Set(paths)].filter((p) => WANTED.test(p)).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1))
  return { files: wanted.slice(0, FILES_MAX), more: Math.max(0, wanted.length - FILES_MAX) }
}

function readFileText(path: string, text: string, workspace: ReadonlySet<string>): ReadTools | null {
  if (path.endsWith('mcp.json')) return readMcpConfig(text)
  if (path.endsWith('package.json')) return readPackageJson(text, workspace)
  return path.endsWith('requirements.txt') ? readRequirements(text) : readPyproject(text)
}

interface Repo { full_name?: unknown; private?: unknown }
interface Tree { truncated?: unknown; tree?: Array<{ path?: unknown; type?: unknown }> }

/** Read one repo now. Never throws. */
export async function readRepo(owner: string, name: string, fetchImpl: FetchLike = fetch): Promise<RepoAnswer> {
  const parsed = parseItemAddress(`github.com/${owner}/${name}`)
  const ref = parsed.status === 'item' && parsed.item.kind === 'github-repo' ? parsed.item.existence : null
  // What is asked for is what was given: `a/b` + `c` would parse as the repo a/b.
  if (ref?.host !== 'github' || ref.owner !== owner || ref.repo !== name) return { status: 'missing' }
  const signal = AbortSignal.timeout(REPO_MS)
  const path = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`
  try {
    // Is it there and public, and its files: asked together. A private repo (a token may see one) is not there.
    const [repo, tree] = await Promise.all([
      api<Repo>(fetchImpl, path, REPO_BYTES, signal),
      api<Tree>(fetchImpl, `${path}/git/trees/HEAD?recursive=1`, TREE_BYTES, signal),
    ])
    if (repo === 404 || repo === 409 || repo.private !== false) return { status: 'missing' }
    const full = typeof repo.full_name === 'string' ? parseItemAddress(`github.com/${repo.full_name}`) : null
    if (full?.status !== 'item') throw new RepoReadError('no name')
    const spelled = full.item.address.slice('github.com/'.length)
    // 409: a repo with no commits yet.
    if (tree === 409) return { status: 'no-files', repo: spelled }
    if (tree === 404 || !Array.isArray(tree.tree)) throw new RepoReadError('no tree')
    const listCut = tree.truncated === true
    const listed = tree.tree.filter((e) => e.type === 'blob' && typeof e.path === 'string').map((e) => e.path as string)
    // A cut list may have lost files of the main folder: those are asked for by name.
    const guessed = new Set(listCut ? FILES.filter((f) => !listed.includes(f)) : [])
    const { files, more } = filesToRead([...listed, ...guessed])

    const texts = await Promise.all(files.map(async (file) => {
      try {
        const res = await ask(fetchImpl, `https://raw.githubusercontent.com/${spelled}/HEAD/${file.split('/').map(encodeURIComponent).join('/')}`, signal)
        if (res.status === 404 && guessed.has(file as typeof FILES[number])) { drop(res); return null }
        if (res.status !== 200) { drop(res); return { file, text: null } }
        return { file, text: await bodyOf(res, FILE_BYTES) }
      } catch {
        return { file, text: null }
      }
    }))
    const found = texts.filter((t): t is { file: string; text: string | null } => t !== null)
    if (!found.length) return { status: 'no-files', repo: spelled }

    const workspace = new Set(found.map((t) => (t.text && t.file.endsWith('package.json') ? packageNameOf(t.text) : null)).filter((n): n is string => n !== null))
    const parts = found.map((t) => ({ file: t.file, read: t.text === null ? null : readFileText(t.file, t.text, workspace) }))
    const good = parts.filter((p) => p.read !== null)
    if (!good.length) return { status: 'unread' }
    const read = joinRead(good.map((p) => p.read ?? NOTHING_READ))
    // The repo itself is in the middle, never around it.
    const self = itemOfAddress(`github.com/${spelled}`).address.toLowerCase()
    return {
      status: 'read', repo: spelled, files: good.map((p) => p.file), unreadFiles: parts.filter((p) => p.read === null).map((p) => p.file), moreFiles: more, listCut,
      ...read, tools: read.tools.filter((t) => t.address.toLowerCase() !== self),
    }
  } catch {
    return { status: 'unread' }
  }
}

/** One repo, kept 6 hours when it was read whole. The key is lowercased: GitHub folds case. */
export const loadRepo = completeReadCache(
  'map-repo',
  async (key: string) => {
    const [owner, name] = key.split('/')
    const value = await readRepo(owner, name)
    return { value, complete: value.status === 'no-files' || (value.status === 'read' && value.unreadFiles.length === 0) }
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
