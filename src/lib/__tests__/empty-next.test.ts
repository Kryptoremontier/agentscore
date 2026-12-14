/**
 * Etap 14 Run B, commit 3 — every empty page says what to do next: one sentence and one way forward
 * (a link, or one button that clears the page's own filter). Never "No data", and a failed read is
 * never drawn as empty.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as copy from '../people-copy'
import { EmptyNext } from '../../components/shared/EmptyNext'

const SRC = path.join(__dirname, '..', '..')
const read = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

/** One sentence: one ending, at the end. */
const ONE_SENTENCE = /^[^.!?]+[.!?]$/

const EMPTIES: Array<[string, copy.EmptyNextCopy]> = [
  ['the list holds nothing', copy.EMPTY_AGENTS_NONE],
  ['a search on the list', copy.emptyListSearch('nope-tool')],
  ['a kind filter', copy.emptyListFilter('Skills')],
  ['the other filters', copy.emptyListFilter(null)],
  ['declared topics', copy.EMPTY_TOPICS_NONE],
  ['a search on declared topics', copy.emptyTopicsSearch('nope')],
  ['a topic nobody names', copy.EMPTY_TOPIC_AGENTS],
  ['You', { line: copy.YOU_EMPTY, link: copy.YOU_EMPTY_LINK, href: '/check' }],
  ['a public record', { line: copy.RECORD_EMPTY, link: copy.RECORD_EMPTY_LINK, href: '/agents' }],
  ['a trust context', { line: copy.CONTEXT_NOBODY.line, link: copy.CONTEXT_NOBODY.cta, href: '/check' }],
  ['the search (⌘K)', { line: copy.searchNoResults('nope'), link: copy.SEARCH_CHECK_LINK, href: '/check?q=nope' }],
]

describe('one sentence, one way forward', () => {
  it.each(EMPTIES)('%s', (_, e) => {
    expect(e.line).toMatch(ONE_SENTENCE)
    expect(e.link.length).toBeGreaterThan(0)
    expect(`${e.line} ${e.link}`).not.toMatch(/no data/i)
    if (e.href) expect(e.href.startsWith('/')).toBe(true)
  })
  it('a search that finds nothing leads to the card by its address', () => {
    expect(copy.emptyListSearch('github.com/a/b').href).toBe('/check?q=github.com%2Fa%2Fb')
  })
  it('the component draws the sentence and exactly one link or one button', () => {
    const link = renderToStaticMarkup(createElement(EmptyNext, { copy: copy.EMPTY_AGENTS_NONE }))
    expect(link.match(/<a /g)).toHaveLength(1)
    expect(link).toContain('href="/check"')
    expect(link).not.toContain('<button')
    const button = renderToStaticMarkup(createElement(EmptyNext, { copy: copy.emptyListFilter(null), onAction: () => {} }))
    expect(button.match(/<button/g)).toHaveLength(1)
    expect(button).not.toContain('<a ')
  })
})

describe('where they are drawn', () => {
  it('the list: nothing at all, a search, the filters', () => {
    const list = code('app/agents/agents-client.tsx')
    expect(list).toMatch(/<EmptyNext copy=\{EMPTY_AGENTS_NONE\} testId="agents-none"/)
    expect(list).toMatch(/<EmptyNext copy=\{emptyListSearch\(searchTerm\)\} testId="agents-search-none"/)
    expect(list).toMatch(/<EmptyNext\s+copy=\{searchTerm \? emptyListSearch\(searchTerm\) : emptyListFilter\(/)
    expect(list).not.toMatch(/No agents registered yet|No results for|No agents match/)
  })
  it('declared topics: only when the read answered (an error is its own line, never "no topics")', () => {
    const t = code('app/archive/topics/topics-client.tsx')
    expect(t).toMatch(/\{!loading && !error && filteredDomains\.length === 0 && \(/)
    expect(t).toMatch(/<EmptyNext copy=\{searchTerm \? emptyTopicsSearch\(searchTerm\) : EMPTY_TOPICS_NONE\}/)
    expect(t).toMatch(/<EmptyNext copy=\{EMPTY_TOPIC_AGENTS\}/)
  })
  it('the search (⌘K): the sentence and the card by its address', () => {
    const m = code('components/shared/SearchModal.tsx')
    expect(m).toMatch(/\{searchNoResults\(typed\)\}[\s\S]*?router\.push\(`\/check\?q=\$\{encodeURIComponent\(typed\)\}`\)[\s\S]*?\{SEARCH_CHECK_LINK\}/)
  })
  it('no screen on the menu prints "No data"', () => {
    const files: string[] = []
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = path.join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx$/.test(f)) files.push(p) } }
    walk(path.join(SRC, 'app')); walk(path.join(SRC, 'components'))
    const hits = files.filter((f) => /['">]\s*No data\b/i.test(readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')))
    expect(hits.map((f) => path.relative(SRC, f))).toEqual([])
  })
})
