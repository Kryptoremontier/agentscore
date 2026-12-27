/** Etap 16, run 1d: which tools the picture draws first is a table, and every line of it says where it comes from. */
import { describe, expect, it } from 'vitest'
import { FIRST_KINDS, FIRST_TOOLS, firstOf, scopeOf } from '../map-first'
import { DRAWN_MAX, countedOf, drawnOf, inMapOrder, shortName, type MapTool } from '../map-tools'
import { SEED_ITEMS } from '../seed-items'

const named = (address: string, from: string[] | null = ['package.json']): MapTool =>
  ({ id: address, address, name: null, kind: 'tool', in: 'package', from, listed: false, category: 'none', people: { for: 0, against: 0 }, sides: null })
const npm = (name: string) => named(`npmjs.com/package/${name}`)

describe('the table', () => {
  it('one line per name, and every line has the words it was put there for', () => {
    const keys = FIRST_TOOLS.map(([host, name]) => `${host} ${name.toLowerCase()}`)
    expect(new Set(keys).size).toBe(keys.length)
    for (const [host, name, kind, said] of FIRST_TOOLS) {
      expect(said.trim().length, `${host} ${name}`).toBeGreaterThan(5)
      expect(FIRST_KINDS, `${host} ${name}`).toContain(kind)
    }
  })
  it('the lines stand in the order they are drawn: SDKs, MCP packages, browser tools', () => {
    const order = FIRST_TOOLS.map(([, , kind]) => FIRST_KINDS.indexOf(kind))
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })
  it('a line about a tool on our list quotes the line we keep about it', () => {
    const lines = FIRST_TOOLS.filter(([host]) => host === 'list')
    expect(lines.length).toBeGreaterThan(0)
    for (const [, name, , said] of lines) expect(SEED_ITEMS.find((s) => s.address === name)?.described, name).toContain(said)
  })
  it('an address is looked up whole, in any letter case; a scope covers its packages, and an exact name goes before its scope', () => {
    expect(firstOf('npmjs.com/package/openai')?.kind).toBe('sdk')
    expect(firstOf('pypi.org/project/OpenAI')?.kind).toBe('sdk')
    expect(firstOf('npmjs.com/package/@modelcontextprotocol/server-anything')?.kind).toBe('mcp')
    expect(firstOf('npmjs.com/package/@modelcontextprotocol/sdk')!.line).toBeLessThan(firstOf('npmjs.com/package/@modelcontextprotocol/server')!.line)
    // Part of a name is not the name.
    for (const no of ['npmjs.com/package/openai-tokens', 'npmjs.com/package/not-playwright', 'github.com/x/openai', 'npmjs.com/package/tslog']) expect(firstOf(no), no).toBeNull()
  })
  it('a scope is npm\'s only', () => {
    expect(scopeOf('npmjs.com/package/@Babel/parser')).toBe('npmjs.com/package/@babel/')
    expect(scopeOf('npmjs.com/package/babel')).toBeNull()
    expect(scopeOf('pypi.org/project/openai')).toBeNull()
  })
})

describe('OpenClaw (its main package.json, read 2026-12-27)', () => {
  // In the file's own order, with the log and queue libraries that stood in the picture before.
  const OPENCLAW = ['@agentclientprotocol/sdk', '@anthropic-ai/sdk', '@clack/prompts', '@google/genai', '@modelcontextprotocol/client', '@modelcontextprotocol/sdk', '@modelcontextprotocol/server', 'ajv', 'chalk', 'chokidar',
    'chrome-devtools-mcp', 'commander', 'croner', 'dotenv', 'express', 'file-type', 'grammy', 'jiti', 'json5', 'kysely', 'openai', 'p-limit', 'p-queue', 'playwright-core', 'qrcode', 'tslog', 'undici', 'ws', 'yaml', 'zod']
  it('draws openai, @anthropic-ai/sdk, @google/genai, @modelcontextprotocol/sdk, playwright-core and chrome-devtools-mcp', () => {
    const drawn = drawnOf(inMapOrder(OPENCLAW.map(npm))).map((t) => shortName(t.address))
    expect(drawn).toHaveLength(DRAWN_MAX)
    expect(drawn.slice(0, 7)).toEqual(['openai', '@anthropic-ai/sdk', '@google/genai', '@agentclientprotocol/sdk', '@modelcontextprotocol/sdk', 'chrome-devtools-mcp', 'playwright-core'])
    for (const gone of ['tslog', 'p-limit', '@modelcontextprotocol/client', '@modelcontextprotocol/server']) expect(drawn).not.toContain(gone)
  })
  it('and the order changes no number: all of them are in the list, and counted', () => {
    const tools = OPENCLAW.map(npm)
    expect(inMapOrder(tools)).toHaveLength(OPENCLAW.length)
    expect(countedOf(inMapOrder(tools)).main).toBe(countedOf(tools).main)
  })
})
