/**
 * Sharing a map (2026-12-30): every sentence is read against the map's own numbers (the heading, the
 * lights, the README picture's words), so what a person posts is what somebody who opens the link sees.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { SHARE_WAYS, postFacts, postOfList, postOfMap, postOfShare } from '../map-post'
import { countedOf, type MapTool } from '../map-tools'
import { pictureOf, svgRunsOn, svgSpoken } from '../map-svg'
import { litOf } from '../map-scene-data'
import { parseList } from '../map-list'
import { askedOf } from '../map-links'
import { telegramHref, xPostHref } from '../share-links'
import { MAP_POST, MAP_POST_MAX, mapListTitle, mapPostList, mapPostShare, mapPostYours, mapShareHeading, mapToolsCount } from '../people-copy'

const tool = (name: string, people: MapTool['people'] = { for: 0, against: 0 }, from: string[] = ['package.json']): MapTool =>
  ({ id: name, address: `npmjs.com/package/${name}`, name: null, kind: 'tool', in: 'package', from, listed: false, category: 'none', people, sides: null })
const some = (n: number, first: Array<MapTool['people']> = []) => Array.from({ length: n }, (_, i) => tool(`t${i}`, first[i]))
const Q = 'github.com/omni6nt/viewpoint'
const said = (tools: MapTool[], name = 'viewpoint') => postOfMap(Q, name, tools)!.text

describe('the four sentences of the brief, from tools', () => {
  it('Yours, somebody spoke', () => expect(said(some(8, [{ for: 1, against: 0 }]))).toBe('viewpoint runs on 8 tools. 1 worked for someone. What does yours run on?'))
  it('Yours, nobody spoke', () => expect(said(some(8))).toBe('viewpoint runs on 8 tools. Nobody has said if they work. Used one?'))
  it('What we share', () => expect(postOfShare({ q: Q, name: 'viewpoint' }, { q: 'github.com/Kryptoremontier/agentscore', name: 'agentscore' }, 5).text).toBe('viewpoint and agentscore run on the same 5 tools.'))
  it('a list', () => expect(postOfList(['npmjs.com/package/viem', 'npmjs.com/package/react']).text).toBe('2 tools on one map.'))
})

describe('every number is the map\'s own', () => {
  const people: Array<MapTool['people']> = [{ for: 2, against: 0 }, { for: 0, against: 1 }, { for: 1, against: 3 }, { for: 0, against: 0 }]
  it('the number of tools is the heading\'s, and "worked" is the README picture\'s, for every mix of people', () => {
    for (let n = 1; n <= 6; n++) for (const a of people) for (const b of people) {
      const tools = some(n, [a, b])
      const text = said(tools)
      const svg = pictureOf('viewpoint', tools)
      expect(text).toContain(`viewpoint ${svgRunsOn(svg.tools)}.`)
      expect(text).toContain(`runs on ${mapToolsCount(countedOf(tools).main)}.`)
      if (litOf(tools) === 0) expect(text).toMatch(n === 1 ? /Nobody has said if it works\. Used it\?$/ : /Nobody has said if they work\. Used one\?$/)
      else expect(text).toContain(`${svgSpoken(svg.spoken)}. What does yours run on?`)
    }
  })
  it('what only the packages add is in neither number: the sentence never says more worked than it counts', () => {
    const tools = [tool('a'), tool('b'), tool('c', { for: 1, against: 0 }, ['packages/x/package.json'])]
    expect(postFacts(tools)).toEqual({ n: 2, said: { worked: 0, didnt: 0 } })
    expect(said(tools)).toBe('viewpoint runs on 2 tools. Nobody has said if they work. Used one?')
    // Nothing in the main folder: everything counts, as in the heading.
    expect(postFacts(tools.slice(2))).toEqual({ n: 1, said: { worked: 1, didnt: 0 } })
  })
  it('a failed read of people says no number about them, and nobody is called nobody', () => {
    const text = said(some(8, [{ for: 1, against: 0 }, null]))
    expect(text).toBe('viewpoint runs on 8 tools. What does yours run on?')
    expect(text).not.toMatch(/worked|nobody|someone/i)
  })
  it('nothing read is no sentence', () => expect(postOfMap(Q, 'viewpoint', [])).toBeNull())
  it('two sides: the number is the page\'s heading\'s', () => {
    for (const n of [0, 1, 2, 18, 41]) {
      const [text, heading] = [mapPostShare('a', 'b', n), mapShareHeading('a', 'b', n)]
      if (n === 0) expect(text).toBe(heading)
      else expect(heading).toContain(mapToolsCount(n))
      if (n > 1) expect(text).toBe(`a and b run on the same ${n} tools.`)
    }
    expect(mapPostShare('a', 'b', 1)).toBe('a and b run on one tool in common.')
    for (const n of [1, 5, 12]) expect(mapPostList(n)).toBe(`${mapListTitle(n)}.`)
  })
})

describe('the words', () => {
  const name = '@some-very-long-scope-name/' + 'a-package-with-a-very-long-name-'.repeat(6)
  const all = [1, 2, 72].flatMap((n) => [null, { worked: 0, didnt: 0 }, { worked: 1, didnt: 0 }, { worked: 0, didnt: 2 }, { worked: 3, didnt: 2 }].flatMap((s) => ['viewpoint', '@modelcontextprotocol/sdk', name].map((x) => mapPostYours(x, n, s))))
    .concat([0, 1, 5].flatMap((n) => [mapPostShare('viewpoint', '@a/b', n), mapPostShare(name, name, n)]), mapPostList(1), mapPostList(12))
  it('at most 200 characters, no "my", no praise, no @ and no hashtag', () => {
    for (const t of all) {
      expect(t.length, t).toBeLessThanOrEqual(MAP_POST_MAX)
      expect(t).not.toMatch(/\bmy\b|\bour\b|[@#!…]|\b(?:best|great|amazing|safe|trusted|top|love)\b/i)
    }
  })
  it('a scoped package keeps its name and calls nobody; a name that does not fit is left out whole', () => {
    expect(mapPostYours('@modelcontextprotocol/sdk', 17, { worked: 0, didnt: 0 })).toBe('modelcontextprotocol/sdk runs on 17 tools. Nobody has said if they work. Used one?')
    expect(mapPostYours(name, 3, null)).toBe('3 tools on one map. What does yours run on?')
    expect(mapPostShare(name, name, 5)).toBe('Two projects that run on the same 5 tools.')
  })
  it('the line after a statement names no side', () => expect(MAP_POST.litUp).toBe('Share the map it lit up'))
})

describe('the links', () => {
  const p = postOfMap(Q, 'viewpoint', some(8))!
  it('the map\'s own link and its two pictures, and the link opens the same map', () => {
    expect(p).toMatchObject({ url: `https://agentscore-gilt.vercel.app/map?q=${Q}`, wide: `/map/og?q=${Q}`, tall: `/map/og?q=${Q}&size=tall`, file: 'map-viewpoint.png' })
    expect(askedOf(new URL(p.url).searchParams.get('q')!)).toEqual({ status: 'ask', q: Q })
    const list = postOfList(['npmjs.com/package/@scope/a', 'github.com/anthropics/skills?skill=pdf'])
    expect(parseList(new URL(list.url).searchParams.get('list'))).toMatchObject({ status: 'list', addresses: ['npmjs.com/package/@scope/a', 'github.com/anthropics/skills?skill=pdf'], left: 0 })
    expect(new URL(list.tall, 'https://x.y').searchParams.get('size')).toBe('tall')
  })
  it('X and Telegram get exactly the sentence and the link', () => {
    const text = 'a & b 100% #x\nnew line ’ é'
    const x = new URL(xPostHref(text, p.url))
    expect([x.origin + x.pathname, x.searchParams.get('text'), x.searchParams.get('url')]).toEqual(['https://x.com/intent/post', text, p.url])
    const t = telegramHref(text, p.url)
    expect(t).toMatch(/^https:\/\/t\.me\/share\/url\?url=https%3A%2F%2Fagentscore/)
    expect(t).not.toContain('+')
    expect([new URL(t).searchParams.get('text'), new URL(t).searchParams.get('url')]).toEqual([text, p.url])
  })
})

describe('the button', () => {
  const read = (f: string) => readFileSync(path.join(__dirname, '../../components', f), 'utf8')
  it('plain links only: no script, no frame, no picture and no request to anybody else\'s host', () => {
    const code = read('map/MapShare.tsx')
    expect(code).not.toMatch(/<script|<iframe|<img|next\/script|https?:\/\//)
    expect(code.match(/fetch\(/g)).toHaveLength(1)
    expect(code).toContain('fetch(post.tall)')
  })
  it('a pasted text\'s map has none, and nothing opens it but the person', () => {
    const page = read('map/MapPage.tsx')
    expect(page).toMatch(/if \(view !== 'yours' \|\| pasted\) return null/)
    expect(read('map/MapShare.tsx').match(/setOpen\(true\)/g), 'only when a sheet the person asked for did not open').toHaveLength(1)
  })
  it('six ways', () => expect(SHARE_WAYS).toEqual(['sheet', 'x', 'telegram', 'discord', 'link', 'picture']))
})
