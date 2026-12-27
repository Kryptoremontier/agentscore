/** Etap 16: reading a public repo. Two hosts, limits, and four different answers. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { FILE_BYTES, FILES_MAX, PACKAGE_HOSTS, REPO_HOSTS, filesToRead, readPackage, readRepo, repoOf } from '../repo-read'

type Answer = { status?: number; body?: unknown; location?: string; text?: string }
/** GitHub, played: answers by URL; anything else is 404. Every request is kept. */
function github(answers: Record<string, Answer>) {
  const asked: Array<{ url: string; auth: string | null; redirect?: string }> = []
  const impl = async (url: string, init: RequestInit) => {
    asked.push({ url, auth: (init.headers as Record<string, string>).authorization ?? null, redirect: init.redirect })
    const a = answers[url]
    if (!a) return new Response('', { status: 404 })
    return new Response(a.text ?? JSON.stringify(a.body ?? {}), { status: a.status ?? 200, headers: a.location ? { location: a.location } : {} })
  }
  return { impl, asked }
}
const API = 'https://api.github.com/repos/acme/app'
const TREE = `${API}/git/trees/HEAD?recursive=1`
const RAW = 'https://raw.githubusercontent.com/Acme/App/HEAD'
const repo = { body: { full_name: 'Acme/App', private: false } }
const tree = (...paths: string[]): Answer => ({ body: { truncated: false, tree: paths.map((p) => ({ path: p, type: 'blob' })) } })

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
    const ok = github({ [API]: { status: 301, location: moved }, [moved]: repo, [TREE]: { status: 301, location: `${moved}/git/trees/HEAD?recursive=1` }, [`${moved}/git/trees/HEAD?recursive=1`]: tree('README.md') })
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
    expect(await readRepo('acme', 'app', github({ [API]: repo, [TREE]: tree('README.md', 'deep/er/package.json') }).impl)).toEqual({ status: 'no-files', repo: 'Acme/App' })
    expect(await readRepo('acme', 'app', github({ [API]: repo, [TREE]: { status: 409 } }).impl)).toEqual({ status: 'no-files', repo: 'Acme/App' })
  })
  it('there, with files that name no tool', async () => {
    const g = github({ [API]: repo, [TREE]: tree('package.json'), [`${RAW}/package.json`]: { body: { devDependencies: { vitest: '4' } } } })
    expect(await readRepo('acme', 'app', g.impl)).toMatchObject({ status: 'read', tools: [] })
  })
  it.each([[403, 'its limit'], [500, 'an error']])('the read failed: GitHub answers %i (%s)', async (status) =>
    expect(await readRepo('acme', 'app', github({ [API]: { status }, [TREE]: { status } }).impl)).toEqual({ status: 'unread' }))
  it('the read failed: GitHub does not answer', async () =>
    expect(await readRepo('acme', 'app', async () => { throw new Error('timeout') })).toEqual({ status: 'unread' }))
})

describe('the limits', () => {
  it('main folder first, then the workspace folders\' direct children; at most 20, and how many more', () => {
    const many = Array.from({ length: 30 }, (_, i) => `packages/p${String(i).padStart(2, '0')}/package.json`)
    const { files, more } = filesToRead(['apps/web/.mcp.json', 'node_modules/x/package.json', 'packages/a/b/package.json', 'package.json', '.mcp.json', 'services/api/requirements.txt', 'examples/x/package.json', ...many])
    expect(files.slice(0, 4)).toEqual(['.mcp.json', 'package.json', 'apps/web/.mcp.json', 'packages/p00/package.json'])
    expect(files).toHaveLength(FILES_MAX)
    expect(more).toBe(34 - FILES_MAX)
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
      [API]: repo, [TREE]: tree('package.json', 'packages/ui/package.json'),
      [`${RAW}/package.json`]: { body: { name: 'root', dependencies: { '@acme/ui': '^1', self: 'github:acme/app', viem: '2' } } },
      [`${RAW}/packages/ui/package.json`]: { body: { name: '@acme/ui', dependencies: { viem: '2', clsx: '2' } } },
    })
    const r = await readRepo('acme', 'app', g.impl)
    expect(r.status === 'read' && r.tools.map((t) => t.address)).toEqual(['npmjs.com/package/viem', 'npmjs.com/package/clsx'])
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
    expect(await readPackage('npm', '@acme/tool', g.impl)).toEqual({ status: 'read', address: 'npmjs.com/package/@acme/tool', tools: [{ address: 'npmjs.com/package/zod', in: 'package' }] })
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
