/**
 * Etap 16, run 2: the map in a README. A picture with no script and nothing from outside; every text
 * of a repo escaped; served from what is kept, so a view never reads GitHub or the indexer.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { SVG_CACHE, SVG_DOTS_MAX, SVG_HEIGHT, SVG_WIDTH, SVG_WORDS, escapeXml, isPicture, mapSvg, neutralSvg, pictureOf, svgRunsOn, svgSpoken, type SvgPicture } from '../map-svg'
import { LOOKS_A_MINUTE, SVG_FRESH_MS, SVG_RETRY_MS, claimRefresh, keepGone, keepPicture, lookPicture, resetSvgMemoryForTests, svgKey } from '../map-svg-store'
import { memorySnapshotStore, setSnapshotStoreForTests, type SnapshotStore } from '../snapshot-store'
import { itemOfAddress } from '../item-address'
import { encodeCategory } from '../item-category'
import type { MapTool } from '../map-tools'
import { readmeLine, mapSvgHref } from '../map-links'

const tool = (i: number, people: MapTool['people'] = { for: 0, against: 0 }, from = ['package.json']): MapTool => ({
  id: itemOfAddress(`npmjs.com/package/tool-${i}`).atomId, address: `npmjs.com/package/tool-${i}`, name: null, kind: 'tool', in: 'package', from, listed: false,
  category: encodeCategory({ status: 'none' }), people, sides: null,
})
const tools = (n: number) => Array.from({ length: n }, (_, i) => tool(i))
const HOSTILE = ['</text><script>alert(1)</script>', '"><image href="https://evil.example/x.png"/>', "' onload='alert(1)", '&lt;b&gt; & <!--', ']]><svg onload=alert(1)>', '\u0000\u0008name\u202E', 'a`b=c']

describe('the picture', () => {
  it('a repo with 0, 1 and 40 tools: the size asked for, about 10 KB at most, and the right words', () => {
    const none = mapSvg(pictureOf('empty', []))
    expect(none).toContain(SVG_WORDS.noTools)
    expect(none).not.toContain(SVG_WORDS.invite)
    const one = mapSvg(pictureOf('p-limit', tools(1)))
    expect(one).toContain('>runs on 1 tool<')
    expect(one).toContain(`>${SVG_WORDS.invite}<`)
    const forty = mapSvg(pictureOf('big', [...tools(38), tool(38, { for: 2, against: 0 }), tool(39, { for: 1, against: 1 })]))
    expect(forty).toContain('>runs on 40 tools<')
    expect(forty).toContain('>2 worked for someone, 1 didn’t<')
    expect((forty.match(/<circle cx/g) ?? []).length).toBeLessThanOrEqual(SVG_DOTS_MAX * 2 + 2)
    for (const svg of [none, one, forty]) {
      expect(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_WIDTH}" height="${SVG_HEIGHT}"`)).toBe(true)
      expect(Buffer.byteLength(svg)).toBeLessThan(10_240)
    }
  })
  it('the headline is the main folder\'s number, as on /map; for and against are counted apart', () => {
    const p = pictureOf('mono', [tool(1), tool(2, { for: 1, against: 0 }), tool(3, { for: 0, against: 2 }, ['apps/a/package.json']), tool(4, { for: 3, against: 1 }, ['apps/a/package.json'])])
    expect(p.tools).toBe(2)
    expect(p.spoken).toEqual({ worked: 2, didnt: 2 })
    expect(svgSpoken({ worked: 4, didnt: 1 })).toBe('4 worked for someone, 1 didn’t')
    expect(svgSpoken({ worked: 4, didnt: 0 })).toBe('4 worked for someone')
    expect(svgSpoken({ worked: 0, didnt: 1 })).toBe('1 didn’t work for someone')
    expect(svgSpoken({ worked: 0, didnt: 0 })).toBe('Used one? Say if it worked')
    expect(svgRunsOn(1)).toBe('runs on 1 tool')
  })
  it('who spoke could not be read: said, never "nobody" and never a number', () => {
    const p = pictureOf('x', [tool(1), { ...tool(2), people: null }])
    expect(p.spoken).toBeNull()
    const svg = mapSvg(p)
    expect(svg).toContain(SVG_WORDS.unreadSpoken)
    expect(svg).not.toContain(SVG_WORDS.invite)
    expect(svg).not.toMatch(/worked for someone/)
  })
  it('no script, no link, no image, no font or style from outside: nothing a browser would fetch', () => {
    for (const svg of [mapSvg(pictureOf('agentscore', [...tools(20), tool(21, { for: 1, against: 0 })])), neutralSvg(SVG_WORDS.unknown, 'agentscore'), neutralSvg(SVG_WORDS.missing, null)]) {
      expect(svg).not.toMatch(/<script|javascript:|<image|<use|<foreignObject|<a[\s>]|href|@import|url\((?!#g\))|@font-face|\son\w+=/i)
      expect(svg.match(/https?:\/\/[^"'\s<)]+/g) ?? []).toEqual(['http://www.w3.org/2000/svg'])
    }
  })
  it('it moves a little, stops with reduced motion, and is finished when it does not move', () => {
    const svg = mapSvg(pictureOf('x', [tool(1, { for: 1, against: 0 }), tool(2)]))
    expect(svg).toContain('@keyframes')
    expect(svg).toContain('prefers-reduced-motion:reduce')
    // Without its animation every mark is still there: the animated glow is one more circle over a drawn dot.
    expect(svg.replace(/<style>.*?<\/style>/, '')).toMatch(/<circle class="l"[^>]*\/><circle cx/)
  })

  it('a hostile repo name and a hostile package name: nothing of them opens a tag, an attribute or an entity', () => {
    for (const bad of HOSTILE) {
      const named: MapTool = { ...tool(1, { for: 1, against: 0 }), address: `npmjs.com/package/${bad}`, name: bad }
      for (const svg of [mapSvg(pictureOf(bad, [named, tool(2)])), mapSvg({ name: bad, tools: 3, spoken: { worked: 1, didnt: 0 }, dots: [['none', 1]] }), neutralSvg(SVG_WORDS.unknown, bad)]) {
        expect(svg, bad).not.toMatch(/<script|<image|\son\w+\s*=|<!--|\]\]>|[\u0000-\u001f\u202e]/i)
        // Exactly the tags we write.
        expect([...new Set(svg.match(/<[a-zA-Z]+/g))].sort()).toEqual(expect.arrayContaining(['<svg', '<title', '<text']))
        for (const tag of new Set(svg.match(/<[a-zA-Z]+/g))) expect(['<svg', '<title', '<style', '<defs', '<radialGradient', '<stop', '<rect', '<ellipse', '<path', '<circle', '<text']).toContain(tag)
        // A tool's name is not printed at all.
        expect(svg).not.toContain('npmjs.com')
      }
    }
    expect(escapeXml('<a href="x">&\'`=')).toBe('&#60;a href&#61;&#34;x&#34;&#62;&#38;&#39;&#96;&#61;')
  })
  it('a long name is on two lines, whole', () => {
    const name = 'a-very-long-repository-name-that-goes-on-and-on-for-sixty-chars'
    const svg = mapSvg(pictureOf(name, tools(2)))
    const lines = [...svg.matchAll(/font-weight="600">([^<]*)<\/text>/g)].map((m) => m[1])
    expect(lines.join('')).toBe(name)
    expect(lines).toHaveLength(2)
  })
  it('what is kept is checked before it is drawn', () => {
    expect(isPicture(pictureOf('x', tools(3)))).toBe(true)
    for (const bad of [null, {}, { name: 'x', tools: -1, spoken: null, dots: [] }, { name: 'x', tools: 1, spoken: null, dots: [['<script>', 1]] }, { name: 'x', tools: 1, spoken: { worked: 'many', didnt: 0 }, dots: [] }, { name: 'x'.repeat(300), tools: 1, spoken: null, dots: [] }]) {
      expect(isPicture(bad), JSON.stringify(bad)).toBe(false)
    }
  })
  it('the README line: the picture, linked to the repo\'s map', () => {
    expect(mapSvgHref('Kryptoremontier/agentscore')).toBe('/map/Kryptoremontier/agentscore.svg')
    expect(readmeLine('Kryptoremontier/agentscore', 'What agentscore runs on')).toBe('[![What agentscore runs on](https://agentscore-gilt.vercel.app/map/Kryptoremontier/agentscore.svg)](https://agentscore-gilt.vercel.app/map?q=github.com/Kryptoremontier/agentscore)')
  })
  it('AgentScore\'s own README carries its map, near the top, with the same two addresses', () => {
    const readme = readFileSync(path.join(__dirname, '..', '..', '..', 'README.md'), 'utf8')
    const [, alt, src, href] = readmeLine('Kryptoremontier/agentscore', 'What agentscore runs on').match(/^\[!\[(.*?)\]\((.*?)\)\]\((.*?)\)$/)!
    expect(readme).toContain(`<a href="${href}">`)
    expect(readme).toContain(`<img src="${src}" alt="${alt}"`)
    expect(readme.indexOf(src)).toBeLessThan(readme.indexOf('## What it is'))
  })
  it('our CDN keeps it and serves the kept one while it asks again', () => {
    expect(SVG_CACHE).toBe('public, max-age=300, s-maxage=600, stale-while-revalidate=86400')
  })
})

describe('served from what is kept', () => {
  const NOW = Date.UTC(2026, 11, 29, 12)
  const picture: SvgPicture = pictureOf('agentscore', [...tools(5), tool(9, { for: 1, against: 0 })])
  let store: ReturnType<typeof memorySnapshotStore> & { gets: number }

  beforeEach(() => {
    const inner = memorySnapshotStore()
    store = Object.assign(inner, { gets: 0, get: async (key: string) => { store.gets++; return inner.data.get(key) ?? null } })
    setSnapshotStoreForTests(store)
    resetSvgMemoryForTests()
  })
  afterEach(() => { setSnapshotStoreForTests(undefined); vi.restoreAllMocks() })

  it('a repo nobody put on the map is unknown, and nothing is read for it', async () => {
    expect(await lookPicture('nobody/asked', NOW)).toEqual({ status: 'unknown' })
    expect(store.sets).toBe(0)
  })
  it('1,000 views in a minute: the store is asked once, and nothing else is read', async () => {
    await keepPicture('Kryptoremontier/agentscore', picture, NOW)
    resetSvgMemoryForTests() // another server process: it has only the store
    for (let i = 0; i < 1000; i++) {
      const look = await lookPicture('kryptoremontier/AgentScore', NOW + i * 50)
      expect(look.status === 'kept' && !look.stale && look.kept.picture).toEqual(picture)
    }
    expect(store.gets).toBe(1)
    expect(store.sets).toBe(1)
  })
  it('old: the same picture is served, and a new one may be made once an hour, wherever the request lands', async () => {
    await keepPicture('a/b', picture, NOW)
    const later = NOW + SVG_FRESH_MS + 60_000
    const look = await lookPicture('a/b', later)
    expect(look.status === 'kept' && look.stale).toBe(true)
    if (look.status !== 'kept') return
    expect(look.kept.picture).toEqual(picture)
    expect(await claimRefresh('a/b', look.kept, later)).toBe(true)
    // A second server, a minute later: it sees the try in the store.
    resetSvgMemoryForTests()
    const again = await lookPicture('a/b', later + 60_000)
    expect(again.status === 'kept' && await claimRefresh('a/b', again.kept, later + 60_000)).toBe(false)
    const hour = await lookPicture('a/b', later + SVG_RETRY_MS + 1)
    expect(hour.status === 'kept' && await claimRefresh('a/b', hour.kept, later + SVG_RETRY_MS + 1)).toBe(true)
    // A fresh one is never made again.
    await keepPicture('a/b', { ...picture, tools: 7 }, later + SVG_RETRY_MS + 2)
    const fresh = await lookPicture('a/b', later + SVG_RETRY_MS + 3)
    expect(fresh.status === 'kept' && !fresh.stale && fresh.kept.picture?.tools).toBe(7)
    expect(fresh.status === 'kept' && await claimRefresh('a/b', fresh.kept, later + SVG_RETRY_MS + 3)).toBe(false)
  })
  it('a read that could not see who spoke never replaces a picture that says it', async () => {
    await keepPicture('a/b', picture, NOW)
    resetSvgMemoryForTests()
    await keepPicture('a/b', { ...picture, spoken: null }, NOW + 5_000)
    const look = await lookPicture('a/b', NOW + 6_000)
    expect(look.status === 'kept' && look.kept.picture?.spoken).toEqual(picture.spoken)
    // With nothing kept, the unread one is kept: it says that it could not be read.
    await keepPicture('c/d', { ...picture, spoken: null }, NOW)
    const other = await lookPicture('c/d', NOW + 1)
    expect(other.status === 'kept' && other.kept.picture?.spoken).toBeNull()
  })
  it('a repo GitHub no longer has: its kept picture is not shown; a typo never gets an entry', async () => {
    await keepPicture('a/b', picture, NOW)
    await keepGone('a/b', NOW + 1)
    const look = await lookPicture('a/b', NOW + 2)
    expect(look.status === 'kept' && look.kept.gone && look.kept.picture).toBeNull()
    await keepGone('typo/never-kept', NOW)
    expect(store.data.has(svgKey('typo/never-kept'))).toBe(false)
  })
  it('many unknown repos in a minute: past the limit the store is left alone', async () => {
    for (let i = 0; i < LOOKS_A_MINUTE + 50; i++) await lookPicture(`x/repo-${i}`, NOW)
    expect(store.gets).toBe(LOOKS_A_MINUTE)
    expect(await lookPicture('x/one-more', NOW)).toEqual({ status: 'busy' })
  })
  it('what the store holds is checked: another build\'s shape, or not ours, is no picture', async () => {
    store.data.set(svgKey('a/b'), JSON.stringify({ picture: { name: '<script>', tools: 'x' }, madeAt: NOW, triedAt: NOW }))
    expect(await lookPicture('a/b', NOW)).toEqual({ status: 'unknown' })
    store.data.set(svgKey('c/d'), 'not json')
    expect(await lookPicture('c/d', NOW)).toEqual({ status: 'unknown' })
  })
  it('no store, or a store that fails: a view is still answered, from this process', async () => {
    setSnapshotStoreForTests(null)
    await keepPicture('a/b', picture, NOW)
    const look = await lookPicture('a/b', NOW + 1)
    expect(look.status === 'kept' && look.kept.picture).toEqual(picture)
    const failing: SnapshotStore = { get: async () => { throw new Error('down') }, set: async () => { throw new Error('down') } }
    setSnapshotStoreForTests(failing)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await keepPicture('e/f', picture, NOW)
    resetSvgMemoryForTests()
    expect(await lookPicture('e/f', NOW + 1)).toEqual({ status: 'unknown' })
  })
  it('a key holds the repo and nothing about who asked', async () => {
    await keepPicture('Kryptoremontier/agentscore', picture, NOW)
    expect([...store.data.keys()]).toEqual([expect.stringMatching(/^agentscore:\w+:map-svg:v1:kryptoremontier\/agentscore$/)])
    expect(Object.keys(JSON.parse([...store.data.values()][0]))).toEqual(['picture', 'madeAt', 'triedAt'])
  })
})
