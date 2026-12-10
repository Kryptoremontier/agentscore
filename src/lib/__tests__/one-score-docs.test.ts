import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { GET } from '@/app/llms.txt/route'
import { SCORE_IS_PEOPLE } from '@/lib/people-headline'

// Etap 12 ("docs: one score"): one sentence, the same words, wherever AgentScore explains itself.
const root = join(__dirname, '..', '..', '..')
const read = (rel: string) => readFileSync(join(root, rel), 'utf8')

describe('the score is people: one sentence everywhere (Etap 12)', () => {
  it('is the sentence the brief gives', () => {
    expect(SCORE_IS_PEOPLE).toBe('The score is people: how many trust it, how many are against it, and for what.')
  })

  it('is in /llms.txt', async () => {
    const text = await (await GET()).text()
    expect(text).toContain(SCORE_IS_PEOPLE)
  })

  it('is on /docs, SKILL.md, the README and CLAUDE.md', () => {
    expect(read('src/app/docs/page.tsx')).toMatch(/data-testid="docs-score-is-people">\{SCORE_IS_PEOPLE\}/)
    for (const file of ['SKILL.md', 'README.md', 'CLAUDE.md']) {
      expect(read(file), file).toContain(SCORE_IS_PEOPLE)
    }
  })

  it('the backing documents say what they are', () => {
    expect(read('docs/TRUST_SCORING.md')).toMatch(/Backing Score \(legacy, API only\)/)
    expect(read('docs/archive/TRUST_SCORE_MODEL.md').length).toBeGreaterThan(0)
    expect(read('CLAUDE.md')).toContain('## Backing score (legacy, API only)')
    expect(read('CLAUDE.md')).toContain('## The headline: people per side, per context')
  })
})
