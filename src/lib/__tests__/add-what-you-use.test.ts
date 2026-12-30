/**
 * Etap 14 — one door: "Add what you use" on /check and at the top of the list. One box (the /check
 * GET form), one sentence, three lines. The skill form is the one ARP uses, read on a real testnet
 * atom (2026-12-14): `github.com/anthropics/skills?skill=pdf` is atom 0x9b3a3cc6…, a Thing whose data
 * is the URI we derive. No other form is printed.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AddWhatYouUse } from '../../components/check/AddWhatYouUse'
import { parseItemAddress, itemOfAtom } from '../item-address'
import * as copy from '../people-copy'

const SRC = path.join(__dirname, '..', '..')
const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
const esc = (s: string) => s.replace(/'/g, '&#x27;')

/** The atom as the indexer has it (read 2026-12-14). */
const PDF_SKILL_ATOM = {
  term_id: '0x9b3a3cc69100e9a0f88d3bc242fe65dec438481c647f0f081cb34ea2ad21a8ce',
  label: 'github.com/anthropics/skills?skill=pdf',
  type: 'Thing',
  data: 'ipfs://bafkreiegvzbmdhgmpwhts4h3pqute5lsk7nllhqd32745vxhm2ezyqophu',
}

describe('the words', () => {
  it('are these', () => {
    expect(copy.ADD_TITLE).toBe('Add what you use')
    expect(copy.ADD_SENTENCE).toBe('Paste its address. If nobody has spoken about it yet, you can be the first.')
    expect(copy.ADD_LINES.map((l) => `${l.label}: ${l.line}`)).toEqual([
      'Agent: its repository, its website or its ERC-8004 id.',
      'Tool: the MCP server’s URL, its npm or PyPI package, or its repository.',
      'Skill: its address in the repository that holds it, like github.com/anthropics/skills?skill=pdf.',
    ])
    expect(copy.ADD_NOT_LISTED_YET).toBe('It appears in the list once someone says something about it.')
  })
})

describe('the skill form printed is the one a real atom has', () => {
  it('parses to a skill whose atom is the testnet atom', () => {
    const p = parseItemAddress(copy.ADD_SKILL_EXAMPLE)
    expect(p.status).toBe('item')
    if (p.status !== 'item') return
    expect(p.item.kind).toBe('github-skill')
    expect(p.item.address).toBe(PDF_SKILL_ATOM.label)
    expect(p.item.atomId).toBe(PDF_SKILL_ATOM.term_id)
    expect(p.item.atomUri).toBe(PDF_SKILL_ATOM.data)
    expect(itemOfAtom(PDF_SKILL_ATOM)?.kind).toBe('github-skill')
  })
})

describe('the box', () => {
  const html = renderToStaticMarkup(createElement(AddWhatYouUse, { id: 't' }))
  it('one form, a GET to /check with q', () => {
    expect(html.match(/<form/g)).toHaveLength(1)
    expect(html).toContain('action="/check"')
    expect(html).toContain('method="get"')
    expect(html).toContain('name="q"')
  })
  it('the heading, the sentence and the three lines', () => {
    expect(html).toContain(copy.ADD_TITLE)
    expect(html).toContain(esc(copy.ADD_SENTENCE))
    expect(html.match(/data-testid="add-line"/g)).toHaveLength(3)
  })
  it('is on /check, and on the list behind one row, after what people trust (Etap 18)', () => {
    expect(code('app/check/page.tsx')).toContain('<AddWhatYouUse')
    expect(code('app/agents/agents-client.tsx')).toMatch(/<AddWhatYouUseRow className=/)
    expect(code('components/check/AddWhatYouUse.tsx')).toMatch(/<CardRow title=\{ADD_TITLE\}[^>]*><AddWhatYouUse id="list-add" bare \/>/)
  })
  it('a card nobody has spoken about, not one of the listed tools, says when it is listed', () => {
    const card = code('components/check/CheckResultCard.tsx')
    expect(card).toContain('{ADD_NOT_LISTED_YET}')
    expect(card).toMatch(/silent && !SEED_BY_ATOM_ID\.has\(card\.id\.toLowerCase\(\)\)/)
  })
  it('/register still goes to /check', () => {
    expect(code('../next.config.js')).toMatch(/source: '\/register'[\s\S]{0,80}destination: '\/check'/)
  })
})
