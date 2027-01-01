/**
 * Etap 20 A, the way from a post to a voice. What is pure of it: a command's hidden packages in a config, the version
 * beside an address, the registry's words about the thing in the middle of a map, and the addresses we do not read.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'

const state = vi.hoisted(() => ({ repo: null as unknown, pack: null as unknown }))
vi.mock('../agents-page-data', () => ({ loadItems: vi.fn(async () => ({ items: [], attestations: {} })) }))
vi.mock('../item-category-read', () => ({ categoryOfAddress: vi.fn(async () => ({ status: 'none' })) }))
vi.mock('../repo-read', async () => ({
  ...(await vi.importActual<typeof import('../repo-read')>('../repo-read')),
  loadRepo: vi.fn(async () => state.repo), loadPackage: vi.fn(async () => state.pack),
}))
vi.mock('../check-data', () => ({ checkLookup: vi.fn(async () => ({ resolution: { status: 'not-found' }, card: null, address: null })) }))
vi.mock('../check-read', () => ({ checkReadOf: vi.fn(async () => ({ kind: 'tool', category: { status: 'none' }, atom: false })) }))
vi.mock('../map-svg-store', () => ({ keepPicture: vi.fn(async () => {}), keepGone: vi.fn(async () => {}) }))
vi.mock('../registry-facts-read', async (orig) => {
  const real = await orig<typeof import('../registry-facts-read')>()
  return {
    ...real, warmFacts: async () => {},
    factsOfAddress: vi.fn(async (address: string | null | undefined, full?: boolean) => {
      const { recordedDeps, RECORDED_NOW } = await import('./registry-recorded')
      return real.factsOfAddress(address, full, recordedDeps(), RECORDED_NOW)
    }),
  }
})

import { addressOfCommand, readPasted, readMcpConfig, readPackageJson } from '../map-read'
import { foundInPaste, lookOf, type PasteFound } from '@/components/map/MapPaste'
import { fetchToolsMap, sentOf, withVersions } from '../map-client'
import { fetchConfigRows } from '../config-check-client'
import { CONFIG_CHECK } from '../config-check'
import { mapAnswerOf, type MiddleSaid } from '../map-address'
import { askedBy } from '../map-share'
import { factsOfAddress } from '../registry-facts-read'
import { NO_FACTS, isLatest, noWarningsLine, otherVersionLine, registryAnswer, unreadFacts, type RegistryFacts } from '../registry-facts'
import { MiddleWarns, RegistrySays, withVersionNamed, type RegistryRead } from '@/components/trust/RegistrySays'
import { exampleNamed, isOtherCodeHost } from '../map-links'
import { npm } from './registry-recorded'

afterEach(() => vi.unstubAllGlobals())
const cmd = (line: string) => addressOfCommand(line.split(' ')[0], line.split(' ').slice(1))

describe('7b: what a config installs is what is asked about', () => {
  const servers = (args: Record<string, string[]>) => readMcpConfig(JSON.stringify({ mcpServers: Object.fromEntries(Object.entries(args).map(([n, a]) => [n, { command: a[0], args: a.slice(1) }])) }))!
  it('an alias is the package it runs; each package of one command is a row of its own', () => {
    expect(servers({ a: ['npx', '-y', 'lodash@npm:crossenv'] }).tools.map((t) => t.address)).toEqual([npm('crossenv')])
    expect(servers({ a: ['npx', '-y', '-p', 'viem', '-p', 'crossenv', 'mcp'] }).tools.map((t) => t.address)).toEqual([npm('viem'), npm('crossenv')])
    expect(servers({ a: ['uvx', '--with', 'evil', 'good'] }).tools.map((t) => t.address).sort()).toEqual(['pypi.org/project/evil', 'pypi.org/project/good'])
  })
  it('a package from a URL is counted and said, and is no address', () => {
    const text = JSON.stringify({ mcpServers: { a: { command: 'npx', args: ['-y', 'a@https://example.com/secret-path/a.tgz'] }, b: { command: 'npx', args: ['viem'] } } })
    const found = foundInPaste(text) as PasteFound
    expect([found.tools.map((t) => t.address), found.web]).toEqual([[npm('viem')], 1])
    expect(JSON.stringify(found)).not.toContain('secret-path')
    expect(lookOf(found, new Set()).read.web).toBe(1)
    expect(foundInPaste(JSON.stringify({ mcpServers: { a: { command: 'npx', args: ['https://example.com/a.tgz'] } } }))).toEqual({ nothing: true, own: 0, web: 1 })
    expect(CONFIG_CHECK.web(1)).toBe('1 server comes from a URL, so no registry stands behind it and it was not checked.')
  })
  it('the command of a package is its own argument, never a package', () => {
    expect(cmd('npx -y -p a a-cmd -p 3000')).toEqual({ address: npm('a') })
  })
})

describe('18: the version beside the address', () => {
  const CONFIG = JSON.stringify({ mcpServers: { sdk: { command: 'npx', args: ['-y', '@modelcontextprotocol/sdk@1.0.1'] }, next: { command: 'npx', args: ['viem@next'] }, range: { command: 'npx', args: ['zod@^3'] } } })
  it('a file keeps an exact version and a tag, never in the address; a range is none', () => {
    const tools = readPackageJson(JSON.stringify({ dependencies: { '@modelcontextprotocol/sdk': '1.0.1', viem: '^2.0.0', zod: 'next', left: 'npm:right@3.0.0', star: '*' } }))!.tools
    expect(tools.map((t) => [t.address, t.versions ?? null])).toEqual([
      [npm('@modelcontextprotocol/sdk'), { [npm('@modelcontextprotocol/sdk')]: '1.0.1' }], [npm('viem'), null], [npm('zod'), { [npm('zod')]: 'next' }], [npm('right'), { [npm('right')]: '3.0.0' }], [npm('star'), null],
    ])
  })
  it('out of a person\'s own text it stays in the browser, and stands beside the answer there', async () => {
    const pasted = readPasted(CONFIG)
    const tools = pasted.kind === 'tools' ? pasted.read.tools : []
    expect(tools.map((t) => Object.values(t.versions ?? {}))).toEqual([['1.0.1'], ['next'], []])
    const sent: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      sent.push(String(init.body))
      const named = (JSON.parse(String(init.body)) as { tools: { address: string }[] }).tools
      return new Response(JSON.stringify({ success: true, data: { tools: named, rows: named.map((t) => ({ asked: t.address, tool: t, facts: NO_FACTS, warnings: [] })) } }))
    }))
    expect((await fetchToolsMap(tools))!.map((t) => t.versions ?? null)).toEqual([{ [npm('@modelcontextprotocol/sdk')]: '1.0.1' }, { [npm('viem')]: 'next' }, null])
    expect((await fetchConfigRows(tools))!.map((r) => r.facts.versionNamed)).toEqual(['1.0.1', 'next', null])
    expect(sent).toHaveLength(2)
    for (const s of sent) expect(s).not.toMatch(/1\.0\.1|next|versions/)
    expect(tools.map(sentOf).every((t) => Object.keys(t).every((k) => ['address', 'in', 'via'].includes(k)))).toBe(true)
  })
  it('a listed tool named by a package keeps the version of that package\'s page', () => {
    expect(withVersions([{ address: 'github.com/microsoft/playwright-mcp', via: [npm('@playwright/mcp')] }], [{ address: 'github.com/microsoft/playwright-mcp', in: 'mcp', via: [npm('@playwright/mcp')], versions: { [npm('@playwright/mcp')]: '0.0.1' } }])[0])
      .toMatchObject({ versions: { [npm('@playwright/mcp')]: '0.0.1' } })
  })

  const clean = (over: Partial<RegistryFacts> = {}): RegistryFacts => ({ ...NO_FACTS, status: 'read', sources: ['npm', 'GitHub', 'OSV'], version: '1.32.3', ...over })
  const read = (facts: RegistryFacts, warnings: string[] = []): RegistryRead => ({ status: 'read', block: { facts, warnings, related: null } })
  it('"No warnings" says it is about the latest version, and who asks for another one', () => {
    expect(registryAnswer([read(clean())])).toBe('No warnings for its latest version (1.32.3)')
    expect(registryAnswer([read(clean({ unread: ['OSV'], sources: ['npm', 'GitHub'], status: 'partial' }))])).toBe('No warnings for its latest version (1.32.3) from npm, GitHub. Couldn’t read OSV')
    expect(registryAnswer([read(clean({ versionNamed: '1.0.1' }))], 'server-github')).toBe('No warnings for its latest version (1.32.3). server-github asks for 1.0.1. That version was not checked')
    expect(noWarningsLine(clean())).toBe('No warnings for its latest version (1.32.3) from npm, GitHub and OSV.')
    expect(registryAnswer([read(clean()), read(clean({ version: '2.0.0' }))])).toBe('No warnings for their latest versions')
    expect(CONFIG_CHECK.rowVersion(clean({ versionNamed: '1.0.1' }))).toBe('Your config asks for 1.0.1. That version was not checked.')
    // A repository has no version, and the latest named by its number is the one that was checked.
    expect(noWarningsLine(clean({ version: null, sources: ['GitHub'] }))).toBe('No warnings from GitHub.')
    expect(otherVersionLine(clean({ versionNamed: '1.32.3' }))).toBeNull()
    expect(otherVersionLine(clean({ versionNamed: 'next' }))).toBe('You asked for next. That version was not checked.')
    expect(otherVersionLine(clean({ version: '1.0.0', sources: ['PyPI'], versionNamed: '1.0' }))).toBeNull()
    expect(isLatest(npm('x'), '1.0', '1.0.0')).toBe(false)
  })
  it('the block on a card and in the panel says the same, beside a warning too', () => {
    const [named] = withVersionNamed([read(clean())], [npm('@modelcontextprotocol/SDK')], { [npm('@modelcontextprotocol/sdk')]: '1.0.1' })
    const html = renderToStaticMarkup(createElement(RegistrySays, { read: named, who: 'server-github' }))
    expect(html).toContain('No warnings for its latest version (1.32.3) from npm, GitHub and OSV.')
    expect(html).toContain('server-github asks for 1.0.1. That version was not checked.')
    const warned = renderToStaticMarkup(createElement(RegistrySays, { read: read(clean({ versionNamed: '1.0.1' }), ['Deprecated. npm says: "No."']) }))
    expect(warned).toContain('You asked for 1.0.1. That version was not checked.')
    expect(warned).not.toContain('No warnings')
  })
  it('in "What we share" the side that names a version is the one that asks for it', () => {
    const tool = (over = {}) => ({ id: '0x1', address: npm('sdk'), ...over }) as never
    const side = (address: string, t: unknown) => ({ center: { id: address, address }, tools: [t] }) as never
    expect(askedBy(tool(), side('a', tool()), side('b', tool({ versions: { [npm('sdk')]: '1.0.1' } })))).toMatchObject({ side: { center: { address: 'b' } }, versions: { [npm('sdk')]: '1.0.1' } })
    expect(askedBy(tool(), side('a', tool()), side('b', tool()))).toBeNull()
  })
})

describe('17: the map says what the card says of the thing in the middle', () => {
  const GITHUB = npm('@modelcontextprotocol/server-github')
  beforeEach(() => { vi.mocked(factsOfAddress).mockClear() })
  const draw = (said: MiddleSaid) => renderToStaticMarkup(createElement(MiddleWarns, { said }))
  it('a package is asked about under its own address, and its registry\'s own words are drawn', async () => {
    state.pack = { status: 'read', address: GITHUB, packages: { names: 1, tools: 1 }, tools: [{ address: npm('viem'), in: 'package', versions: { [npm('viem')]: '1.0.1' } }] }
    const map = await mapAnswerOf(GITHUB)
    if (map.status !== 'package') throw new Error(map.status)
    expect(map.registry).toMatchObject({ address: GITHUB, facts: { version: '2025.4.8' }, warnings: [{ kind: 'deprecated' }, { kind: 'repository-unconfirmed' }].slice(0, map.registry!.warnings.length) })
    expect(map.tools[0].versions).toEqual({ [npm('viem')]: '1.0.1' })
    const card = await factsOfAddress(GITHUB, true)
    expect(map.registry!.warnings).toEqual(card.warnings)
    expect(draw(map.registry!)).toMatch(/data-testid="map-middle-warning".*Deprecated\. npm says: /)
  })
  it('the home page reads nothing more for its middle', async () => {
    state.repo = { status: 'read', repo: 'acme/app', files: ['package.json'], unreadFiles: [], tools: [{ address: npm('viem'), in: 'package', from: ['package.json'] }] }
    expect(await mapAnswerOf('acme/app', true)).not.toHaveProperty('registry')
    expect(vi.mocked(factsOfAddress).mock.calls.filter((c) => c[1] === true)).toEqual([])
    expect(await mapAnswerOf('acme/app')).toHaveProperty('registry.address', 'github.com/acme/app')
  })
  it('not read is said, never drawn as clean; read with nothing flagged is no line', () => {
    const facts = { ...NO_FACTS, status: 'read' as const, sources: ['npm' as const] }
    expect(draw({ address: 'x', facts, warnings: [] })).toBe('')
    expect(draw({ address: 'x', facts: NO_FACTS, warnings: [] })).toBe('')
    expect(draw({ address: 'x', facts: unreadFacts('GitHub'), warnings: [] })).toContain('Couldn’t read: GitHub.')
    expect(draw({ address: 'x', facts: { ...facts, status: 'partial', unread: ['OSV'] }, warnings: [{ kind: 'archived', text: 'GitHub says this repository is archived: it is read-only.' }] })).toMatch(/archived.*Couldn’t read: OSV\./)
  })
})

describe('13: an address we do not read', () => {
  it.each(['gitlab.com/gitlab-org/gitlab', 'https://gitlab.gnome.org/GNOME/gimp', 'bitbucket.org/a/b', 'codeberg.org/forgejo/forgejo'])('%s is public code on another host', (a) => expect(isOtherCodeHost(a)).toBe(true))
  it.each(['github.com/a/b', 'gitlab.com', 'mcp.linear.app', 'example.com/gitlab.com/a', 'notgitlab.com/a/b'])('%s is not', (a) => expect(isOtherCodeHost(a)).toBe(false))
  it.each([['openclaw', 'github.com/openclaw/openclaw'], ['OpenClaw', 'github.com/openclaw/openclaw'], ['Hermes Agent', 'github.com/NousResearch/hermes-agent'], ['atlas', 'github.com/intuition-box/Atlas'], ['viem', null], ['', null], ['openclaw/openclaw', null]])('%s → %s', (name, address) => expect(exampleNamed(name)).toBe(address))
})

describe('19: a card opens beside the checked list', () => {
  it('in a new tab, and the row says so; nothing of the check is kept', () => {
    const screen = readFileSync('src/components/check/ConfigCheck.tsx', 'utf8')
    expect(screen).toMatch(/<Link href=\{checkHref\(tool\)\} target="_blank" rel="noopener"/)
    expect(CONFIG_CHECK.card).toBe('Its card (new tab)')
    expect(screen).not.toMatch(/sessionStorage|localStorage/)
  })
})
