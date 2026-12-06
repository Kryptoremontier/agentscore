import { beforeEach, describe, expect, it } from 'vitest'
import { checkItemExists, EXISTENCE_HOSTS, forgetItemExistenceForTests } from '../item-existence'

/**
 * Etap 10b: whether a thing exists is asked only of GitHub, npm and PyPI. These tests stand in
 * for the three hosts and hold the rule that matters most: no request ever leaves for another host,
 * whatever a redirect says.
 */

type Reply = { status: number; body?: unknown; headers?: Record<string, string>; text?: string }

function hosts(replies: Record<string, Reply | (() => Reply)>) {
  const asked: string[] = []
  const fetchImpl = async (url: string, init: RequestInit) => {
    asked.push(url)
    expect(init.redirect).toBe('manual')
    const r = replies[url]
    if (!r) throw new Error(`no stand-in for ${url}`)
    const reply = typeof r === 'function' ? r() : r
    const body = reply.text ?? (reply.body === undefined ? '' : JSON.stringify(reply.body))
    return new Response([301, 302, 304].includes(reply.status) ? null : body, { status: reply.status, headers: reply.headers })
  }
  return { asked, fetchImpl }
}

const API = 'https://api.github.com/repos/'

beforeEach(() => forgetItemExistenceForTests())

describe('GitHub', () => {
  it("a repository that exists, in GitHub's own letter case", async () => {
    const { fetchImpl, asked } = hosts({ [`${API}sonarsource/sonarqube-mcp-server`]: { status: 200, body: { full_name: 'SonarSource/sonarqube-mcp-server', private: false } } })
    expect(await checkItemExists({ host: 'github', owner: 'sonarsource', repo: 'sonarqube-mcp-server' }, fetchImpl))
      .toEqual({ status: 'exists', canonical: 'github.com/SonarSource/sonarqube-mcp-server' })
    expect(asked).toEqual([`${API}sonarsource/sonarqube-mcp-server`])
  })

  it('a typo: GitHub says 404, and that is the answer', async () => {
    const { fetchImpl } = hosts({ [`${API}acme/weather-mpc`]: { status: 404, body: { message: 'Not Found' } } })
    expect(await checkItemExists({ host: 'github', owner: 'acme', repo: 'weather-mpc' }, fetchImpl)).toEqual({ status: 'missing' })
  })

  it('a renamed repository: the API redirect is followed once, on the same host', async () => {
    const { fetchImpl } = hosts({
      [`${API}old/name`]: { status: 301, headers: { location: 'https://api.github.com/repositories/42' } },
      'https://api.github.com/repositories/42': { status: 200, body: { full_name: 'New/Name' } },
    })
    expect(await checkItemExists({ host: 'github', owner: 'old', repo: 'name' }, fetchImpl)).toEqual({ status: 'exists', canonical: 'github.com/New/Name' })
  })

  it('a redirect to any other host is never followed', async () => {
    const { fetchImpl, asked } = hosts({
      [`${API}a/b`]: { status: 301, headers: { location: 'https://169.254.169.254/latest/meta-data' } },
      'https://github.com/a/b': { status: 302, headers: { location: 'http://localhost:8080/admin' } },
    })
    expect(await checkItemExists({ host: 'github', owner: 'a', repo: 'b' }, fetchImpl)).toEqual({ status: 'unchecked' })
    for (const url of asked) expect((EXISTENCE_HOSTS as readonly string[])).toContain(new URL(url).hostname)
  })

  it("rate-limited by the API: the repository's own page answers, with its own spelling", async () => {
    const page = '<html><head><meta property="og:url" content="https://github.com/ModelContextProtocol/Servers" /></head>'
    const { fetchImpl } = hosts({
      [`${API}modelcontextprotocol/servers`]: { status: 403, body: { message: 'API rate limit exceeded' } },
      'https://github.com/modelcontextprotocol/servers': { status: 200, text: page },
    })
    expect(await checkItemExists({ host: 'github', owner: 'modelcontextprotocol', repo: 'servers' }, fetchImpl))
      .toEqual({ status: 'exists', canonical: 'github.com/ModelContextProtocol/Servers' })
  })

  it('rate-limited and the page says 404: missing; the page without its address: we could not ask', async () => {
    const a = hosts({ [`${API}a/b`]: { status: 429 }, 'https://github.com/a/b': { status: 404, text: 'Not Found' } })
    expect(await checkItemExists({ host: 'github', owner: 'a', repo: 'b' }, a.fetchImpl)).toEqual({ status: 'missing' })
    const b = hosts({ [`${API}c/d`]: { status: 500 }, 'https://github.com/c/d': { status: 200, text: '<html>sign in</html>' } })
    expect(await checkItemExists({ host: 'github', owner: 'c', repo: 'd' }, b.fetchImpl)).toEqual({ status: 'unchecked' })
  })

  it('a name that is not a name is never put in a path', async () => {
    const { fetchImpl, asked } = hosts({})
    expect(await checkItemExists({ host: 'github', owner: '..', repo: 'x' }, fetchImpl)).toEqual({ status: 'missing' })
    expect(await checkItemExists({ host: 'github', owner: 'a', repo: 'b/../../c' }, fetchImpl)).toEqual({ status: 'missing' })
    expect(asked).toEqual([])
  })
})

describe('npm and PyPI', () => {
  it('a package that exists; a scoped name is one path segment', async () => {
    const { fetchImpl, asked } = hosts({
      'https://registry.npmjs.org/left-pad': { status: 200, body: {} },
      'https://registry.npmjs.org/@azure%2fmcp': { status: 200, body: {} },
      'https://pypi.org/pypi/mcp-grafana/json': { status: 200, body: {} },
    })
    expect(await checkItemExists({ host: 'npm', name: 'left-pad' }, fetchImpl)).toEqual({ status: 'exists', canonical: null })
    expect(await checkItemExists({ host: 'npm', name: '@azure/mcp' }, fetchImpl)).toEqual({ status: 'exists', canonical: null })
    expect(await checkItemExists({ host: 'pypi', name: 'mcp-grafana' }, fetchImpl)).toEqual({ status: 'exists', canonical: null })
    expect(asked).toHaveLength(3)
  })

  it('an unknown package is missing; a failing registry is not an answer', async () => {
    const { fetchImpl } = hosts({
      'https://registry.npmjs.org/no-such-pkg': { status: 404, body: { error: 'Not found' } },
      'https://pypi.org/pypi/no-such-project/json': { status: 404 },
      'https://registry.npmjs.org/flaky': { status: 503 },
    })
    expect(await checkItemExists({ host: 'npm', name: 'no-such-pkg' }, fetchImpl)).toEqual({ status: 'missing' })
    expect(await checkItemExists({ host: 'pypi', name: 'no-such-project' }, fetchImpl)).toEqual({ status: 'missing' })
    expect(await checkItemExists({ host: 'npm', name: 'flaky' }, fetchImpl)).toEqual({ status: 'unchecked' })
  })

  it('a thrown request (a timeout) is "could not ask", never "missing"', async () => {
    const fetchImpl = async () => { throw new Error('timeout') }
    expect(await checkItemExists({ host: 'pypi', name: 'requests' }, fetchImpl)).toEqual({ status: 'unchecked' })
  })
})

describe('what is remembered', () => {
  it('a definite answer is asked once; "could not ask" is asked again', async () => {
    let n = 0
    const { fetchImpl, asked } = hosts({
      'https://registry.npmjs.org/left-pad': { status: 200, body: {} },
      'https://registry.npmjs.org/flaky': () => (++n === 1 ? { status: 503 } : { status: 200, body: {} }),
    })
    await checkItemExists({ host: 'npm', name: 'left-pad' }, fetchImpl)
    await checkItemExists({ host: 'npm', name: 'left-pad' }, fetchImpl)
    expect(asked.filter((u) => u.endsWith('left-pad'))).toHaveLength(1)
    expect((await checkItemExists({ host: 'npm', name: 'flaky' }, fetchImpl)).status).toBe('unchecked')
    expect((await checkItemExists({ host: 'npm', name: 'flaky' }, fetchImpl)).status).toBe('exists')
  })

  it('"missing" is kept for ten minutes only: a package may be published', async () => {
    let t = 0
    let live = false
    const { fetchImpl } = hosts({ 'https://registry.npmjs.org/soon': () => (live ? { status: 200, body: {} } : { status: 404 }) })
    expect((await checkItemExists({ host: 'npm', name: 'soon' }, fetchImpl, () => t)).status).toBe('missing')
    live = true
    t = 5 * 60_000
    expect((await checkItemExists({ host: 'npm', name: 'soon' }, fetchImpl, () => t)).status).toBe('missing')
    t = 11 * 60_000
    expect((await checkItemExists({ host: 'npm', name: 'soon' }, fetchImpl, () => t)).status).toBe('exists')
  })
})
