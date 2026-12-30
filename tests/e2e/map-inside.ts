/**
 * The map opens from the inside (2026-12-30): every node opens in place, on a phone and on a computer. A tap is where
 * the thing stands, and after every tap what changed is whole on the screen and stays there (first-visitor.ts).
 * The person scrolls only to the picture, as a person does; what is asked of the server is counted at every step.
 */
import { expect, type Page } from '@playwright/test'
import { inSight } from './first-visitor'

const CAP = 30_000
type Picture = (step: string) => Promise<void>
export interface InsideWalk { name: string; run: (page: Page, picture: Picture) => Promise<void> }

type Spot = { id: string; x: number; y: number; r: number }
type Look = { settled: boolean; gliding: boolean; nodes: Spot[]; middles: Spot[]; back: Spot[]; ring: string | null; plus: { id: string } | null }
const CANVAS = '[data-testid="map-picture"] canvas'
const look = (page: Page) => page.evaluate((at) => (document.querySelector(at) as unknown as { mapLook(): Look }).mapLook(), CANVAS)
const settled = (page: Page) => expect.poll(async () => { const l = await look(page); return l.settled && !l.gliding }, { timeout: CAP, message: 'the picture has come to rest' }).toBe(true)

const OPENCLAW = 'github.com/openclaw/openclaw'
const SDK = 'npmjs.com/package/@modelcontextprotocol/sdk'
const HONO = 'npmjs.com/package/hono'
const ZOD = 'npmjs.com/package/zod'
const EXPRESS = 'npmjs.com/package/express'
const OURS = 'github.com/Kryptoremontier/agentscore'
const VIEWPOINT = 'github.com/omni6nt/viewpoint'

const reads = new WeakMap<Page, string[]>()
async function open(page: Page, url: string, state: string) {
  const asked: string[] = []
  reads.set(page, asked)
  page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname === '/api/map/address') asked.push(u.searchParams.get('q') ?? '') })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('map-page')).toHaveAttribute('data-state', state, { timeout: CAP })
  await settled(page)
}
const askedFor = (page: Page, address: string) => reads.get(page)!.filter((q) => q === address).length

/** Where a tool of the list, a middle or the old middle stands on the screen. The person moves the page only when it is out of sight or under a bar. */
async function tapIn(page: Page, id: string) {
  const at = async () => {
    const l = await look(page)
    const spot = [...l.nodes, ...l.middles, ...l.back].find((n) => n.id === id)
    if (!spot) throw new Error(`not drawn: ${id}`)
    const box = (await page.locator(CANVAS).boundingBox())!
    return { x: box.x + spot.x, y: box.y + spot.y }
  }
  const { y } = await at()
  const { width, height } = page.viewportSize()!
  if (y < 110 || y > height - 110) {
    await page.evaluate((by) => window.scrollBy({ top: by, behavior: 'instant' }), y - height / 2)
  }
  const to = await at()
  await (width < 1024 ? page.touchscreen.tap(to.x, to.y) : page.mouse.click(to.x, to.y))
}
const idOf = (page: Page, address: string) => page.locator(`[data-testid="map-row"][data-address="${address}"]`).first().getAttribute('data-id').then((id) => id!)

/** What a choice changes where the person looks: on a phone the question under the picture, on a wide screen the panel beside it. */
const askedInSight = (page: Page, what: string) => inSight(page.getByTestId(page.viewportSize()!.width < 1024 ? 'map-ask-question' : 'map-panel-name'), what)
/** First tap: the ring, the question and the panel, as before; the small "+" says it can be opened. */
async function choose(page: Page, address: string, name: string) {
  const id = await idOf(page, address)
  const before = page.url()
  if ((await look(page)).ring !== id) await tapIn(page, id)
  await expect.poll(async () => (await look(page)).ring).toBe(id)
  await expect(page.getByTestId('map-ask-question')).toHaveText(`Used ${name}? Did it work?`)
  await expect(page.getByTestId('map-panel')).toHaveAttribute('data-id', id)
  expect(page.url(), 'choosing opens nothing').toBe(before)
  await askedInSight(page, `the question about ${name}`)
  return id
}
/** What is open, in every place that says it; and the picture whole on the screen. */
async function opened(page: Page, id: string, way: readonly string[], query: string) {
  await expect(page).toHaveURL((u) => decodeURIComponent(u.search) === query, { timeout: CAP })
  await expect(page.getByTestId('map-heading')).toContainText(new RegExp(`^${way[way.length - 1].replace(/[/.]/g, '\\$&')} (runs on|and) `))
  await expect(page.getByTestId('map-way-step')).toHaveText(way.slice(0, -1))
  if (way.length > 1) await expect(page.getByTestId('map-way-open')).toHaveText(way[way.length - 1])
  else await expect(page.getByTestId('map-way')).toHaveCount(0)
  await settled(page)
  expect((await look(page)).middles[0].id, 'it stands in the middle').toBe(id)
  await inSight(page.locator(CANVAS), 'the picture')
  if (way.length > 1) await inSight(page.getByTestId('map-way'), 'the way to it')
  expect(await page.evaluate((w) => document.documentElement.scrollWidth - w, page.viewportSize()!.width), 'the page is no wider than the screen').toBeLessThanOrEqual(0)
}
const middle = async (page: Page) => (await look(page)).middles[0].id

/** openclaw → the MCP SDK → hono, which runs on nothing else → Back → forward → Escape. */
async function wayAndBack(page: Page, picture: Picture) {
  await open(page, `/map?q=${OPENCLAW}`, 'repo')
  const openclaw = await middle(page)
  await picture('openclaw')
  const sdk = await choose(page, SDK, '@modelcontextprotocol/sdk')
  expect((await look(page)).plus?.id, 'the chosen one carries the "+"').toBe(sdk)
  await picture('sdk-chosen')

  // Two fast taps while it is read: one question to the server.
  await tapIn(page, sdk)
  await tapIn(page, sdk).catch(() => {})
  const query = `?q=${SDK}&from=${OPENCLAW}`
  await opened(page, sdk, ['openclaw', '@modelcontextprotocol/sdk'], query)
  expect(askedFor(page, SDK), 'one read per opening').toBe(1)
  const l = await look(page)
  expect(l.back.map((b) => b.id), 'the old middle stays beside it').toEqual([openclaw])
  expect(l.nodes.length, 'sixteen at most').toBeLessThanOrEqual(16)
  await picture('sdk-open')

  // What it runs on is nothing: said, nothing opens, and the "+" is gone.
  const hono = await choose(page, HONO, 'hono')
  await tapIn(page, hono)
  await expect(page.getByTestId('map-open-said')).toHaveText('hono runs on nothing else.', { timeout: CAP })
  await inSight(page.getByTestId('map-open-said'), 'what hono runs on')
  expect((await look(page)).plus).toBeNull()
  expect(await middle(page), 'the picture stays').toBe(sdk)
  await tapIn(page, hono)
  expect(askedFor(page, HONO), 'known now: not asked again').toBe(1)
  await picture('hono')

  await page.goBack()
  await opened(page, openclaw, ['openclaw'], `?q=${OPENCLAW}`)
  expect((await look(page)).ring, 'the ring is on the one just left').toBe(sdk)
  await picture('back')
  await page.goForward()
  await opened(page, sdk, ['openclaw', '@modelcontextprotocol/sdk'], query)
  // Escape is one step back too.
  await page.keyboard.press('Escape')
  await opened(page, openclaw, ['openclaw'], `?q=${OPENCLAW}`)
  await picture('escape')
  // Nothing on the way was read twice.
  expect([askedFor(page, OPENCLAW) <= 2, askedFor(page, SDK), askedFor(page, HONO)]).toEqual([true, 1, 1])
}

/** Two steps deep and back by the browser: openclaw → the MCP SDK → express → Back → Back. Enter opens the chosen one. */
async function twoDeep(page: Page, picture: Picture) {
  await open(page, `/map?q=${OPENCLAW}`, 'repo')
  const openclaw = await middle(page)
  const sdk = await choose(page, SDK, '@modelcontextprotocol/sdk')
  await page.keyboard.press('Enter')
  await opened(page, sdk, ['openclaw', '@modelcontextprotocol/sdk'], `?q=${SDK}&from=${OPENCLAW}`)
  const express = await choose(page, EXPRESS, 'express')
  await tapIn(page, express)
  await opened(page, express, ['openclaw', '@modelcontextprotocol/sdk', 'express'], `?q=${EXPRESS}&from=${OPENCLAW},${SDK}`)
  await picture('express')
  // The address is one anybody can open.
  await page.goBack()
  await opened(page, sdk, ['openclaw', '@modelcontextprotocol/sdk'], `?q=${SDK}&from=${OPENCLAW}`)
  await picture('back')
  await page.goBack()
  await opened(page, openclaw, ['openclaw'], `?q=${OPENCLAW}`)
  await picture('back-again')
}

/** What two share: the first tap on a middle chooses it, the second opens it; the pair is the way back. */
async function fromAPair(page: Page, picture: Picture) {
  const query = `?q=${OURS}&with=${VIEWPOINT}`
  await open(page, `/map${query}`, 'share')
  const [ours, theirs] = (await look(page)).middles.map((m) => m.id)
  await tapIn(page, ours)
  await expect(page.getByTestId('map-ask-question')).toHaveText('Used agentscore? Did it work?')
  await expect(page.getByTestId('map-heading')).toContainText('share')
  await askedInSight(page, 'the question about agentscore')
  await picture('agentscore-chosen')
  await tapIn(page, ours)
  await opened(page, ours, ['agentscore and viewpoint', 'agentscore'], `?q=${OURS}`)
  expect((await look(page)).back.map((b) => b.id), 'the other one stays beside it').toEqual([theirs])
  await picture('agentscore-open')
  await page.getByTestId('map-way-step').first().click()
  await expect(page.getByTestId('map-heading')).toHaveText(/^agentscore and viewpoint share \d+ tools\.$/)
  await settled(page)
  await inSight(page.locator(CANVAS), 'the picture')
  await picture('pair-again')
}

/** The honest ends: a thing that runs on nothing, and a read that failed, with its retry. The picture stays as it was. */
async function ends(page: Page, picture: Picture) {
  await open(page, `/map?q=${SDK}`, 'package')
  const sdk = await middle(page)
  const zod = await choose(page, ZOD, 'zod')
  await tapIn(page, zod)
  await expect(page.getByTestId('map-open-said')).toHaveText('zod runs on nothing else.', { timeout: CAP })
  await inSight(page.getByTestId('map-open-said'), 'what zod runs on')
  await picture('zod')

  let down = true
  await page.route((u) => u.pathname === '/api/map/address' && u.searchParams.get('q') === EXPRESS, (route) => (down ? route.fulfill({ status: 500, json: { success: false } }) : route.fallback()))
  const express = await choose(page, EXPRESS, 'express')
  await tapIn(page, express)
  await expect(page.getByTestId('map-open-said')).toContainText('Couldn’t read what it runs on right now.', { timeout: CAP })
  await inSight(page.getByTestId('map-open-said'), 'that it was not read, with the retry')
  expect(await middle(page), 'the picture stays as it was').toBe(sdk)
  await picture('failed')
  down = false
  await page.getByTestId('map-open-retry').click()
  await opened(page, express, ['@modelcontextprotocol/sdk', 'express'], `?q=${EXPRESS}&from=${SDK}`)
  await picture('retried')
}

export const INSIDE: InsideWalk[] = [
  { name: 'inside-way', run: wayAndBack },
  { name: 'inside-two-deep', run: twoDeep },
  { name: 'inside-pair', run: fromAPair },
  { name: 'inside-ends', run: ends },
]
