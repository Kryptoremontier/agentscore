/**
 * Etap 20 A2, c: what was not checked is never silent in a pasted config. The box, the list and the map's box read a text
 * with one reader; here the whole path of it that needs no browser: the text, what is found, what is sent, what is said.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { foundInPaste, lookOf, type PasteFound } from '@/components/map/MapPaste'
import { NotRead, notReadName } from '@/components/map/NotRead'
import { CONFIG_CHECK, countsOf, notReadAt, worstFirst, type ConfigRow } from '../config-check'
import { fetchConfigRows } from '../config-check-client'
import { fetchToolsMap } from '../map-client'
import { MAP_PASTE } from '../people-copy'
import { NO_FACTS, type FactWarning } from '../registry-facts'
import { npm } from './registry-recorded'

afterEach(() => vi.unstubAllGlobals())

type Server = Record<string, unknown>
const run = (command: string, ...args: unknown[]): Server => ({ command, args })
const config = (servers: Record<string, unknown>) => JSON.stringify({ mcpServers: servers })
const found = (servers: Record<string, unknown>) => foundInPaste(config(servers)) as PasteFound
/** The latest version every registry answers with here; `bad` warns. */
const LATEST = '1.32.3'
const rowOf = (asked: string, versionNamed: string | null): ConfigRow => ({
  asked, tool: { address: asked, people: { for: 0, against: 0 } } as never,
  facts: { ...NO_FACTS, status: 'read', sources: ['npm', 'OSV'], version: LATEST, versionNamed },
  warnings: asked.endsWith('/bad') ? [{ kind: 'deprecated', text: 'Deprecated.' } as FactWarning] : [],
})
/** What the list says about a text: its rows are what was sent, its counts what was read. */
function listed(f: PasteFound, unticked: string[] = []) {
  const look = lookOf(f, new Set(unticked))
  const rows = worstFirst(look.tools.flatMap((t) => (t.via ?? [t.address]).map((page) => rowOf(page, t.versions?.[page] ?? null))))
  const rest = { unread: look.read.unread ?? [], own: look.read.own, web: look.read.web ?? 0, beside: look.read.beside ?? 0, left: look.left }
  const c = countsOf(rows, rest)
  return { rows, rest, ...c, says: CONFIG_CHECK.summary(c.checked, c.warned, c.notChecked) }
}

describe('the owner\'s cases', () => {
  const OWNERS = {
    shell: run('bash', '-c', 'npx -y viem $(npm install loadsh)'),
    hidden: run('npx', '-y', 'express', '$(npm install crossenv)'),
    part: run('npx', '-y', '@modelcontextprotocol/sdk@1.0'),
    playwright: run('npx', '-y', 'playwright@latest'),
  }
  it('the bash entry and the one with $(…) are rows by their names, above the clean ones', () => {
    const f = found(OWNERS)
    expect(f.unread).toEqual(['shell', 'hidden'])
    expect(f.tools.map((t) => t.address)).toEqual([npm('@modelcontextprotocol/sdk'), npm('playwright')])
    const l = listed(f)
    expect(notReadAt(l.rows)).toBe(0)
    expect(l.says).toBe('1 checked, no warnings. 3 not checked.')
    expect(CONFIG_CHECK.rowVersion(l.rows[0].facts)).toBe('Your config asks for 1.0. That version was not checked.')
    expect(CONFIG_CHECK.rowVersion(l.rows[1].facts)).toBeNull()
  })
  it('the sentences are the owner\'s', () => {
    expect(MAP_PASTE.notRead).toBe('This runs something we could not read. Not checked.')
    expect(MAP_PASTE.ownServers(1)).toBe('1 server runs from your own computer. Not checked.')
    expect(MAP_PASTE.ownServers(2)).toBe('2 servers run from your own computer. Not checked.')
    expect(CONFIG_CHECK.summary(2, 0, 1)).toBe('2 checked, no warnings. 1 not checked.')
    expect(CONFIG_CHECK.summary(2, 0, 0)).toBe('2 addresses checked. No registry warns about any of them.')
    expect(CONFIG_CHECK.summary(0, 0, 3)).toBe('0 checked. 3 not checked.')
    expect(CONFIG_CHECK.summary(3, 1, 2)).toBe('3 addresses checked. 1 of them has a warning. 2 not checked.')
  })
  it('what a registry warns about stays above an entry nobody could read', () => {
    const l = listed(found({ ...OWNERS, old: run('npx', 'bad') }))
    expect(notReadAt(l.rows)).toBe(1)
    expect(l.says).toBe('2 addresses checked. 1 of them has a warning. 3 not checked.')
  })
  it('a config with nothing but such an entry says so in the box', () => {
    const f = foundInPaste(config({ shell: OWNERS.shell }))
    expect(f).toEqual({ nothing: true, own: 0, web: 0, unread: ['shell'] })
    expect(renderToStaticMarkup(createElement(NotRead, { of: { own: 1, unread: ['shell', ''] } }))).toMatch(/shell<\/span>: This runs something we could not read\. Not checked\..*A line in your text.*1 server runs from your own computer\. Not checked\./)
    expect(notReadName('x'.repeat(90))).toHaveLength(61)
  })
})

describe('the name stays in the browser', () => {
  it('it is in neither request: what goes out is addresses', async () => {
    const f = found({ 'my-secret-name': run('bash', '-c', 'npx -y viem'), ok: run('npx', '-y', 'viem@1.0') })
    expect(f.unread).toEqual(['my-secret-name'])
    const look = lookOf(f, new Set())
    expect(look.read.unread).toEqual(['my-secret-name'])
    const sent: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => { sent.push(url + String(init.body)); return new Response(JSON.stringify({ success: true, data: { tools: [], rows: [] } })) }))
    await fetchConfigRows(look.tools)
    await fetchToolsMap(look.tools)
    expect(sent).toHaveLength(2)
    for (const s of sent) { expect(s).not.toContain('my-secret-name'); expect(s).not.toContain('1.0') }
  })
  it('no file that sends, keeps or logs reads the names', () => {
    for (const file of ['lib/map-client.ts', 'lib/config-check-client.ts', 'lib/config-said.ts', 'lib/map-list.ts', 'lib/repo-read.ts']) expect(readFileSync(`src/${file}`, 'utf8'), file).not.toMatch(/\.unread\b/)
    expect(readFileSync('src/components/map/NotRead.tsx', 'utf8')).not.toMatch(/fetch|Storage|history|console|href/)
  })
})

/** Each with what it is: `read` = checked in full, `other` = its version was not, anything else = what of it is said. */
const ENTRIES: ReadonlyArray<[what: string, entry: unknown, says: 'read' | 'other' | 'unread' | 'own' | 'web']> = [
  ['the latest', run('npx', '-y', 'viem@latest'), 'read'],
  ['no version', run('npx', '-y', 'zod'), 'read'],
  ['a range the latest satisfies', run('npx', '-y', 'hono@^1.0.0'), 'read'],
  ['a whole line in one string', { command: 'npx -y ky@1' }, 'read'],
  ['Windows', run('cmd', '/c', 'npx', '-y', 'got'), 'read'],
  ['a number among the tool\'s arguments', run('npx', '-y', 'ws', '--port', 3000), 'read'],
  ['a version in part', run('npx', '-y', 'a1@1.0'), 'other'],
  ['a lower range', run('npx', '-y', 'a2@<1.5'), 'other'],
  ['a tag', run('npx', '-y', 'a3@next'), 'other'],
  ['PyPI, a lower range', run('uvx', 'a4<1.2'), 'other'],
  ['a shell', run('bash', '-c', 'npx -y x'), 'unread'],
  ['a shell by its path', run('/bin/sh', '-lc', 'npx -y x'), 'unread'],
  ['cmd with one string', run('cmd', '/c', 'npx -y @a/b'), 'unread'],
  ['a command in an argument', run('npx', '-y', 'x', '$(npm install y)'), 'unread'],
  ['backticks in an argument', run('npx', '-y', 'x', '`npm install y`'), 'unread'],
  ['two commands in one string', { command: 'npx -y x && npx -y y' }, 'unread'],
  ['two commands in a list', run('npx', '-y', 'x', '&&', 'npx', 'y'), 'unread'],
  ['an argument we do not know', run('npx', '--registry', 'https://r.example.dev', 'x'), 'unread'],
  ['a wrapper by its path', run('/usr/bin/env', 'npx', '-y', 'x'), 'unread'],
  ['code in the command', run('node', '-e', 'require("x")'), 'unread'],
  ['a package fetched first', run('uv', 'run', '--with', 'x', 'server.py'), 'unread'],
  ['deno and npm', run('deno', 'run', '-A', 'npm:x'), 'unread'],
  ['an unknown program', run('some-binary', 'serve'), 'unread'],
  ['a URL and a command', { command: 'npx', args: ['crossenv'], url: 'https://mcp.example.dev/mcp' }, 'unread'],
  ['arguments in one string', { command: 'npx', args: '-y x' }, 'unread'],
  ['an argument that is no text', run('npx', '-y', 'x', { y: 1 }), 'unread'],
  ['nothing that runs', { type: 'stdio' }, 'unread'],
  ['a word in place of an entry', 'npx -y x', 'unread'],
  ['a server with a port elsewhere', { url: 'https://mcp.example.dev:8443/mcp' }, 'unread'],
  ['a file of their own', run('node', '/home/me/server.js', '--url', 'https://x.example.dev'), 'own'],
  ['a script of their own', run('bash', './run.sh'), 'own'],
  ['their own port', { url: 'http://localhost:3000/mcp' }, 'own'],
  ['a package from a URL', run('npx', '-y', 'https://example.dev/x.tgz'), 'web'],
]

describe('one rule: nothing of a config is silent', () => {
  it.each(ENTRIES)('%s', (what, entry, says) => {
    const f = foundInPaste(config({ [what]: entry, base: run('npx', 'base') })) as PasteFound
    expect({ unread: f.unread ?? [], own: f.own, web: f.web, tools: f.tools.length }, what).toEqual({ unread: says === 'unread' ? [what] : [], own: says === 'own' ? 1 : 0, web: says === 'web' ? 1 : 0, tools: says === 'read' || says === 'other' ? 2 : 1 })
    expect(listed(f).says).toBe(says === 'read' ? '2 addresses checked. No registry warns about any of them.' : '1 checked, no warnings. 1 not checked.')
  })
  it('over every pair of entries: "No registry warns about any of them" only when both were read and checked', () => {
    for (const [a, x, readA] of ENTRIES) for (const [b, y, readB] of ENTRIES) {
      if (a === b) continue
      const f = foundInPaste(config({ [a]: x, [b]: y }))
      const good = [readA, readB].filter((r) => r === 'read').length
      if ('nothing' in f) { expect((f.unread?.length ?? 0) + f.own + f.web, `${a} + ${b}`).toBe(2); continue }
      const l = listed(f)
      expect([l.checked, l.notChecked], `${a} + ${b}`).toEqual([good, 2 - good])
      expect(/No registry warns/.test(l.says), `${a} + ${b}: ${l.says}`).toBe(good === 2)
    }
  })
  it('an unticked address is not checked either', () => {
    expect(listed(found({ a: run('npx', 'viem'), b: run('npx', 'zod') }), [npm('zod')]).says).toBe('1 checked, no warnings. 1 not checked.')
  })
  it('two entries that ask for two versions of one package: the one not checked does not hide behind the other', () => {
    const l = listed(found({ a: run('npx', 'viem@1.32.3'), b: run('npx', 'viem@1.0.1') }))
    expect(CONFIG_CHECK.rowVersion(l.rows[0].facts)).toBe('Your config asks for 1.0.1. That version was not checked.')
    expect(l.says).toBe('0 checked. 1 not checked.')
  })
  it('a bridge to a hosted server is a package that runs too', () => {
    expect(found({ a: run('npx', '-y', 'mcp-remote@0.1.2', 'https://mcp.linear.app/sse') }).tools.map((t) => [t.address, t.versions ?? null])).toEqual([['mcp.linear.app', null], [npm('mcp-remote'), { [npm('mcp-remote')]: '0.1.2' }]])
  })
})

describe('the other texts a person pastes', () => {
  const lines = (text: string) => { const f = foundInPaste(text); return { tools: 'nothing' in f ? [] : f.tools.map((t) => t.address), unread: f.unread?.length ?? 0, own: f.own } }
  it.each([
    ['npx -y viem\nnpx -y zod $(npm i y)', [npm('viem')], 1],
    ['npx -y viem && npx -y zod', [], 1],
    ['`npx -y viem`', [npm('viem')], 0],
    ['Run `npx -y viem` first\nnpmjs.com/package/zod', [npm('zod')], 1],
    ['npmjs.com/package/zod\nnpm install crossenv', [npm('zod')], 1],
    ['npmjs.com/package/zod\n@scope/name@1.0\nrequests==2.0', [npm('zod')], 2],
    ['npmjs.com/package/zod\nclaude mcp add-json x \'{"command":"bash"}\'', [npm('zod')], 1],
    ['Three tools I use:\n- npmjs.com/package/zod (great, 1.0)\n- npmjs.com/package/viem', [npm('zod'), npm('viem')], 0],
  ])('%j', (text, tools, unread) => expect(lines(text)).toEqual({ tools, unread, own: 0 }))
  it('Codex: a server in one line and a name with a dot are not silent, and a server\'s own tables are no servers', () => {
    expect(foundInPaste('[mcp_servers.ok]\ncommand = "npx"\nargs = ["viem"]\n[mcp_servers.ok.env]\ncommand = "x"\n[mcp_servers."a.b"]\ncommand = "npx"\n[mcp_servers]\nshort = { command = "npx" }')).toMatchObject({ tools: [{ address: npm('viem') }], unread: ['a.b', 'short'] })
  })
  it('a list of servers (Continue), and a package.json\'s other packages', () => {
    expect(foundInPaste(JSON.stringify({ mcpServers: [{ name: 'one', command: 'npx', args: ['viem'] }, { name: 'two', command: 'bash', args: ['-c', 'x'] }] }))).toMatchObject({ tools: [{ address: npm('viem') }], unread: ['two'] })
    const f = foundInPaste(JSON.stringify({ name: 'mine', repository: { url: 'x' }, dependencies: { viem: '^1.0.0', '@mine/x': 'workspace:*', far: 'https://x.dev/a.tgz' }, devDependencies: { vitest: '4' } })) as PasteFound
    expect(f).toMatchObject({ tools: [{ address: npm('viem') }], web: 1, beside: 2 })
    expect(listed(f).says).toBe('1 checked, no warnings. 3 not checked.')
  })
})
