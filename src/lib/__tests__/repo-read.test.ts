/** Etap 16: reading a public repo. Two hosts, limits, and four different answers. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import openclaw from './fixtures/openclaw-tree.json'
import { FILE_BYTES, FILES_MAX, PACKAGE_HOSTS, REPO_HOSTS, readPackage, readRepo, repoOf } from '../repo-read'
import { FOLDERS_MAX, countedOf } from '../map-tools'

type Answer = { status?: number; body?: unknown; location?: string; text?: string; headers?: Record<string, string> }
/** GitHub, played: answers by URL; anything else is 404. Every request is kept. */
function github(answers: Record<string, Answer>) {
  const asked: Array<{ url: string; auth: string | null; redirect?: string }> = []
  const impl = async (url: string, init: RequestInit) => {
    asked.push({ url, auth: (init.headers as Record<string, string>).authorization ?? null, redirect: init.redirect })
    const a = answers[url]
    if (!a) return new Response('', { status: 404 })
    return new Response(a.text ?? JSON.stringify(a.body ?? {}), { status: a.status ?? 200, headers: { ...a.headers, ...(a.location ? { location: a.location } : {}) } })
  }
  return { impl, asked }
}
const API = 'https://api.github.com/repos/acme/app'
const TREE = `${API}/git/trees/HEAD`
const RAW = 'https://raw.githubusercontent.com/Acme/App/HEAD'
const repo = { body: { full_name: 'Acme/App', private: false } }
const sha = (folder: string) => createHash('sha1').update(folder).digest('hex')
const FOLDER = (folder: string) => `https://api.github.com/repos/Acme/App/git/trees/${sha(folder)}`
/** One listing, one level: `apps/` is a folder, anything else a file. */
const tree = (...paths: string[]): Answer => ({ body: { truncated: false, tree: paths.map((p) => (p.endsWith('/') ? { path: p.slice(0, -1), type: 'tree', sha: sha(p.slice(0, -1)) } : { path: p, type: 'blob', sha: sha(p) })) } })
const deps = (...names: string[]): Answer => ({ body: { dependencies: Object.fromEntries(names.map((n) => [n, '1'])) } })

beforeEach(() => vi.stubEnv('GITHUB_TOKEN', ''))
afterEach(() => vi.unstubAllEnvs())

describe('what is asked, and of whom', () => {
  it('only the two hosts; the token goes to the API and never to the files\' host', async () => {
    vi.stubEnv('GITHUB_TOKEN', 'tok-123')
    const g = github({ [API]: repo, [TREE]: tree('package.json'), [`${RAW}/package.json`]: { body: { dependencies: { viem: '2' } } } })
    const r = await readRepo('acme', 'app', g.impl)
    expect(r).toMatchObject({ status: 'read', repo: 'Acme/App', files: ['package.json'], tools: [{ address: 'npmjs.com/package/viem', in: 'package' }] })
    expect(new Set(g.asked.map((a) => new URL(a.url).hostname))).toEqual(new Set(REPO_HOSTS))
    for (const a of g.asked) {
      expect(a.redirect).toBe('manual')
      expect(a.auth).toBe(a.url.startsWith('https://api.github.com/') ? 'Bearer tok-123' : null)
    }
  })
  it('a renamed repo is followed once, on the same host only', async () => {
    const moved = 'https://api.github.com/repositories/42'
    const ok = github({ [API]: { status: 301, location: moved }, [moved]: repo, [TREE]: { status: 301, location: `${moved}/git/trees/HEAD` }, [`${moved}/git/trees/HEAD`]: tree('README.md') })
    expect(await readRepo('acme', 'app', ok.impl)).toEqual({ status: 'no-files', repo: 'Acme/App' })
    const away = github({ [API]: { status: 301, location: 'https://evil.example/x' }, [TREE]: tree('package.json') })
    expect(await readRepo('acme', 'app', away.impl)).toEqual({ status: 'unread' })
    expect(away.asked.some((a) => a.url.includes('evil'))).toBe(false)
  })
  it('a file that answers with a redirect is not followed', async () => {
    const g = github({ [API]: repo, [TREE]: tree('package.json'), [`${RAW}/package.json`]: { status: 302, location: 'https://evil.example/package.json' } })
    expect(await readRepo('acme', 'app', g.impl)).toEqual({ status: 'unread' })
    expect(g.asked.some((a) => a.url.includes('evil'))).toBe(false)
  })
  it('a name that is not a GitHub name asks nobody', async () => {
    const g = github({})
    for (const [o, n] of [['..', 'x'], ['acme', '../../x?y'], ['settings', 'x'], ['a/b', 'c']]) expect(await readRepo(o, n, g.impl)).toEqual({ status: 'missing' })
    expect(g.asked).toEqual([])
  })
  it('the module names no other host and runs nothing', () => {
    const code = readFileSync(path.join(__dirname, '..', 'repo-read.ts'), 'utf8')
    expect(new Set([...code.matchAll(/https:\/\/([a-z.]+)/g)].map((m) => m[1]))).toEqual(new Set(['api.github.com', 'raw.githubusercontent.com', 'registry.npmjs.org', 'pypi.org']))
    expect([...REPO_HOSTS, ...PACKAGE_HOSTS]).toEqual(['api.github.com', 'raw.githubusercontent.com', 'registry.npmjs.org', 'pypi.org'])
    expect(code).not.toMatch(/\beval\(|new Function|child_process|import\(/)
  })
})

describe('the four answers', () => {
  it('not there', async () => expect(await readRepo('acme', 'app', github({}).impl)).toEqual({ status: 'missing' }))
  it('a private repo a token can see is not there', async () => {
    const g = github({ [API]: { body: { full_name: 'Acme/App', private: true } }, [TREE]: tree('package.json') })
    expect(await readRepo('acme', 'app', g.impl)).toEqual({ status: 'missing' })
    expect(g.asked.some((a) => a.url.startsWith(RAW))).toBe(false)
  })
  it('there, with none of the files; an empty repo is the same', async () => {
    expect(await readRepo('acme', 'app', github({ [API]: repo, [TREE]: tree('README.md', 'src/') }).impl)).toEqual({ status: 'no-files', repo: 'Acme/App' })
    expect(await readRepo('acme', 'app', github({ [API]: repo, [TREE]: tree('apps/'), [FOLDER('apps')]: tree('web/') }).impl)).toEqual({ status: 'no-files', repo: 'Acme/App' })
    expect(await readRepo('acme', 'app', github({ [API]: repo, [TREE]: { status: 409 } }).impl)).toEqual({ status: 'no-files', repo: 'Acme/App' })
  })
  it('there, with files that name no tool', async () => {
    const g = github({ [API]: repo, [TREE]: tree('package.json'), [`${RAW}/package.json`]: { body: { devDependencies: { vitest: '4' } } } })
    expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ status: 'read', tools: [] })
  })
  it.each([[403, 'a refusal that names no limit'], [500, 'an error']])('the read failed: GitHub answers %i (%s)', async (status) =>
    expect(await readRepo('acme', 'app', github({ [API]: { status }, [TREE]: { status } }).impl)).toEqual({ status: 'unread' }))
  it('the read failed: GitHub does not answer', async () =>
    expect(await readRepo('acme', 'app', async () => { throw new Error('timeout') })).toEqual({ status: 'unread' }))
})

describe('the limits', () => {
  it('main folder first, then the workspace folders\' direct children by file name; at most 20, and how many more', async () => {
    const many = Array.from({ length: 30 }, (_, i) => `p${String(i).padStart(2, '0')}`)
    const g = github({
      [API]: repo, [TREE]: tree('package.json', '.mcp.json', 'apps/', 'packages/', 'examples/', 'node_modules/'), [`${RAW}/package.json`]: deps('viem'), [`${RAW}/.mcp.json`]: { body: {} },
      [FOLDER('apps')]: tree('web/', 'README.md'), [`${RAW}/apps/web/.mcp.json`]: { body: {} },
      [FOLDER('packages')]: tree(...many.map((p) => `${p}/`)), ...Object.fromEntries(many.map((p) => [`${RAW}/packages/${p}/package.json`, deps(`lib-${p}`)])),
    })
    const r = await readRepo('acme', 'app', g.impl)
    expect(r).toMatchObject({ status: 'read', files: ['.mcp.json', 'package.json', 'apps/web/.mcp.json', ...many.slice(0, 17).map((p) => `packages/${p}/package.json`)], moreFiles: 13, moreFolders: 0, unreadFiles: [] })
    expect(r.status === 'read' && r.files).toHaveLength(FILES_MAX)
    expect(g.asked.some((a) => /examples|node_modules/.test(a.url))).toBe(false)
  })
  it('no more than so many workspace folders are looked into, and it says how many were not', async () => {
    const many = Array.from({ length: FOLDERS_MAX + 7 }, (_, i) => `p${String(i).padStart(3, '0')}/`)
    const g = github({ [API]: repo, [TREE]: tree('package.json', 'packages/'), [`${RAW}/package.json`]: deps('viem'), [FOLDER('packages')]: tree(...many) })
    expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ status: 'read', moreFolders: 7, moreFiles: 0 })
    expect(g.asked.length).toBeLessThanOrEqual(4 + FOLDERS_MAX * 6)
  })
  it('a folder that does not answer is named, and the main folder is still read', async () => {
    const g = github({ [API]: repo, [TREE]: tree('package.json', 'apps/'), [FOLDER('apps')]: { status: 403 }, [`${RAW}/package.json`]: deps('viem') })
    expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ status: 'read', files: ['package.json'], unreadFiles: ['apps/'] })
  })
  it('a file asked for by name: 404 says it is not there, any other answer that it could not be read', async () => {
    const g = github({ [API]: repo, [TREE]: tree('package.json', '.vscode/', 'apps/'), [`${RAW}/package.json`]: deps('viem'), [FOLDER('apps')]: tree('web/'), [`${RAW}/apps/web/package.json`]: { status: 500 } })
    expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ status: 'read', files: ['package.json'], unreadFiles: ['apps/web/package.json'] })
    const none = github({ [API]: repo, [TREE]: tree('apps/'), [FOLDER('apps')]: tree('web/'), [`${RAW}/apps/web/package.json`]: { status: 500 } })
    expect(await readRepo('acme', 'app', none.impl), 'nothing read and something unread is never "none of the files"').toEqual({ status: 'unread' })
  })
  it('.cursor and .vscode are asked for their one file, when they are there', async () => {
    const g = github({ [API]: repo, [TREE]: tree('.cursor/'), [`${RAW}/.cursor/mcp.json`]: { body: { mcpServers: { a: { command: 'npx', args: ['@playwright/mcp'] } } } } })
    expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ files: ['.cursor/mcp.json'], tools: [{ address: 'github.com/microsoft/playwright-mcp', in: 'mcp', from: ['.cursor/mcp.json'] }] })
    expect(g.asked.some((a) => a.url.includes('.vscode'))).toBe(false)
  })
  it('a file past the size limit is named as not read, and the others still are', async () => {
    const g = github({
      [API]: repo, [TREE]: tree('package.json', '.mcp.json'), [`${RAW}/package.json`]: { text: `{"x":"${'a'.repeat(FILE_BYTES)}"}` },
      [`${RAW}/.mcp.json`]: { body: { mcpServers: { a: { command: 'npx', args: ['@playwright/mcp'] } } } },
    })
    expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ status: 'read', files: ['.mcp.json'], unreadFiles: ['package.json'], tools: [{ address: 'github.com/microsoft/playwright-mcp', in: 'mcp' }] })
  })
  it('GitHub cut its list: the main folder\'s files are asked for by name', async () => {
    const g = github({ [API]: repo, [TREE]: { body: { truncated: true, tree: [{ path: 'a.txt', type: 'blob' }] } }, [`${RAW}/package.json`]: { body: { dependencies: { zod: '4' } } } })
    expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ status: 'read', listCut: true, files: ['package.json'], unreadFiles: [], tools: [{ address: 'npmjs.com/package/zod' }] })
  })
  it('the repo\'s own packages and the repo itself are not its tools', async () => {
    const g = github({
      [API]: repo, [TREE]: tree('package.json', 'packages/'), [FOLDER('packages')]: tree('ui/'),
      [`${RAW}/package.json`]: { body: { name: 'root', dependencies: { '@acme/ui': '^1', self: 'github:acme/app', viem: '2' } } },
      [`${RAW}/packages/ui/package.json`]: { body: { name: '@acme/ui', dependencies: { viem: '2', clsx: '2' } } },
    })
    const r = await readRepo('acme', 'app', g.impl)
    expect(r.status === 'read' && r.tools.map((t) => t.address)).toEqual(['npmjs.com/package/viem', 'npmjs.com/package/clsx'])
    expect(r).toMatchObject({ ownPackages: 1 })
  })
})

describe('what counts (run 1b)', () => {
  it('packages under the owner\'s npm scope are left out, letter case folded, in a config too, and counted once', async () => {
    const g = github({
      [API]: repo, [TREE]: tree('package.json', '.mcp.json', 'apps/'), [FOLDER('apps')]: tree('web/'),
      [`${RAW}/package.json`]: deps('@acme/core', '@acme-labs/x', '@Acme/Kit', 'viem'), [`${RAW}/apps/web/package.json`]: { body: { dependencies: { '@acme/core': 'workspace:*', ui: 'npm:@acme/ui@2' } } },
      [`${RAW}/.mcp.json`]: { body: { mcpServers: { a: { command: 'npx', args: ['-y', '@acme/mcp'] } } } },
    })
    const r = await readRepo('acme', 'app', g.impl)
    expect(r).toMatchObject({ ownPackages: 4 })
    expect(r.status === 'read' && r.tools.map((t) => t.address)).toEqual(['npmjs.com/package/@acme-labs/x', 'npmjs.com/package/viem'])
  })
  it('the main folder and the apps are apart; each tool says where it was read', async () => {
    const g = github({
      [API]: repo, [TREE]: tree('package.json', 'apps/', 'services/'), [FOLDER('apps')]: tree('web/'), [FOLDER('services')]: tree('api/'), [`${RAW}/package.json`]: deps('viem', 'zod'),
      [`${RAW}/apps/web/package.json`]: deps('zod', 'react'), [`${RAW}/services/api/requirements.txt`]: { text: 'httpx\n' },
    })
    const r = await readRepo('acme', 'app', g.impl)
    if (r.status !== 'read') throw new Error(r.status)
    expect(r.tools.map((t) => [t.address.split('/').pop(), t.from])).toEqual([['viem', ['package.json']], ['zod', ['package.json', 'apps/web/package.json']], ['react', ['apps/web/package.json']], ['httpx', ['services/api/requirements.txt']]])
    expect(countedOf(r.tools)).toEqual({ main: 2, more: 2, folders: ['apps', 'services'], allInFolders: false })
  })
  it('nothing in the main folder: all are counted, and it says so', async () => {
    const g = github({ [API]: repo, [TREE]: tree('package.json', 'packages/'), [FOLDER('packages')]: tree('a/'), [`${RAW}/package.json`]: { body: {} }, [`${RAW}/packages/a/package.json`]: deps('ai', '@ai-sdk/openai', 'zod') })
    const r = await readRepo('acme', 'app', g.impl)
    expect(r.status === 'read' && countedOf(r.tools)).toEqual({ main: 2, more: 0, folders: ['packages'], allInFolders: true })
    expect(r).toMatchObject({ packages: { names: 3, tools: 2 } })
  })
  it('several packages, one tool on our list: the headline\'s packages only', async () => {
    const g = github({ [API]: repo, [TREE]: tree('package.json', 'apps/'), [FOLDER('apps')]: tree('web/'), [`${RAW}/package.json`]: deps('ai', '@ai-sdk/openai', '@ai-sdk/xai', 'zod'), [`${RAW}/apps/web/package.json`]: deps('@ai-sdk/google', 'react') })
    expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ packages: { names: 4, tools: 2 } })
  })
})

describe('GitHub refuses (run 1c)', () => {
  const slow: Answer = { status: 429 }
  const spent: Answer = { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-limit': '60' } }
  const silent = () => vi.spyOn(console, 'warn').mockImplementation(() => {})
  afterEach(() => vi.restoreAllMocks())

  it.each([['429', slow], ['403 with nothing left', spent], ['403 with a time to wait', { status: 403, headers: { 'retry-after': '60' } }], ['403 in words', { status: 403, body: { message: 'API rate limit exceeded for 1.2.3.4.' } }]] as Array<[string, Answer]>)(
    'at its limit (%s), the main folder\'s files are read by name and the answer says so', async (_, no) => {
      silent()
      const g = github({ [API]: no, [TREE]: no, 'https://raw.githubusercontent.com/acme/app/HEAD/package.json': deps('viem', '@acme/kit') })
      expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ status: 'read', repo: 'acme/app', mainOnly: true, files: ['package.json'], unreadFiles: [], ownPackages: 1, tools: [{ address: 'npmjs.com/package/viem', from: ['package.json'] }] })
      expect(g.asked.filter((a) => a.url.includes('raw.')).map((a) => a.url.split('/HEAD/')[1])).toEqual(['.mcp.json', '.cursor/mcp.json', '.vscode/mcp.json', 'package.json', 'requirements.txt', 'pyproject.toml', 'pnpm-workspace.yaml'])
      expect(g.asked.some((a) => a.auth !== null), 'no token anywhere').toBe(false)
    })
  it('the same when GitHub is down or answers only half: what it did say is kept', async () => {
    const down = github({ [API]: { status: 503 }, [TREE]: { status: 503 }, 'https://raw.githubusercontent.com/acme/app/HEAD/package.json': deps('viem') })
    expect(await readRepo('acme', 'app', down.impl)).toMatchObject({ status: 'read', mainOnly: true })
    silent()
    const half = github({ [API]: repo, [TREE]: slow, [`${RAW}/package.json`]: deps('viem') })
    expect(await readRepo('acme', 'app', half.impl)).toMatchObject({ status: 'read', repo: 'Acme/App', mainOnly: true })
  })
  it('a repo that is not there and a refusal stay different answers', async () => {
    silent()
    expect(await readRepo('acme', 'app', github({}).impl), 'GitHub says there is none').toEqual({ status: 'missing' })
    expect(await readRepo('acme', 'app', github({ [TREE]: slow }).impl), 'it still said so').toEqual({ status: 'missing' })
    expect(await readRepo('acme', 'app', github({ [API]: { body: { full_name: 'Acme/App', private: true } }, [TREE]: slow, [`${RAW}/package.json`]: deps('viem') }).impl), 'private').toEqual({ status: 'missing' })
    expect(await readRepo('acme', 'app', github({ [API]: slow, [TREE]: slow }).impl), 'nothing by name: we cannot tell, so neither missing nor none of the files').toEqual({ status: 'slow' })
    expect(await readRepo('acme', 'app', github({ [API]: { status: 503 }, [TREE]: { status: 503 } }).impl)).toEqual({ status: 'unread' })
  })
  it('the files\' host has a limit of its own: the same answer', async () => {
    silent()
    expect(await readRepo('acme', 'app', github({ [API]: repo, [TREE]: tree('package.json'), [`${RAW}/package.json`]: slow }).impl)).toEqual({ status: 'slow' })
  })
  it('a full read never says it is partial; the log names GitHub\'s numbers and never the repo', async () => {
    const log = silent()
    expect(await readRepo('acme', 'app', github({ [API]: repo, [TREE]: tree('package.json'), [`${RAW}/package.json`]: deps('viem') }).impl)).toMatchObject({ mainOnly: false })
    expect(log).not.toHaveBeenCalled()
    await readRepo('acme', 'app', github({ [API]: spent, [TREE]: spent }).impl)
    expect(log.mock.calls.flat().join(' ')).toContain('HTTP 403, remaining 0, of 60')
    expect(log.mock.calls.flat().join(' ')).not.toMatch(/acme|app/i)
  })
})

describe('lib and libs, when the main folder names no tools (run 1c)', () => {
  const py = (name: string, ...needs: string[]): Answer => ({ text: `[project]\nname = "${name}"\ndependencies = [${needs.map((n) => `"${n}"`).join(', ')}]\n` })
  it('crewAI\'s shape: a main pyproject.toml with none, packages in lib; the repo\'s own projects are left out', async () => {
    const g = github({
      [API]: repo, [TREE]: tree('pyproject.toml', 'lib/', 'src/'), [FOLDER('lib')]: tree('crew/', 'crew-core/', 'notes.md'), [`${RAW}/pyproject.toml`]: { text: '[project]\nname = "crew-workspace"\n' },
      [`${RAW}/lib/crew/pyproject.toml`]: py('crew', 'crew_core==1.2', 'openai>=2', 'httpx'), [`${RAW}/lib/crew-core/pyproject.toml`]: py('crew-core', 'httpx', 'rich'),
    })
    const r = await readRepo('acme', 'app', g.impl)
    if (r.status !== 'read') throw new Error(r.status)
    expect(r.tools.map((t) => t.address.split('/').pop())).toEqual(['openai', 'httpx', 'rich'])
    expect(r).toMatchObject({ ownPackages: 1, mainOnly: false })
    expect(countedOf(r.tools)).toEqual({ main: 3, more: 0, folders: ['lib'], allInFolders: true })
    expect(g.asked.some((a) => a.url.includes('/src'))).toBe(false)
  })
  it('langgraph\'s shape: no file in the main folder, packages in libs', async () => {
    const g = github({ [API]: repo, [TREE]: tree('README.md', 'libs/'), [FOLDER('libs')]: tree('graph/'), [`${RAW}/libs/graph/pyproject.toml`]: py('graph', 'pydantic') })
    expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ status: 'read', files: ['libs/graph/pyproject.toml'], tools: [{ address: 'pypi.org/project/pydantic' }] })
  })
  it('a main folder that names a tool: lib is not asked about', async () => {
    const g = github({ [API]: repo, [TREE]: tree('package.json', 'lib/'), [FOLDER('lib')]: tree('x/'), [`${RAW}/package.json`]: deps('viem'), [`${RAW}/lib/x/package.json`]: deps('zod') })
    expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ files: ['package.json'] })
    expect(g.asked.some((a) => a.url === FOLDER('lib') || a.url.includes('/lib/'))).toBe(false)
  })
})

describe('a recorded very large repo: openclaw/openclaw, 2026-12-27', () => {
  type Entry = [string, string, string]
  const listings = openclaw.listings as unknown as Record<'' | 'apps' | 'packages', Entry[]>
  const listing = (entries: readonly Entry[]): Answer => ({ body: { truncated: false, tree: entries.map(([path_, type, id]) => ({ path: path_, type, sha: id })) } })
  const BASE = 'https://api.github.com/repos/openclaw/openclaw'
  const idOf = (folder: string) => listings[''].find(([p]) => p === folder)![2]
  const answers = {
    [BASE]: { body: { full_name: 'openclaw/openclaw', private: false } }, [`${BASE}/git/trees/HEAD`]: listing(listings['']),
    [`${BASE}/git/trees/${idOf('apps')}`]: listing(listings.apps), [`${BASE}/git/trees/${idOf('packages')}`]: listing(listings.packages),
    ...Object.fromEntries(Object.entries(openclaw.files).map(([p, body]) => [`https://raw.githubusercontent.com/openclaw/openclaw/HEAD/${p}`, { body }])),
  }
  it('answers from four small listings, and never asks for the whole tree', async () => {
    expect(openclaw.entriesInWholeTree).toBeGreaterThan(70_000)
    const g = github(answers)
    const r = await readRepo('openclaw', 'openclaw', g.impl)
    if (r.status !== 'read') throw new Error(r.status)
    expect(g.asked.filter((a) => a.url.includes('api.github.com'))).toHaveLength(4)
    expect(g.asked.some((a) => a.url.includes('recursive'))).toBe(false)
    expect(countedOf(r.tools)).toMatchObject({ main: 72, folders: ['packages'], allInFolders: false })
    expect(r).toMatchObject({ unreadFiles: [], listCut: false, moreFolders: 0, moreFiles: Object.keys(openclaw.files).length - FILES_MAX })
    expect(r.ownPackages).toBeGreaterThan(0)
    expect(r.tools.some((t) => t.address.includes('@openclaw/'))).toBe(false)
  })
})

describe('the repo box', () => {
  it.each(['acme/app', ' github.com/acme/app ', 'https://github.com/acme/app/tree/main/src', 'https://www.github.com/acme/app.git', 'git@github.com:acme/app.git'])('%s', (t) => expect(repoOf(t)).toEqual({ owner: 'acme', name: 'app' }))
  it.each(['', 'acme', 'npmjs.com/package/viem', 'https://gitlab.com/acme/app', 'github.com/acme', 'a b/c', 'github.com/acme/app?skill=x'])('%s is not one', (t) => expect(repoOf(t)).toBeNull())
})

describe('a package: what its registry says it lists', () => {
  const NPM = 'https://registry.npmjs.org/@acme%2ftool/latest'
  const PYPI = 'https://pypi.org/pypi/acme-tool/json'
  it('npm: the latest version\'s dependencies, nothing else, and only npm is asked', async () => {
    const g = github({ [NPM]: { body: { version: '2.0.0', dependencies: { zod: '4', '@types/node': '22' }, devDependencies: { vitest: '4' }, peerDependencies: { react: '19' } } } })
    expect(await readPackage('npm', '@acme/tool', g.impl)).toEqual({ status: 'read', address: 'npmjs.com/package/@acme/tool', tools: [{ address: 'npmjs.com/package/zod', in: 'package', versions: { 'npmjs.com/package/zod': '4' } }], packages: { names: 1, tools: 1 } })
    expect(g.asked.map((a) => [a.url, a.auth, a.redirect])).toEqual([[NPM, null, 'manual']])
  })
  it('PyPI: what it requires, without the optional extras', async () => {
    const g = github({ [PYPI]: { body: { info: { requires_dist: ['httpx>=0.27', 'pydantic<3,>=2', 'rich>=13; extra == "cli"', 'tomli; python_version < "3.11"'] } } } })
    const r = await readPackage('pypi', 'acme-tool', g.impl)
    expect(r.status === 'read' && r.tools.map((t) => t.address)).toEqual(['pypi.org/project/httpx', 'pypi.org/project/pydantic', 'pypi.org/project/tomli'])
  })
  it('it lists no tools: read, with none (never missing, never unread)', async () => {
    expect(await readPackage('npm', '@acme/tool', github({ [NPM]: { body: { version: '1.0.0' } } }).impl)).toMatchObject({ status: 'read', tools: [] })
    expect(await readPackage('pypi', 'acme-tool', github({ [PYPI]: { body: { info: { requires_dist: null } } } }).impl)).toMatchObject({ status: 'read', tools: [] })
  })
  it('not there · the registry fails · it answers with a redirect: three different things, and no redirect is followed', async () => {
    expect(await readPackage('npm', '@acme/tool', github({}).impl)).toEqual({ status: 'missing' })
    expect(await readPackage('npm', '@acme/tool', github({ [NPM]: { status: 500 } }).impl)).toEqual({ status: 'unread' })
    const g = github({ [NPM]: { status: 302, location: 'https://evil.example/x' } })
    expect(await readPackage('npm', '@acme/tool', g.impl)).toEqual({ status: 'unread' })
    expect(g.asked).toHaveLength(1)
  })
})

describe('what the repo itself declares (Etap 17)', () => {
  const ws = (...patterns: string[]): Answer => ({ body: { workspaces: patterns } })
  it('modelcontextprotocol/servers\' shape: `"workspaces": ["src/*"]` is followed, and the answer says what was looked into and what was not', async () => {
    const g = github({
      [API]: repo, [TREE]: tree('.mcp.json', 'package.json', 'Cargo.toml', 'go.mod', 'src/', 'docs/', 'scripts/', '.github/'),
      [`${RAW}/.mcp.json`]: { body: { mcpServers: { docs: { url: 'https://docs.example.com/mcp' } } } },
      [`${RAW}/package.json`]: { body: { workspaces: ['src/*'], dependencies: { '@acme/everything': '*' }, devDependencies: { eslint: '9' } } },
      [FOLDER('src')]: tree('everything/', 'fetch/', 'README.md'),
      [`${RAW}/src/everything/package.json`]: { body: { name: '@acme/everything', dependencies: { express: '5', zod: '3' }, devDependencies: { vitest: '2' }, optionalDependencies: { fsevents: '2' } } },
      [`${RAW}/src/fetch/pyproject.toml`]: { text: '[project]\nname = "mcp-server-fetch"\ndependencies = ["httpx>=0.27"]\n\n[project.optional-dependencies]\ndev = ["pytest"]\n\n[dependency-groups]\ndev = ["ruff"]\n' },
    })
    const r = await readRepo('acme', 'app', g.impl)
    if (r.status !== 'read') throw new Error(r.status)
    expect(r.files).toEqual(['.mcp.json', 'package.json', 'src/everything/package.json', 'src/fetch/pyproject.toml'])
    expect(r.tools.map((t) => t.address).sort()).toEqual(['docs.example.com', 'npmjs.com/package/express', 'npmjs.com/package/zod', 'pypi.org/project/httpx'])
    // The headline is the main folder's number; what the declared packages add is said apart.
    expect(countedOf(r.tools)).toEqual({ main: 1, more: 3, folders: ['src'], allInFolders: false })
    expect(r.looked).toEqual([{ under: 'src', folders: 2, declared: true, names: ['everything', 'fetch'] }])
    // Dot-folders are not counted as folders left out.
    expect(r.skipped).toEqual({ count: 2, names: ['docs', 'scripts'] })
    expect(r.languages).toEqual(['Rust', 'Go'])
    expect(r.deeper).toBe(0)
    // Dev dependencies and optional extras are not counted.
    for (const left of ['eslint', 'vitest', 'fsevents', 'pytest', 'ruff']) expect(r.tools.some((t) => t.address.endsWith(`/${left}`)), left).toBe(false)
    expect(g.asked.some((a) => /docs|scripts|\.github/.test(a.url.split('/HEAD/')[1] ?? a.url.split('/git/trees/')[1] ?? ''))).toBe(false)
  })
  it('pnpm-workspace.yaml is asked for by name when the main folder has it; a named folder needs no listing; a nested one is found through its parent', async () => {
    const g = github({
      [API]: repo, [TREE]: tree('package.json', 'pnpm-workspace.yaml', 'ui-tui/', 'web/', 'agent/'),
      [`${RAW}/package.json`]: deps('viem'),
      [`${RAW}/pnpm-workspace.yaml`]: { text: "packages:\n  - web\n  - ui-tui/pkgs/*\n  - '!web/old'\n\nengineStrict: true\n" },
      [`${RAW}/web/package.json`]: deps('react'),
      [FOLDER('ui-tui')]: tree('pkgs/', 'package.json'), [FOLDER('pkgs')]: tree('ink/', 'notes.md'),
      [`${RAW}/ui-tui/pkgs/ink/package.json`]: deps('chalk'),
    })
    const r = await readRepo('acme', 'app', g.impl)
    if (r.status !== 'read') throw new Error(r.status)
    expect(r.files).toEqual(['package.json', 'web/package.json', 'ui-tui/pkgs/ink/package.json'])
    expect(r.tools.map((t) => t.address).sort()).toEqual(['npmjs.com/package/chalk', 'npmjs.com/package/react', 'npmjs.com/package/viem'])
    expect(r.looked).toEqual([
      { under: 'ui-tui/pkgs', folders: 1, declared: true, names: ['ink'] },
      { under: '', folders: 1, declared: true, names: ['web'] },
    ])
    expect(r.skipped).toEqual({ count: 1, names: ['agent'] })
    // `web` was asked for by name: its folder was never listed.
    expect(g.asked.some((a) => a.url === FOLDER('web'))).toBe(false)
    // The workspace file names folders, never tools.
    expect(r.files).not.toContain('pnpm-workspace.yaml')
  })
  it('uv\'s members and the usual folders together: each folder is looked into once', async () => {
    const g = github({
      [API]: repo, [TREE]: tree('pyproject.toml', 'packages/', 'extras/'),
      [`${RAW}/pyproject.toml`]: { text: '[project]\nname = "ws"\ndependencies = ["requests"]\n\n[tool.uv.workspace]\nmembers = ["packages/*", "extras/one"]\n' },
      [FOLDER('packages')]: tree('core/'),
      [`${RAW}/packages/core/pyproject.toml`]: { text: '[project]\nname = "core"\ndependencies = ["httpx"]\n' },
      [`${RAW}/extras/one/pyproject.toml`]: { text: '[project]\nname = "one"\ndependencies = ["click", "core"]\n' },
    })
    const r = await readRepo('acme', 'app', g.impl)
    if (r.status !== 'read') throw new Error(r.status)
    expect(r.files).toEqual(['pyproject.toml', 'packages/core/pyproject.toml', 'extras/one/pyproject.toml'])
    expect(g.asked.filter((a) => a.url === `${RAW}/packages/core/pyproject.toml`)).toHaveLength(1)
    expect(g.asked.filter((a) => a.url === FOLDER('packages'))).toHaveLength(1)
    expect(r.tools.map((t) => t.address).sort()).toEqual(['pypi.org/project/click', 'pypi.org/project/httpx', 'pypi.org/project/requests'])
    expect(r.looked).toEqual([{ under: 'packages', folders: 1, declared: true, names: ['core'] }, { under: 'extras', folders: 1, declared: true, names: ['one'] }])
    expect(r.skipped).toEqual({ count: 0, names: [] })
  })
  it('one level of each pattern; a pattern that asks for more is counted, and one that leaves the repo is not followed', async () => {
    const g = github({
      [API]: repo, [TREE]: tree('package.json', 'mods/'), [`${RAW}/package.json`]: ws('mods/**', '../outside/*', '/etc/*'),
      [FOLDER('mods')]: tree('a/'), [`${RAW}/mods/a/package.json`]: deps('zod'),
    })
    const r = await readRepo('acme', 'app', g.impl)
    if (r.status !== 'read') throw new Error(r.status)
    expect(r.tools.map((t) => t.address)).toEqual(['npmjs.com/package/zod'])
    expect(r.deeper).toBe(1)
    expect(g.asked.some((a) => /outside|etc/.test(a.url))).toBe(false)
    for (const a of g.asked) expect(REPO_HOSTS).toContain(new URL(a.url).hostname)
  })
  it('the same limits: declared folders go first, and no more than FOLDERS_MAX are looked into', async () => {
    const many = Array.from({ length: FOLDERS_MAX + 5 }, (_, i) => `m${String(i).padStart(3, '0')}/`)
    const g = github({
      [API]: repo, [TREE]: tree('package.json', 'mods/', 'apps/'), [`${RAW}/package.json`]: ws('mods/*'),
      [FOLDER('mods')]: tree(...many), [FOLDER('apps')]: tree('web/'), [`${RAW}/apps/web/package.json`]: deps('react'),
    })
    const r = await readRepo('acme', 'app', g.impl)
    if (r.status !== 'read') throw new Error(r.status)
    expect(r.moreFolders).toBe(6)
    expect(g.asked.some((a) => a.url.includes('/apps/web/'))).toBe(false)
    expect(g.asked.length).toBeLessThanOrEqual(5 + FOLDERS_MAX * 6)
  })
  it('a declared folder whose list does not come is named as not read', async () => {
    const g = github({ [API]: repo, [TREE]: tree('package.json', 'mods/'), [`${RAW}/package.json`]: { body: { workspaces: ['mods/*'], dependencies: { viem: '2' } } }, [FOLDER('mods')]: { status: 502 } })
    expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ status: 'read', files: ['package.json'], unreadFiles: ['mods/'], looked: [] })
  })
  it('a repo that declares nothing, like run-llama/llama_index: its main folder, and the folders left out are counted and named', async () => {
    const g = github({
      [API]: repo, [TREE]: tree('pyproject.toml', 'docs/', 'llama-dev/', 'llama-index-core/', 'llama-index-integrations/', 'scripts/'),
      [`${RAW}/pyproject.toml`]: { text: '[project]\nname = "llama-index"\ndependencies = ["nltk>=3.9"]\n\n[dependency-groups]\ndev = ["black"]\n' },
    })
    const r = await readRepo('acme', 'app', g.impl)
    if (r.status !== 'read') throw new Error(r.status)
    expect(r.tools.map((t) => t.address)).toEqual(['pypi.org/project/nltk'])
    expect(r.looked).toEqual([])
    expect(r.skipped).toEqual({ count: 5, names: ['docs', 'llama-dev', 'llama-index-core'] })
  })
  it('when GitHub refuses its lists, what was left out cannot be counted, and the answer says so', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const g = github({ [API]: { status: 429 }, [TREE]: { status: 429 }, 'https://raw.githubusercontent.com/acme/app/HEAD/package.json': deps('viem') })
    expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ status: 'read', mainOnly: true, skipped: null, looked: [] })
    vi.restoreAllMocks()
  })
})
