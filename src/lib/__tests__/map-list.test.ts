/** Etap 16, run 2: a list of tools as a link. Addresses only, at most 12, the maker's order; nothing a person wrote. */
import { describe, expect, it } from 'vitest'
import { LIST_MAX, listAddressOf, listHref, listImageHref, listOfLine, listOfRead, parseList } from '../map-list'
import { NOTHING_READ, type NamedTool } from '../map-read'
import { MAP_LIST, mapListImage, mapListTitle } from '../people-copy'

const repo = (i: number) => `github.com/owner/repo-${i}`
const asList = (addresses: string[]): NamedTool[] => addresses.map((address) => ({ address, in: 'list' }))

describe('what a list may hold', () => {
  it('a public repo, an npm or PyPI package, a skill: as the parser writes them', () => {
    expect(listAddressOf('https://github.com/intuition-box/ARP')).toBe('github.com/intuition-box/ARP')
    expect(listAddressOf('npmjs.com/package/@modelcontextprotocol/sdk')).toBe('npmjs.com/package/@modelcontextprotocol/sdk')
    expect(listAddressOf('https://pypi.org/project/httpx/')).toBe('pypi.org/project/httpx')
    expect(listAddressOf('github.com/anthropics/skills?skill=pdf')).toBe('github.com/anthropics/skills?skill=pdf')
  })
  it('never a website, a server, an image, a person, a wallet or a word', () => {
    for (const no of ['example.com', 'https://mcp.example.dev/mcp', 'hub.docker.com/r/acme/tool', 'alice.eth', '0x139219107C1eBE569f543C581b3B807Cf6740006', 'best tools ever', 'x.com/someone', '']) {
      expect(listAddressOf(no), no).toBeNull()
    }
  })
})

describe('a link from a paste', () => {
  it('1, 5 and 12 tools get one; the same address is folded once, in any letter case', () => {
    for (const n of [1, 5, LIST_MAX]) {
      const addresses = Array.from({ length: n }, (_, i) => repo(i))
      expect(listOfRead({ ...NOTHING_READ, tools: asList(addresses) })).toEqual({ status: 'ok', addresses })
    }
    expect(listOfRead({ ...NOTHING_READ, tools: asList([repo(1), 'github.com/Owner/Repo-1', repo(2)]) })).toEqual({ status: 'ok', addresses: [repo(1), repo(2)] })
  })
  it('a 13th is refused, never dropped', () => {
    expect(listOfRead({ ...NOTHING_READ, tools: asList(Array.from({ length: LIST_MAX + 1 }, (_, i) => repo(i))) })).toEqual({ status: 'no', why: 'many', count: LIST_MAX + 1 })
  })
  it('nothing read from a config or a command, and nothing beside own code', () => {
    expect(listOfRead({ ...NOTHING_READ, tools: [{ address: repo(1), in: 'mcp' }] })?.status).toBe('no')
    expect(listOfRead({ ...NOTHING_READ, tools: [{ address: 'npmjs.com/package/viem', in: 'package' }] })?.status).toBe('no')
    expect(listOfRead({ tools: asList([repo(1)]), own: 1, unnamed: 0 })).toEqual({ status: 'no', why: 'config', count: 1 })
    expect(listOfRead({ tools: asList([repo(1)]), own: 0, unnamed: 1 })).toEqual({ status: 'no', why: 'config', count: 1 })
    expect(listOfRead(NOTHING_READ)).toBeNull()
  })
})

describe('the link', () => {
  const five = ['github.com/intuition-box/ARP', 'npmjs.com/package/@modelcontextprotocol/sdk', 'pypi.org/project/mcp', 'github.com/anthropics/skills?skill=pdf', 'npmjs.com/package/viem']
  const valueOf = (href: string) => new URL(href, 'https://x.test').searchParams.get('list')

  it('gives back the addresses it was made of, in order', () => {
    expect(listHref(five)).toBe('/map?list=github.com/intuition-box/ARP,npmjs.com/package/@modelcontextprotocol/sdk,pypi.org/project/mcp,github.com/anthropics/skills%3Fskill%3Dpdf,npmjs.com/package/viem')
    expect(parseList(valueOf(listHref(five)))).toEqual({ status: 'list', addresses: five, left: 0 })
    expect(parseList(valueOf(listImageHref(five)))).toEqual({ status: 'list', addresses: five, left: 0 })
  })
  it('a 13th is refused whole; twelve are a list', () => {
    const twelve = Array.from({ length: LIST_MAX }, (_, i) => repo(i))
    expect(parseList(twelve.join(','))).toEqual({ status: 'list', addresses: twelve, left: 0 })
    expect(parseList([...twelve, repo(99)].join(','))).toEqual({ status: 'many' })
    expect(parseList(Array.from({ length: 500 }, (_, i) => repo(i)).join(','))).toEqual({ status: 'many' })
  })
  it('what is not an address is left out and counted, never kept: a title, a sentence, a website', () => {
    const p = parseList(`My best tools!,${five[0]},<script>alert(1)</script>,example.com,trusted and verified,${five[4]}`)
    expect(p).toEqual({ status: 'list', addresses: [five[0], five[4]], left: 4 })
    expect(parseList('the five tools I checked')).toEqual({ status: 'none' })
    expect(parseList('')).toEqual({ status: 'none' })
    expect(parseList(null)).toEqual({ status: 'none' })
  })
  it('the same address twice is one', () => {
    expect(parseList(`${five[0]},https://github.com/Intuition-Box/arp,${five[4]}`)).toEqual({ status: 'list', addresses: [five[0], five[4]], left: 0 })
  })
})

describe('several addresses typed into /check', () => {
  it('two or more addresses a list may hold are a list; anything else is not', () => {
    expect(listOfLine('github.com/intuition-box/ARP npmjs.com/package/viem')).toEqual(['github.com/intuition-box/ARP', 'npmjs.com/package/viem'])
    expect(listOfLine('github.com/intuition-box/ARP, pypi.org/project/httpx')).toEqual(['github.com/intuition-box/ARP', 'pypi.org/project/httpx'])
    for (const no of ['github.com/intuition-box/ARP', 'Luda builder', 'github.com/intuition-box/ARP example.com', 'github.com/intuition-box/ARP is good', '8453:1380', '', Array.from({ length: 13 }, (_, i) => repo(i)).join(' ')]) {
      expect(listOfLine(no), no).toBeNull()
    }
  })
})

describe('the words on a list', () => {
  it('the heading is ours, and counts', () => {
    expect(mapListTitle(1)).toBe('1 tool on one map')
    expect(mapListTitle(5)).toBe('5 tools on one map')
  })
  it('nothing on a list or its picture is a judgement, a place or a score', () => {
    const said = [mapListTitle(5), mapListImage(5, 0), mapListImage(5, 2), mapListImage(5, null), ...(Object.values(MAP_LIST) as unknown[]).filter((v): v is string => typeof v === 'string')].join(' ')
    expect(said).not.toMatch(/trusted|verified|✓|✔|score|rank|best|top \d|approved|safe/i)
    expect(MAP_LIST.notVerdict).toBe('A list is not a verdict. Anyone can make one.')
  })
})
