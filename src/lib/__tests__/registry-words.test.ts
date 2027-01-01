/**
 * Etap 17, run B — the words around a registry's facts.
 *
 * The owner's rule: the word "safe" is on no screen and in no answer. No warning is not safety, and
 * one constant says so. A failed read is "unread", never "clean". Amber and neutral only: green and
 * red stay Trust and Against.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { FACTS_HOSTS, factsOfAddress, topLevelValueScanner } from '../registry-facts-read'
import { FACTS_NONE_LINE, FACTS_UNREAD_LINE, NO_FACTS, NO_WARNING_LINE, REGISTRY_SAYS, factLines, type RegistryFacts } from '../registry-facts'
import { CONFIG_CHECK } from '../config-check'
import { SECURITY_HOLD_REASON, denyOnReason, denyOnUnreadReason, factsBlockOf } from '../gate-facts'
import {
  GATE_ANSWER_FIELDS, GATE_DENY_ON_MEANING, GATE_FACTS_FIELDS, GATE_FACTS_HOSTS, GATE_FACTS_MEANING, GATE_HOLD_MEANING, GATE_NO_WARNING_LINE,
  GATE_RELATED_MEANING, GATE_WARNINGS_MEANING, gateAnswerSchema,
} from '../gate-docs'
import { gateRequestSchema } from '../mcp-gate-inputs'
import { AMBER, RegistrySays, type RegistryBlock } from '@/components/trust/RegistrySays'
import { RECORDED_NOW as NOW, network, npm, recordedDeps as deps } from './registry-recorded'

/** The whole word, in any letter case. "safety" (the trust context's name, "not safety") is another word; a phone's `safe-area` inset is CSS. */
const SAFE = /\bsafe\b(?!-area)/i
const read = (path: string) => readFileSync(path, 'utf8')

describe('the word "safe" is on no screen and in no answer', () => {
  const SOURCES = [
    'src/lib/people-copy.ts', 'src/lib/gate-docs.ts', 'src/lib/registry-facts.ts', 'src/lib/config-check.ts', 'src/lib/gate-facts.ts', 'src/lib/gate-answer.ts',
    'src/lib/mcp-tool-text.ts', 'src/lib/mcp-gate-inputs.ts', 'src/lib/how-questions.ts', 'src/lib/trust-gate.ts', 'src/lib/gate-any-id.ts', 'src/lib/gate-page.ts',
    'src/lib/api-endpoints.ts', 'src/lib/honest-warnings.ts', 'src/app/llms.txt/route.ts', 'src/app/docs/page.tsx', 'SKILL.md', 'README.md',
    'src/components/trust/RegistrySays.tsx', 'src/components/check/ConfigCheck.tsx', 'src/components/landing/ConfigDoor.tsx', 'src/components/map/MapPanel.tsx',
    'src/components/map/MapPaste.tsx', 'src/components/check/CheckResultCard.tsx', 'src/components/gate/GateLive.tsx', 'scripts/demo-install.ts',
  ]
  it.each(SOURCES)('%s', (path) => {
    const hit = read(path).split('\n').find((line) => SAFE.test(line))
    expect(hit, `${path}: ${hit}`).toBeUndefined()
  })
  it('the test reads what it thinks it reads', () => {
    expect(SAFE.test('It is safe.')).toBe(true)
    expect(SAFE.test('Safe to install')).toBe(true)
    expect(SAFE.test('No warning is not safety')).toBe(false)
    expect(SAFE.test('env(safe-area-inset-bottom)')).toBe(false)
    expect(SAFE.test('unsafe')).toBe(false)
  })
  it('no served document has it: /llms.txt, the answer\'s schema, the inputs\' meanings', async () => {
    expect(SAFE.test(await (await (await import('@/app/llms.txt/route')).GET()).text())).toBe(false)
    expect(SAFE.test(JSON.stringify(gateAnswerSchema()))).toBe(false)
    expect(SAFE.test(JSON.stringify(gateRequestSchema()))).toBe(false)
  })
  it('no sentence the registries\' recorded answers make has it: the warnings, the lines under them, the reasons', async () => {
    const said: string[] = [SECURITY_HOLD_REASON, NO_WARNING_LINE, FACTS_UNREAD_LINE, FACTS_NONE_LINE, JSON.stringify(REGISTRY_SAYS), JSON.stringify(CONFIG_CHECK),
      CONFIG_CHECK.summary(3, 0, 0), CONFIG_CHECK.summary(3, 1, 0), CONFIG_CHECK.summary(1, 1, 0), CONFIG_CHECK.summary(2, 2, 0), CONFIG_CHECK.unreadSome(2), CONFIG_CHECK.left(1), CONFIG_CHECK.partOf('x')]
    for (const name of ['crossenv', 'loadsh', 'lodash', '@modelcontextprotocol/server-github', 'request', '@playwright/mcp']) {
      const { facts, warnings } = await factsOfAddress(npm(name), true, deps(), NOW)
      said.push(...warnings.map((w) => w.text), ...factLines(facts))
      for (const rule of ['deprecated', 'archived', 'advisory'] as const) {
        said.push(denyOnUnreadReason(rule), ...warnings.map((w) => denyOnReason(w.text, rule)))
      }
    }
    const unread = await factsOfAddress(npm('request'), true, deps(network({ down: ['registry.npmjs.org', 'api.osv.dev', 'api.github.com', 'raw.githubusercontent.com'] })), NOW)
    said.push(...unread.warnings.map((w) => w.text), ...factLines(unread.facts))
    expect(said.length).toBeGreaterThan(30)
    for (const s of said) expect(SAFE.test(s), s).toBe(false)
  })
})

describe('one sentence says what no warning means', () => {
  it('the gate\'s documents and the screens carry the same one', async () => {
    expect(GATE_NO_WARNING_LINE).toBe(NO_WARNING_LINE)
    expect(NO_WARNING_LINE).toBe('No warning is not safety: it only means these sources flagged nothing.')
    expect(REGISTRY_SAYS.noWarning).toBe(NO_WARNING_LINE)
    expect(CONFIG_CHECK.noWarning).toBe(NO_WARNING_LINE)
    const llms = await (await (await import('@/app/llms.txt/route')).GET()).text()
    for (const doc of [llms, read('SKILL.md'), read('README.md')]) expect(doc).toContain(NO_WARNING_LINE)
    expect(read('src/app/docs/page.tsx')).toContain('GATE_NO_WARNING_LINE')
    expect(GATE_ANSWER_FIELDS.find((f) => f.name === 'warnings')!.meaning).toContain(NO_WARNING_LINE)
  })
  it('the hosts the documents name are the hosts the reader may ask, and no other', () => {
    expect([...GATE_FACTS_HOSTS].sort()).toEqual([...FACTS_HOSTS].sort())
    for (const host of FACTS_HOSTS) expect(GATE_FACTS_MEANING).toContain(host)
  })
  it('the answer\'s list and schema have the three new fields after every older one; the documents explain them', async () => {
    const names = GATE_ANSWER_FIELDS.map((f) => f.name)
    // `candidates` is only on an answer that names several agents; it closes the list as it did before.
    expect(names.slice(-4)).toEqual(['facts', 'warnings', 'related', 'candidates'])
    const schema = gateAnswerSchema() as unknown as { required: string[]; properties: Record<string, { description: string }> }
    expect(schema.required.slice(-3)).toEqual(['facts', 'warnings', 'related'])
    expect(Object.keys(schema.properties).slice(-4)).toEqual(['facts', 'warnings', 'related', 'candidates'])
    expect(Object.keys((gateRequestSchema() as { properties: Record<string, unknown> }).properties)).toEqual(expect.arrayContaining(['denyOn', 'addresses']))
    const llms = await (await (await import('@/app/llms.txt/route')).GET()).text()
    const plain = (s: string) => s.replace(/`/g, '"')
    for (const line of [GATE_FACTS_FIELDS, plain(GATE_HOLD_MEANING), plain(GATE_DENY_ON_MEANING), plain(GATE_RELATED_MEANING), plain(GATE_WARNINGS_MEANING).trim(), '/api/v1/gate/batch']) expect(llms, line).toContain(line)
    const skill = read('SKILL.md')
    for (const line of [GATE_FACTS_FIELDS, GATE_HOLD_MEANING, GATE_DENY_ON_MEANING, GATE_RELATED_MEANING, 'POST /api/v1/gate/batch']) expect(skill, line).toContain(line)
    const docs = read('src/app/docs/page.tsx')
    for (const id of ['docs-gate-facts', 'GATE_HOLD_MEANING', 'GATE_DENY_ON_MEANING', 'GATE_RELATED_MEANING']) expect(docs, id).toContain(id)
    expect(read('README.md')).toContain('/api/v1/gate/batch')
  })
})

describe('"What its registry says": one block, four states, amber and neutral only', () => {
  const html = (block: RegistryBlock, about?: string) => renderToStaticMarkup(createElement(RegistrySays, { block, about }))
  const facts = (p: Partial<RegistryFacts>): RegistryFacts => ({ ...NO_FACTS, status: 'read', sources: ['npm', 'OSV'], readAt: new Date(NOW).toISOString(), ...p })

  it('warnings: each sentence, in order, with the amber mark; the no-warning sentence is not printed', async () => {
    const block = await factsBlockOf(npm('request'), deps())
    const out = html({ facts: block.facts, warnings: block.warnings, related: block.related })
    expect(out).toContain('data-state="warnings"')
    expect(out).toContain(REGISTRY_SAYS.heading)
    expect(out.match(/data-testid="registry-warning"/g)).toHaveLength(block.warnings.length)
    expect(block.warnings.length).toBeGreaterThan(1)
    expect(out.indexOf('Deprecated')).toBeLessThan(out.indexOf('advisor'))
    expect(out).not.toContain('data-testid="registry-no-warning"')
    expect(out).toContain('Read from npm')
  })
  it('nothing flagged: the one sentence, every time', () => {
    const out = html({ facts: facts({ advisories: { count: 0, ids: [] } }), warnings: [], related: null })
    expect(out).toContain('data-state="no-warnings"')
    expect(out).toContain(NO_WARNING_LINE)
    expect(out).toContain('OSV lists no known advisory for its latest version.')
  })
  it('not read is said, and is never drawn as "no warning"', () => {
    const out = html({ facts: { ...NO_FACTS, status: 'unread', unread: ['npm'], readAt: new Date(NOW).toISOString() }, warnings: [], related: null })
    expect(out).toContain('data-state="unread"')
    expect(out).toContain('data-testid="registry-unread"')
    expect(out).not.toContain(NO_WARNING_LINE)
    expect(out).not.toContain('data-testid="registry-no-warning"')
    // A part that was not read is named beside what was.
    const partial = html({ facts: facts({ status: 'partial', unread: ['GitHub'] }), warnings: [], related: null })
    expect(partial).toContain('Couldn’t read: GitHub. What is missing is not known, and is not “none”.')
    // A source that answered one question and not another is in both lists, and is named as a part: never "read" and "not read" in one breath.
    const half = html({ facts: facts({ status: 'partial', sources: ['npm', 'GitHub', 'OSV'], unread: ['GitHub'], repository: { address: 'github.com/vercel-labs/mcp-handler', confirmed: true } }), warnings: [], related: null })
    expect(half).toContain('Couldn’t read: part of GitHub. What is missing is not known, and is not “none”.')
  })
  it('no registry to ask (a website, an MCP server URL) is its own sentence', () => {
    const out = html({ facts: { ...NO_FACTS, readAt: new Date(NOW).toISOString() }, warnings: [], related: null })
    expect(out).toContain('data-state="none"')
    expect(out).toContain(FACTS_NONE_LINE)
    expect(out).not.toContain(NO_WARNING_LINE)
  })
  it('a related address has its own people, said apart; a package page says which address the block is about', () => {
    const out = html({ facts: facts({ repository: { address: 'github.com/microsoft/playwright-mcp', confirmed: true } }), warnings: [], related: { address: 'github.com/microsoft/playwright-mcp', relation: 'repository', people: { for: 2, against: 1 }, peoplePending: { for: 0, against: 0 } } }, 'npmjs.com/package/@playwright/mcp')
    expect(out).toContain('data-testid="registry-related"')
    expect(out).toContain('2 people trust it · 1 against')
    expect(out).toContain(REGISTRY_SAYS.relatedApart)
    expect(out).toContain('href="/check?q=github.com/microsoft/playwright-mcp"')
    expect(out).toContain(REGISTRY_SAYS.about('npmjs.com/package/@playwright/mcp'))
  })
  it('two blocks on one page have two heading ids', () => {
    const one = { facts: facts({}), warnings: [], related: null }
    const out = renderToStaticMarkup(createElement('div', null, createElement(RegistrySays, { block: one }), createElement(RegistrySays, { block: one })))
    const ids = [...out.matchAll(/<h3 id="([^"]+)"/g)].map((m) => m[1])
    expect(ids).toHaveLength(2)
    expect(new Set(ids).size).toBe(2)
  })
  it('no green and no red: they are Trust and Against', () => {
    expect(AMBER).toBe('#E0A94A')
    for (const path of ['src/components/trust/RegistrySays.tsx', 'src/components/check/ConfigCheck.tsx', 'src/components/landing/ConfigDoor.tsx']) {
      const source = read(path)
      expect(source, path).not.toMatch(/(?:text|bg|border|ring|from|to)-(?:green|red|emerald|rose|lime)-/)
      expect(source, path).not.toMatch(/SIDE_COLOR|#2ECC71|#EF4444|#34D399|#F87171/i)
    }
  })
})

describe('npm\'s release times are read out of a document that arrives in pieces', () => {
  const doc = JSON.stringify({ _id: 'x', name: 'x', versions: { '1.0.0': { time: { nested: 'not this one' }, name: 'time' } }, note: 'a "time": {"quoted": 1} in a string', time: { created: '2020-01-01T00:00:00.000Z', '1.0.0': '2020-01-02T00:00:00.000Z', arr: [1, { a: '}' }] }, readme: 'x'.repeat(50) })
  const want = JSON.stringify({ created: '2020-01-01T00:00:00.000Z', '1.0.0': '2020-01-02T00:00:00.000Z', arr: [1, { a: '}' }] })
  it('whole, and cut at every possible place: the top-level value and nothing nested', () => {
    const whole = topLevelValueScanner('time')
    expect(whole.feed(doc)).toBe(true)
    expect(whole.value()).toBe(want)
    for (let cut = 1; cut < doc.length; cut++) {
      const s = topLevelValueScanner('time')
      s.feed(doc.slice(0, cut))
      s.feed(doc.slice(cut))
      expect(s.value(), `cut at ${cut}`).toBe(want)
    }
  })
  it('it stops as soon as it has it, and an object without the key gives null', () => {
    const s = topLevelValueScanner('time')
    const head = doc.slice(0, doc.indexOf('"readme"'))
    expect(s.feed(head)).toBe(true)
    expect(s.feed('this is never looked at {{{')).toBe(true)
    expect(s.value()).toBe(want)
    const none = topLevelValueScanner('time')
    expect(none.feed(JSON.stringify({ name: 'x', versions: { a: { time: {} } }, timeline: { a: 1 }, 'time ': { a: 1 } }))).toBe(false)
    expect(none.value()).toBeNull()
  })
})
