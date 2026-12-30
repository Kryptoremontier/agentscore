/**
 * Etap 14c — "What we read about it" on the /check card: kind, category with its source, atom;
 * a failed read says so; nobody sets a label (no input, no select); one link to the report form.
 */

import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { CheckRead } from '../../components/check/CheckRead'
import { checkReadOf } from '../check-read'
import type { CheckCard } from '../check-agent'
import { CATEGORY_UNREAD, CATEGORY_NONE, CHECK_READ_WRONG, CARD_ROW, CHECK_READ_ATOM_NO, CHECK_READ_ATOM_YES, checkReadReport } from '../people-copy'

const html = (read: Parameters<typeof CheckRead>[0]['read']) => renderToStaticMarkup(createElement(CheckRead, { read, name: 'github.com/acme/tool' }))

describe('What we read about it', () => {
  it('a declared category: its name, where it was read, its "?"', () => {
    const out = html({ kind: 'tool', category: { status: 'declared', category: 'data', source: 'github', words: ['postgres'] }, atom: false, address: 'github.com/acme/tool' })
    expect(out).toContain('data-kind="tool"')
    expect(out).toContain('Data &amp; databases')
    expect(out).toContain('from its GitHub topics')
    expect(out).toContain('data-testid="category-explainer"')
    expect(out).toContain(CHECK_READ_ATOM_NO)
  })
  it('a failed read says so, never "Other"; nothing said is "No category declared"', () => {
    const unread = html({ kind: 'skill', category: { status: 'unread' }, atom: true, address: 'x' })
    expect(unread).toContain(CATEGORY_UNREAD)
    expect(unread).not.toMatch(/>Other</)
    expect(unread).toContain(CHECK_READ_ATOM_YES)
    expect(html({ kind: 'agent', category: { status: 'none' }, atom: true, address: null })).toContain(CATEGORY_NONE)
  })
  it('nobody sets a label: no field to type in or pick from; the card\'s last row is the report form', () => {
    const out = html({ kind: 'tool', category: { status: 'none' }, atom: false, address: 'x' })
    expect(out).not.toMatch(/<(input|select|textarea)\b/)
    expect(checkReadReport('x')).toMatch(/^Something is wrong in what AgentScore read about x: $/)
    const card = readFileSync(path.join(__dirname, '..', '..', 'components', 'check', 'CheckResultCard.tsx'), 'utf8')
    expect(card).toMatch(/<CardRowReport title=\{CARD_ROW\.wrong\} message=\{checkReadReport\(card\.name\)\} testId="check-read-wrong" \/>\s*<\/CardRows>/)
    expect(CARD_ROW.wrong).toBe(CHECK_READ_WRONG)
  })
  it('an agent registered here: an agent, on Intuition, no source that says what it does', async () => {
    const card = { id: '0x' + '1'.repeat(64), name: 'Luda', origin: 'agentscore' } as CheckCard
    expect(await checkReadOf(card)).toEqual({ kind: 'agent', category: { status: 'none' }, atom: true, address: null })
  })
})
