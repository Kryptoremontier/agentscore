/** Etap 16, run 2: what two repos share. Compared over everything read; the picture has room for less. */
import { describe, expect, it } from 'vitest'
import { OWN_DOTS_MAX, SHARED_DRAWN_MAX, drawnShare, sameSide, sharedOf, sideOf } from '../map-share'
import { shareSceneOf } from '../map-scene-data'
import { mapImage } from '../map-image'
import { itemOfAddress } from '../item-address'
import { encodeCategory } from '../item-category'
import type { MapTool } from '../map-tools'
import type { MapAnswer } from '../map-address'
import { MAP_SHARE, mapShareHeading, mapShareMessage } from '../people-copy'
import { mapShareHref, mapShareImageHref } from '../map-links'

const tool = (address: string, people: MapTool['people'] = { for: 0, against: 0 }): MapTool => ({
  id: itemOfAddress(address).atomId, address, name: null, kind: 'tool', in: 'package', from: ['package.json'], listed: false, category: encodeCategory({ status: 'none' }), people, sides: null,
})
const npm = (name: string) => tool(`npmjs.com/package/${name}`)
const side = (address: string, tools: MapTool[]) => ({ center: tool(address), tools })

describe('what both run on', () => {
  const a = side('github.com/acme/one', [npm('viem'), npm('zod'), npm('react'), npm('only-a')])
  const b = side('github.com/acme/two', [npm('react'), npm('only-b'), npm('viem')])

  it('the shared ones in the first side\'s order, and each side\'s own', () => {
    const s = sharedOf(a, b)
    expect(s.shared.map((t) => t.address)).toEqual(['npmjs.com/package/viem', 'npmjs.com/package/react'])
    expect(s.a.map((t) => t.address)).toEqual(['npmjs.com/package/zod', 'npmjs.com/package/only-a'])
    expect(s.b.map((t) => t.address)).toEqual(['npmjs.com/package/only-b'])
  })
  it('one tool is one atom: another spelling of the same address is the same tool', () => {
    const upper = { ...npm('viem'), address: 'npmjs.com/package/VIEM' }
    expect(sharedOf(side('github.com/acme/one', [upper]), b).shared).toHaveLength(1)
    const sameAtom = { ...tool('github.com/Owner/Repo'), id: tool('github.com/owner/repo').id }
    expect(sharedOf(side('github.com/acme/one', [sameAtom]), side('github.com/acme/two', [tool('github.com/owner/repo')])).shared).toHaveLength(1)
  })
  it('nothing in common is nothing shared, and says so', () => {
    const s = sharedOf(side('github.com/acme/one', [npm('x')]), side('github.com/acme/two', [npm('y')]))
    expect(s.shared).toEqual([])
    expect(mapShareHeading('one', 'two', 0)).toBe('one and two share no tool that can be read.')
    expect(mapShareHeading('agentscore', 'Atlas', 14)).toBe('agentscore and Atlas share 14 tools.')
    expect(mapShareHeading('a', 'b', 1)).toBe('a and b share 1 tool.')
  })
  it('a side that the other runs on is not drawn twice', () => {
    const s = sharedOf(side('github.com/acme/one', [npm('viem')]), side('npmjs.com/package/x', [tool('github.com/acme/one'), npm('viem')]))
    expect(s.b).toEqual([])
    expect(s.shared).toHaveLength(1)
  })
  it('the same thing twice is said, never compared', () => {
    expect(sameSide(tool('github.com/acme/one'), { ...tool('github.com/acme/one'), address: 'github.com/Acme/One' })).toBe(true)
    expect(sameSide(tool('github.com/acme/one'), tool('github.com/acme/two'))).toBe(false)
  })
})

describe('everything read is compared; the picture has room for 18 and 12 a side', () => {
  const many = Array.from({ length: 40 }, (_, i) => npm(`shared-${i}`))
  const a = side('github.com/acme/one', [...many, ...Array.from({ length: 30 }, (_, i) => npm(`a-${i}`))])
  const b = side('github.com/acme/two', [...Array.from({ length: 25 }, (_, i) => npm(`b-${i}`)), ...many])
  const s = sharedOf(a, b)

  it('all 40 are shared', () => {
    expect(s.shared).toHaveLength(40)
    expect(s.a).toHaveLength(30)
    expect(s.b).toHaveLength(25)
  })
  it('18 are drawn with a name, 12 dots a side', () => {
    const d = drawnShare(s)
    expect([d.shared.length, d.a.length, d.b.length]).toEqual([SHARED_DRAWN_MAX, OWN_DOTS_MAX, OWN_DOTS_MAX])
    const scene = shareSceneOf(a.center, b.center, d)
    expect(scene.view).toBe('share')
    expect(scene.tools.filter((t) => !t.only)).toHaveLength(18)
    expect(scene.tools.filter((t) => t.only === 'a')).toHaveLength(12)
    expect(scene.other?.name).toBe('two')
    // The link preview draws the same scene: both names, and no name for a dot.
    const image = mapImage(scene, 640)
    expect(image.names.filter((n) => n.strong).map((n) => n.text).join('')).toContain('one')
    expect(image.svg).not.toMatch(/<script|href=|<image|<text/)
  })
})

describe('which answers can be a side', () => {
  const center = tool('github.com/acme/one')
  it('a repo and a package can; a repo with none of the files is a side with no tools', () => {
    expect(sideOf({ status: 'repo', center, tools: [npm('x')], found: {} as never })?.tools).toHaveLength(1)
    expect(sideOf({ status: 'package', center, tools: [], host: 'npm', address: 'npmjs.com/package/x', packages: { names: 0, tools: 0 } })?.tools).toEqual([])
    expect(sideOf({ status: 'no-files', repo: 'acme/one', center })?.tools).toEqual([])
  })
  it('a server, a person, a failed read and a thing that is not there cannot', () => {
    const no: MapAnswer[] = [{ status: 'alone', repo: null, center }, { status: 'person', wallet: '0x1', name: null }, { status: 'unread', host: 'github' }, { status: 'missing', host: 'github', address: 'github.com/a/b' }, { status: 'slow' }, { status: 'nothing' }]
    for (const answer of no) expect(sideOf(answer), answer.status).toBeNull()
    expect(sideOf({ status: 'busy' })).toBeNull()
    expect(sideOf(null)).toBeNull()
  })
})

describe('the message for the other side', () => {
  const names = ['viem', 'wagmi', 'next', 'zod', 'react', 'clsx', 'recharts']
  it('both names, the number, the first five tools, one question', () => {
    expect(mapShareMessage('agentscore', 'Atlas', names)).toBe('agentscore and Atlas run on the same 7 tools: viem, wagmi, next, zod, react and 2 more. Which of them worked for you, and for what?')
    expect(mapShareMessage('a', 'b', ['viem'])).toBe('a and b run on the same tool: viem. Did it work for you, and for what?')
    expect(mapShareMessage('a', 'b', names.slice(0, 5))).toBe('a and b run on the same 5 tools: viem, wagmi, next, zod, react. Which of them worked for you, and for what?')
  })
  it('claims nothing about the other project', () => {
    const text = [mapShareMessage('agentscore', 'Atlas', names), ...Object.values(MAP_SHARE)].join(' ')
    expect(text).not.toMatch(/uses? (us|agentscore)|agree|partner|endorse|recommend|trusted by|verified|approved/i)
    expect(text.match(/\?/g)?.length).toBeGreaterThanOrEqual(1)
    expect(mapShareMessage('a', 'b', names).match(/\?/g)).toHaveLength(1)
  })
})

describe('the link', () => {
  it('both addresses, readable, and its own preview', () => {
    expect(mapShareHref('github.com/Kryptoremontier/agentscore', 'github.com/intuition-box/Atlas')).toBe('/map?q=github.com/Kryptoremontier/agentscore&with=github.com/intuition-box/Atlas')
    expect(mapShareImageHref('github.com/a/b', 'npmjs.com/package/@x/y')).toBe('/map/og?q=github.com/a/b&with=npmjs.com/package/%40x/y')
  })
})
