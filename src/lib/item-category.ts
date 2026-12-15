/**
 * What it says it does: one category for an agent, a tool or a skill (Etap 14c), built like
 * lib/oasf-domain-map.ts — one pure mapping, a fixed list, no I/O.
 *
 * A category is DECLARED, like the declared topics (lib/declared-topics.ts): read from what the
 * thing says about itself, mapped here, shown on a card. Nobody types one and no code guesses one:
 * no model, no keyword taken from its name. It never counts: the tier, the gate, the people order and
 * the stats counts do not import this file (a test reads them).
 *
 * ── Sources, in this order (the first that applies is the one read) ──────────────────────────────
 *  1. a GitHub repository's topics and its primary language;
 *  2. an npm package's keywords;
 *  3. a PyPI project's `Topic ::` classifiers and its keywords;
 *  4. an ERC-8004 agent's OASF data (its `has tag` skills and `has category` domains);
 * An address has one host, so 1 to 3 never compete.
 *
 * ── The seed list (Etap 14d, the owner's decision) ───────────────────────────────────────────────
 * A seed in lib/seed-items.ts carries our own label (`ourCategory`), and for a seed our label wins
 * over what its makers declare. The card says so ("from AgentScore's list"), and its "?" adds what
 * the makers declare when they declare something that maps. Nothing outside the seed file ever gets
 * our label: there, what a thing declares is the only source.
 *
 * ── The rule ─────────────────────────────────────────────────────────────────────────────────────
 * Every declared word (a topic, a keyword, a classifier, an OASF label) is cut into lowercase tokens
 * at anything that is not a letter or a digit (`web-scraping` → `web`, `scraping`). A declared word
 * matches a category when one of the category's words, cut the same way, appears in it as a run of
 * whole tokens. Each declared word counts once per category. The category with the most matching
 * declared words is the one; a tie takes the first in ITEM_CATEGORIES' order. No match: no category.
 * A language counts only where the language itself names a field (Solidity, HCL): the others match
 * no category's words.
 * A word that names more than one field ("automation": a browser's, or a workflow's; "ai", "mcp",
 * "agent") is in no category's list: it says nothing on its own.
 * A word that names where a tool runs, not what it does (WHERE_IT_RUNS: claude-code, vscode, cli,
 * plugin, …), is left out before matching, as a whole declared word (Etap 14d, the owner's list).
 */

import { CATEGORY_NAMES } from './people-copy'
import type { CategoryId } from './category-ids'

export type { CategoryId }

export interface ItemCategoryDef {
  id: CategoryId
  /** The words that mean this category when something declares them. */
  words: readonly string[]
}

/** The fixed list, in the order a tie is broken. */
export const ITEM_CATEGORIES: readonly ItemCategoryDef[] = [
  { id: 'coding', words: ['code', 'coding', 'ide', 'git', 'testing', 'ci', 'compiler', 'debugger', 'debugging', 'linter', 'lint', 'devtools', 'dev tools', 'developer tools', 'sdk', 'refactoring', 'code review', 'programming', 'software development', 'software engineering', 'code generation', 'coding agent', 'editor'] },
  { id: 'data', words: ['database', 'databases', 'sql', 'postgres', 'postgresql', 'mysql', 'sqlite', 'mongodb', 'redis', 'vector', 'analytics', 'data', 'etl', 'data warehouse', 'orm'] },
  { id: 'web', words: ['browser', 'browsers', 'scraping', 'scraper', 'crawler', 'crawling', 'headless', 'playwright', 'puppeteer', 'selenium', 'website', 'web'] },
  { id: 'search', words: ['search', 'retrieval', 'rag', 'papers', 'knowledge', 'research', 'wiki', 'search engine'] },
  { id: 'files', words: ['pdf', 'docs', 'document', 'documents', 'filesystem', 'file system', 'files', 'office', 'spreadsheet', 'excel', 'ocr'] },
  { id: 'communication', words: ['email', 'mail', 'chat', 'slack', 'messaging', 'discord', 'telegram', 'sms', 'notifications', 'whatsapp'] },
  { id: 'productivity', words: ['tasks', 'task', 'calendar', 'notes', 'project', 'project management', 'todo', 'productivity', 'planning', 'workflow', 'workflows', 'kanban', 'crm'] },
  { id: 'payments', words: ['payments', 'payment', 'billing', 'commerce', 'ecommerce', 'invoices', 'invoice', 'checkout', 'subscriptions', 'x402'] },
  { id: 'crypto', words: ['blockchain', 'wallet', 'defi', 'web3', 'ethereum', 'solana', 'crypto', 'cryptocurrency', 'onchain', 'smart contracts', 'nft', 'evm', 'bitcoin', 'solidity'] },
  { id: 'cloud', words: ['cloud', 'deploy', 'deployment', 'kubernetes', 'k8s', 'terraform', 'monitoring', 'observability', 'infrastructure', 'devops', 'serverless', 'docker', 'aws', 'azure', 'gcp', 'hcl', 'logging'] },
  { id: 'security', words: ['security', 'auth', 'authentication', 'authorization', 'oauth', 'secrets', 'identity', 'vulnerability', 'pentest', 'encryption', 'privacy', 'iam'] },
  { id: 'media', words: ['image', 'images', 'audio', 'video', 'design', 'music', 'speech', 'voice', 'photo', 'graphics', 'animation', 'art', 'creative'] },
]

export const CATEGORY_IDS: readonly CategoryId[] = ITEM_CATEGORIES.map((c) => c.id)

export const isCategoryId = (v: unknown): v is CategoryId => typeof v === 'string' && (CATEGORY_IDS as readonly string[]).includes(v)

/** Where a category was read. `list` = our own label for a seed (lib/seed-items.ts), which wins there (Etap 14d). */
export type CategorySource = 'github' | 'npm' | 'pypi' | 'oasf' | 'list'

/**
 * What a card knows about a category:
 * - `declared`: the category, its source and the declared words that matched;
 * - `none`: the source was read (or there is none to read) and nothing in it maps to a category;
 * - `unread`: the read failed. Never shown as "Other", never counted as none.
 */
export type CategoryView =
  | {
      status: 'declared'; category: CategoryId; source: CategorySource; words: string[]
      /** Our label only: what its makers declare, when that maps (the "?" names it). Never counted, never on the API. */
      theirs?: TheirCategory
    }
  | { status: 'none' }
  | { status: 'unread' }

/** What a seed's makers declare, beside our label. */
export interface TheirCategory { category: CategoryId; source: Exclude<CategorySource, 'list'> }

/** What one source said: the declared words, in its own spelling. */
export interface DeclaredWords {
  source: Exclude<CategorySource, 'list'>
  words: string[]
}

const tokens = (s: string): string[] => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)

/**
 * Declared words that say where a tool runs, not what it does (the owner's list, 2026-12-15). A
 * declared word that is one of them, in any spelling (`claude-code`, `Claude Code`), is dropped
 * before the rule; a longer word that only contains one (`api-testing` has no such word) is kept.
 */
export const WHERE_IT_RUNS: readonly string[] = ['claude-code', 'claude-code-plugin', 'gemini-cli-extension', 'vscode', 'cli', 'plugin', 'extension', 'vibe-coding']
const WHERE_IT_RUNS_KEYS: ReadonlySet<string> = new Set(WHERE_IT_RUNS.map((w) => tokens(w).join(' ')))
const namesWhereItRuns = (word: string): boolean => WHERE_IT_RUNS_KEYS.has(tokens(word).join(' '))

const TOKENIZED: ReadonlyArray<{ id: CategoryId; words: string[][] }> = ITEM_CATEGORIES.map((c) => ({ id: c.id, words: c.words.map(tokens) }))

/** Does `hay` contain `needle` as a run of whole tokens? */
function containsRun(hay: readonly string[], needle: readonly string[]): boolean {
  if (needle.length === 0 || needle.length > hay.length) return false
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer
    return true
  }
  return false
}

/**
 * The rule (top of the file): most matching declared words, a tie to the first in the list.
 * null = no declared word matches any category.
 */
export function categoryOfWords(declared: readonly string[]): { category: CategoryId; words: string[] } | null {
  const cut = declared.filter((w) => !namesWhereItRuns(w)).map((w) => ({ word: w, toks: tokens(w) })).filter((d) => d.toks.length > 0)
  let best: { category: CategoryId; words: string[] } | null = null
  for (const c of TOKENIZED) {
    const hits = cut.filter((d) => c.words.some((w) => containsRun(d.toks, w))).map((d) => d.word)
    // Strictly more: an equal count keeps the earlier category.
    if (hits.length > 0 && (!best || hits.length > best.words.length)) best = { category: c.id, words: hits }
  }
  return best
}

/**
 * One card's category. `read`: what the source said, null when the read failed, `'no-source'` when
 * the address has no host we read (a website, an MCP URL, a Docker image, a registry agent without
 * OASF data). `ours`: our own label, given only for a seed (`ourCategoryOf` in lib/seed-items.ts).
 * A seed: our label wins, with what its makers declare beside it when that maps (Etap 14d). Anything
 * else: what it declares is the only source.
 */
export function categoryOf(read: DeclaredWords | null | 'no-source', ours: CategoryId | null = null): CategoryView {
  const hit = read && read !== 'no-source' ? categoryOfWords(read.words) : null
  if (ours) {
    const theirs = hit && read && read !== 'no-source' ? { theirs: { category: hit.category, source: read.source } } : {}
    return { status: 'declared', category: ours, source: 'list', words: [], ...theirs }
  }
  if (read === null) return { status: 'unread' }
  if (read !== 'no-source' && hit) return { status: 'declared', category: hit.category, source: read.source, words: hit.words }
  return { status: 'none' }
}

/** The category's name on screen. */
export const categoryName = (id: CategoryId): string => CATEGORY_NAMES[id]

/** A category view as the API answers it (additions only): `category` null with its status, or the name and source. */
export function categoryForApi(view: CategoryView | null | undefined): {
  category: { id: CategoryId; name: string; source: CategorySource; words: string[] } | null
  categoryStatus: 'declared' | 'none' | 'unread'
} {
  if (!view || view.status === 'unread') return { category: null, categoryStatus: 'unread' }
  if (view.status === 'none') return { category: null, categoryStatus: 'none' }
  return { category: { id: view.category, name: categoryName(view.category), source: view.source, words: view.words }, categoryStatus: 'declared' }
}

// ─── On the labels wire (GET /api/items/labels, an app route) ────────────────────────────────────
// One short string per card: `coding:github`, `none`, `unread`. The matched words stay off the list
// (the /check card and the gate answer carry them).

export type CategoryWire = string

export function encodeCategory(view: CategoryView): CategoryWire {
  if (view.status !== 'declared') return view.status
  // Our label for a seed carries what its makers declare after it: `payments:list:productivity:github`.
  return view.theirs ? `${view.category}:${view.source}:${view.theirs.category}:${view.theirs.source}` : `${view.category}:${view.source}`
}

const SOURCES: readonly CategorySource[] = ['github', 'npm', 'pypi', 'oasf', 'list']

export function decodeCategory(wire: CategoryWire | null | undefined): CategoryView {
  if (wire === 'none') return { status: 'none' }
  const [id, source, theirId, theirSource] = (wire ?? '').split(':')
  if (!isCategoryId(id) || !(SOURCES as readonly string[]).includes(source)) return { status: 'unread' }
  const view: CategoryView = { status: 'declared', category: id, source: source as CategorySource, words: [] }
  if (source === 'list' && isCategoryId(theirId) && theirSource !== 'list' && (SOURCES as readonly string[]).includes(theirSource)) {
    view.theirs = { category: theirId, source: theirSource as TheirCategory['source'] }
  }
  return view
}

/**
 * A card's category from the list's labels: `null` labels = the part failed, so every card is
 * unread. A card absent from a part that was read has no source that said anything (an AgentScore
 * agent, an ERC-8004 agent without OASF data): none.
 */
export function categoryIn(labels: ReadonlyMap<string, CategoryView> | null | undefined, id: string): CategoryView {
  if (!labels) return { status: 'unread' }
  return labels.get(id.toLowerCase()) ?? { status: 'none' }
}
