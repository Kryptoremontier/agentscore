/**
 * Etap 14c — "What it does": the declared category. The mapping per category, the tie rule, a failed
 * read (never "Other"), the seed group only when the source said nothing, the read's hosts and the
 * GitHub pause, and the API's shape.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import {
  ITEM_CATEGORIES, CATEGORY_IDS, categoryOfWords, categoryOf, categoryForApi, encodeCategory, decodeCategory,
  categoryIn, type CategoryId, type CategoryView,
} from '../item-category'
import { readDeclaredWords, refKey, categoryOfOasf, resetGithubPauseForTests, CATEGORY_HOSTS } from '../item-category-read'
import { WHERE_IT_RUNS } from '../item-category'
import { CATEGORY_NAMES, CATEGORY_NONE, CATEGORY_UNREAD, categoryExplainer, categoryFrom } from '../people-copy'
import { SEED_ITEMS, ourCategoryOf } from '../seed-items'
import { parseItemAddress } from '../item-address'
import { readFileSync } from 'node:fs'
import path from 'node:path'

describe('the mapping', () => {
  // One real-looking declared word per category (topics, keywords, classifiers as their sources spell them).
  const ONE: Record<CategoryId, string[]> = {
    coding: ['code-review', 'developer-tools'],
    data: ['postgresql', 'vector-database'],
    web: ['web-scraping', 'browser-automation'],
    search: ['search-engine', 'rag'],
    files: ['pdf', 'Office/Business :: Office Suites'],
    communication: ['slack', 'email'],
    productivity: ['project-management', 'calendar'],
    payments: ['payments', 'x402'],
    crypto: ['ethereum', 'smart-contracts'],
    cloud: ['kubernetes', 'terraform'],
    security: ['oauth', 'secrets'],
    media: ['image-generation', 'speech'],
  }
  for (const id of CATEGORY_IDS) {
    it(`${id}: its declared words map to it`, () => {
      expect(categoryOfWords(ONE[id])?.category).toBe(id)
    })
  }
  it('twelve categories, each named in the copy', () => {
    expect(ITEM_CATEGORIES).toHaveLength(12)
    for (const id of CATEGORY_IDS) expect(CATEGORY_NAMES[id]).toBeTruthy()
  })
  it('whole tokens only: "artificial-intelligence" is not "art", "web3" is not "web", "dockerfile" is not "docker"', () => {
    expect(categoryOfWords(['artificial-intelligence'])).toBeNull()
    expect(categoryOfWords(['web3'])?.category).toBe('crypto')
    expect(categoryOfWords(['Dockerfile'])).toBeNull()
  })
  it('a language counts only where it names a field', () => {
    expect(categoryOfWords(['TypeScript'])).toBeNull()
    expect(categoryOfWords(['Python'])).toBeNull()
    expect(categoryOfWords(['Solidity'])?.category).toBe('crypto')
    expect(categoryOfWords(['HCL'])?.category).toBe('cloud')
  })
  it('nothing that maps: no category (null), never a guess', () => {
    expect(categoryOfWords([])).toBeNull()
    expect(categoryOfWords(['mcp', 'model-context-protocol', 'ai', 'llm'])).toBeNull()
    // a word that names more than one field says nothing on its own
    expect(categoryOfWords(['automation'])).toBeNull()
    expect(categoryOfWords(['browser-automation'])?.category).toBe('web')
  })
  it('the matched words are kept, each once', () => {
    expect(categoryOfWords(['mcp', 'browser', 'web-scraping', 'playwright'])).toEqual({ category: 'web', words: ['browser', 'web-scraping', 'playwright'] })
  })
})

describe('the tie rule (written at the top of item-category.ts)', () => {
  it('more matching declared words wins', () => {
    // one data word, two web words
    expect(categoryOfWords(['database', 'browser', 'scraping'])?.category).toBe('web')
  })
  it('a tie takes the first in the table', () => {
    // one coding word, one cloud word: coding is first
    expect(categoryOfWords(['kubernetes', 'git'])?.category).toBe('coding')
    // one web word, one data word: data is before web
    expect(categoryOfWords(['browser', 'sql'])?.category).toBe('data')
  })
  it('the order of the declared words does not matter', () => {
    expect(categoryOfWords(['sql', 'browser'])?.category).toBe(categoryOfWords(['browser', 'sql'])?.category)
  })
})

// What the 44 repositories' recorded GitHub words map to (2026-12-15), and where that differs from ours.
const SEED_THEIRS = 10
const SEED_DIFFER = [
  'stripe/agent-toolkit:productivity', 'atlassian/atlassian-mcp-server:coding', 'getsentry/sentry-mcp:productivity',
  'elizaOS/eliza:communication', 'langchain-ai/langgraph:search',
]

describe('a read, none, and our label (Etap 14d)', () => {
  it('outside the seed file a failed read is unread: never "Other"', () => {
    expect(categoryOf(null)).toEqual({ status: 'unread' })
    expect(categoryOf(null, null)).toEqual({ status: 'unread' })
    expect(categoryForApi({ status: 'unread' })).toEqual({ category: null, categoryStatus: 'unread' })
  })
  it('outside the seed file what it declares is the only source', () => {
    expect(categoryOf({ source: 'npm', words: ['postgres', 'mcp'] })).toEqual({ status: 'declared', category: 'data', source: 'npm', words: ['postgres'] })
    expect(categoryOf({ source: 'github', words: ['solidity'] }, null)).toMatchObject({ category: 'crypto', source: 'github' })
  })
  it('a seed: our label wins over what its makers declare, and keeps theirs beside it for the "?"', () => {
    expect(categoryOf({ source: 'github', words: ['postgres'] }, 'payments'))
      .toEqual({ status: 'declared', category: 'payments', source: 'list', words: [], theirs: { category: 'data', source: 'github' } })
    expect(categoryOf({ source: 'github', words: ['ai'] }, 'coding')).toEqual({ status: 'declared', category: 'coding', source: 'list', words: [] })
    expect(categoryOf('no-source', 'coding')).toEqual({ status: 'declared', category: 'coding', source: 'list', words: [] })
    // Our label does not depend on the read: a seed whose read failed still has it, with nothing beside it.
    expect(categoryOf(null, 'coding')).toEqual({ status: 'declared', category: 'coding', source: 'list', words: [] })
  })
  it('the API answer of our label is ours, with no words, and nothing of theirs', () => {
    expect(categoryForApi(categoryOf({ source: 'github', words: ['postgres'] }, 'payments')))
      .toEqual({ category: { id: 'payments', name: 'Payments & commerce', source: 'list', words: [] }, categoryStatus: 'declared' })
  })
  it('the wire carries what its makers declare after our label, and only after ours', () => {
    const v = categoryOf({ source: 'github', words: ['postgres'] }, 'payments')
    expect(encodeCategory(v)).toBe('payments:list:data:github')
    expect(decodeCategory('payments:list:data:github')).toEqual({ status: 'declared', category: 'payments', source: 'list', words: [], theirs: { category: 'data', source: 'github' } })
    expect(decodeCategory('coding:list')).toEqual({ status: 'declared', category: 'coding', source: 'list', words: [] })
    expect(decodeCategory('data:github:coding:npm')).toEqual({ status: 'declared', category: 'data', source: 'github', words: [] })
  })
  it('no label and nothing said: "No category declared"', () => {
    expect(categoryOf({ source: 'github', words: [] }, null)).toEqual({ status: 'none' })
    expect(categoryOf('no-source', null)).toEqual({ status: 'none' })
    expect(categoryOf('no-source')).toEqual({ status: 'none' })
    expect(CATEGORY_NONE).toBe('No category declared')
    expect(CATEGORY_UNREAD).toBe('Couldn’t read its category')
  })
  it('words that name where a tool runs say nothing about what it does (the owner\'s list)', () => {
    expect(WHERE_IT_RUNS).toEqual(['claude-code', 'claude-code-plugin', 'gemini-cli-extension', 'vscode', 'cli', 'plugin', 'extension', 'vibe-coding'])
    for (const w of WHERE_IT_RUNS) expect(categoryOfWords([w]), w).toBeNull()
    expect(categoryOfWords(['Claude Code', 'VSCode', 'CLI'])).toBeNull() // any spelling of the whole word
    // A longer word keeps its own meaning: api-testing is testing; agentic-workflow is a workflow.
    expect(categoryOfWords(['api-testing', 'claude-code', 'vscode'])).toEqual({ category: 'coding', words: ['api-testing'] })
    expect(categoryOfWords(['gemini-cli-extension', 'workflows'])).toEqual({ category: 'productivity', words: ['workflows'] })
  })
  it('every seed has one of the twelve, chosen from a line it says about itself', () => {
    for (const s of SEED_ITEMS) {
      expect(CATEGORY_IDS, s.address).toContain(s.ourCategory)
      expect(s.described.trim().length, s.address).toBeGreaterThan(10)
    }
    expect(SEED_ITEMS.find((s) => s.address === 'github.com/anthropics/skills')?.ourCategory).toBe('coding')
    expect(SEED_ITEMS.find((s) => s.address === 'github.com/microsoft/mcp')?.ourCategory).toBe('cloud')
    expect(SEED_ITEMS.some((s) => s.address === 'github.com/prisma/mcp')).toBe(false) // archived: off the list
  })
  it('on the words the 44 repositories declared (recorded 2026-12-15): every seed shows our label, theirs is kept where it differs', () => {
    const recorded = JSON.parse(readFileSync(path.join(__dirname, '..', '..', '..', 'tests', 'e2e', 'github-recorded.json'), 'utf8')).repos as Record<string, string[]>
    const shown = SEED_ITEMS.map((s) => {
      const p = parseItemAddress(s.address)
      const ref = p.status === 'item' ? p.item.existence : null
      const read = ref?.host === 'github' ? { source: 'github' as const, words: recorded[`${ref.owner}/${ref.repo}`.toLowerCase()] } : 'no-source' as const
      if (read !== 'no-source') expect(read.words, s.address).toBeDefined()
      return { s, view: categoryOf(read, ourCategoryOf(s.address)) }
    })
    for (const { s, view } of shown) expect(view, s.address).toMatchObject({ status: 'declared', category: s.ourCategory, source: 'list' })
    const theirs = shown.filter(({ view }) => view.status === 'declared' && view.theirs)
    const differ = theirs.filter(({ s, view }) => view.status === 'declared' && view.theirs!.category !== s.ourCategory).map(({ s, view }) => `${s.address.replace('github.com/', '')}:${view.status === 'declared' ? view.theirs!.category : ''}`)
    expect(theirs).toHaveLength(SEED_THEIRS)
    expect(differ).toEqual(SEED_DIFFER)
  })
  it('our label is the seed file\'s, by address, and nothing else has one', () => {
    expect(ourCategoryOf('github.com/stripe/agent-toolkit')).toBe('payments')
    expect(ourCategoryOf('GITHUB.COM/Stripe/Agent-Toolkit')).toBe('payments') // the same atom, another letter case
    expect(ourCategoryOf('cursor.com')).toBe('coding')
    expect(ourCategoryOf('github.com/acme/not-on-the-list')).toBeNull()
    expect(ourCategoryOf('github.com/anthropics/skills?skill=pdf')).toBeNull() // a skill in a listed repository is not the seed
    expect(ourCategoryOf('npmjs.com/package/mcp-handler')).toBeNull()
  })
  it('the source says it is ours, and the "?" says it is not a rating, and what its makers declare when they do', () => {
    expect(categoryFrom('list')).toBe('from AgentScore’s list')
    expect(categoryExplainer('list')).toBe('Its makers did not declare a category. This is our label for it, not a rating.')
    expect(categoryExplainer('list', { name: 'Coding & dev tools', source: 'github' }))
      .toBe('This is our label for it, not a rating. Its makers declare Coding & dev tools (its GitHub topics).')
    expect(categoryExplainer('list', { name: 'Web & browser', source: 'github' }, true))
      .toBe('This is our label for it, not a rating. Its makers declare the same (its GitHub topics).')
  })
  it('the explainer says where it was read and that it is not a rating', () => {
    expect(categoryExplainer('github')).toBe('It says so itself (its GitHub topics). This is not a rating, and people’s trust does not depend on it.')
  })
  it('OASF: a failed read is unread; skills and domains map like any declared words', () => {
    expect(categoryOfOasf(null, [])).toEqual({ status: 'unread' })
    expect(categoryOfOasf(['natural_language_processing/information_retrieval_synthesis/search'], [])).toMatchObject({ status: 'declared', category: 'search', source: 'oasf' })
    expect(categoryOfOasf([], [])).toEqual({ status: 'none' })
    // How to trust or pay it is not what it does: the ERC-8004 trust models and the x402 flag are left out.
    expect(categoryOfOasf(['crypto-economic', 'reputation', 'tee-attestation', 'x402'], [])).toEqual({ status: 'none' })
    expect(categoryOfOasf(['crypto-economic', 'x402'], ['defi'])).toMatchObject({ category: 'crypto', words: ['defi'] })
  })
})

describe('on the wire and in the API', () => {
  const views: CategoryView[] = [
    { status: 'declared', category: 'coding', source: 'github', words: ['cli'] },
    { status: 'declared', category: 'crypto', source: 'list', words: [] },
    { status: 'none' },
    { status: 'unread' },
  ]
  it('encode / decode keeps category, source and status (the words stay off the list)', () => {
    for (const v of views) {
      const back = decodeCategory(encodeCategory(v))
      expect(back.status).toBe(v.status)
      if (v.status === 'declared' && back.status === 'declared') expect([back.category, back.source]).toEqual([v.category, v.source])
    }
    expect(decodeCategory('nonsense:github')).toEqual({ status: 'unread' })
    expect(decodeCategory(undefined)).toEqual({ status: 'unread' })
  })
  it('labels not read: every card is unread; read and absent: none', () => {
    expect(categoryIn(null, '0xA')).toEqual({ status: 'unread' })
    expect(categoryIn(undefined, '0xA')).toEqual({ status: 'unread' })
    expect(categoryIn(new Map(), '0xA')).toEqual({ status: 'none' })
    expect(categoryIn(new Map([['0xa', views[0]]]), '0xA')).toBe(views[0])
  })
  it('the API: a name and source, or null with its status', () => {
    expect(categoryForApi(views[0])).toEqual({ category: { id: 'coding', name: CATEGORY_NAMES.coding, source: 'github', words: ['cli'] }, categoryStatus: 'declared' })
    expect(categoryForApi({ status: 'none' })).toEqual({ category: null, categoryStatus: 'none' })
    expect(categoryForApi(null)).toEqual({ category: null, categoryStatus: 'unread' })
  })
})

describe('the read: fixed hosts only', () => {
  beforeEach(() => resetGithubPauseForTests())
  type Call = { url: string; init?: RequestInit }
  const fake = (answer: (url: string) => Response) => {
    const calls: Call[] = []
    const f = async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init })
      return answer(String(url))
    }
    return { calls, f: f as typeof fetch }
  }
  const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })

  it('the three hosts', () => {
    expect([...CATEGORY_HOSTS]).toEqual(['api.github.com', 'registry.npmjs.org', 'pypi.org'])
  })
  it('GitHub: topics and the primary language, from api.github.com', async () => {
    const { calls, f } = fake(() => json({ topics: ['mcp', 'postgres'], language: 'TypeScript' }))
    expect(await readDeclaredWords({ host: 'github', owner: 'acme', repo: 'db-mcp' }, f)).toEqual({ source: 'github', words: ['mcp', 'postgres', 'TypeScript'] })
    expect(calls.map((c) => c.url)).toEqual(['https://api.github.com/repos/acme/db-mcp'])
    expect(calls[0].init?.redirect).toBe('manual')
  })
  it('GitHub: a renamed repository is followed once, on api.github.com only', async () => {
    const { calls, f } = fake((url) => url.includes('/repos/acme/old')
      ? new Response(null, { status: 301, headers: { location: 'https://api.github.com/repositories/42' } })
      : json({ topics: ['cli'] }))
    expect((await readDeclaredWords({ host: 'github', owner: 'acme', repo: 'old' }, f)).words).toEqual(['cli'])
    expect(calls).toHaveLength(2)
    const away = fake(() => new Response(null, { status: 301, headers: { location: 'https://evil.example/x' } }))
    await expect(readDeclaredWords({ host: 'github', owner: 'acme', repo: 'old' }, away.f)).rejects.toThrow(/redirect/)
    expect(away.calls).toHaveLength(1)
  })
  it('GitHub: 404 is "nothing said"; 403 is a failed read and pauses GitHub', async () => {
    const gone = fake(() => json({ message: 'Not Found' }, 404))
    expect(await readDeclaredWords({ host: 'github', owner: 'a', repo: 'b' }, gone.f)).toEqual({ source: 'github', words: [] })
    const limited = fake(() => json({ message: 'rate limit' }, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '2000000000' }))
    await expect(readDeclaredWords({ host: 'github', owner: 'a', repo: 'b' }, limited.f, () => 1_000)).rejects.toThrow(/403/)
    // Paused: GitHub is not asked again until its reset.
    const after = fake(() => json({ topics: [] }))
    await expect(readDeclaredWords({ host: 'github', owner: 'a', repo: 'c' }, after.f, () => 2_000)).rejects.toThrow(/paused/)
    expect(after.calls).toHaveLength(0)
    expect(await readDeclaredWords({ host: 'github', owner: 'a', repo: 'c' }, after.f, () => 2_000_000_000_001)).toEqual({ source: 'github', words: [] })
  })
  it('GitHub: a server error or a broken answer is a failed read', async () => {
    await expect(readDeclaredWords({ host: 'github', owner: 'a', repo: 'b' }, fake(() => json({}, 502)).f)).rejects.toThrow()
    await expect(readDeclaredWords({ host: 'github', owner: 'a', repo: 'b' }, fake(() => new Response('<html>', { status: 200 })).f)).rejects.toThrow()
  })
  it('npm: the latest version\'s keywords; a scoped name keeps its scope in one path part', async () => {
    const { calls, f } = fake(() => json({ keywords: ['slack', 'mcp'] }))
    expect(await readDeclaredWords({ host: 'npm', name: '@acme/slack-mcp' }, f)).toEqual({ source: 'npm', words: ['slack', 'mcp'] })
    expect(calls[0].url).toBe('https://registry.npmjs.org/@acme%2fslack-mcp/latest')
  })
  it('PyPI: the Topic classifiers (without "Topic ::") and the keywords', async () => {
    const { calls, f } = fake(() => json({ info: { classifiers: ['Topic :: Database', 'License :: OSI Approved'], keywords: 'mcp, sql' } }))
    expect(await readDeclaredWords({ host: 'pypi', name: 'acme-sql' }, f)).toEqual({ source: 'pypi', words: ['Database', 'mcp', 'sql'] })
    expect(calls[0].url).toBe('https://pypi.org/pypi/acme-sql/json')
  })
  it('a name that is not a name is refused before any request', async () => {
    const { calls, f } = fake(() => json({}))
    await expect(readDeclaredWords({ host: 'github', owner: '..', repo: 'x' }, f)).rejects.toThrow()
    await expect(readDeclaredWords({ host: 'github', owner: 'a/b', repo: 'x' }, f)).rejects.toThrow()
    await expect(readDeclaredWords({ host: 'pypi', name: '../x' }, f)).rejects.toThrow()
    await expect(readDeclaredWords({ host: 'npm', name: 'a b' }, f)).rejects.toThrow()
    expect(calls).toHaveLength(0)
  })
  it('one cache key per source, case folded', () => {
    expect(refKey({ host: 'github', owner: 'Acme', repo: 'Tool' })).toBe('github:acme/tool')
    expect(refKey({ host: 'npm', name: '@Acme/x' })).toBe('npm:@acme/x')
  })
})
