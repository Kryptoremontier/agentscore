/**
 * The map's shots (Etap 16): every answer /map has, from real addresses. GitHub's list of a repo's
 * files is recorded (github-trees.json, the sandbox cannot reach its API); the files themselves, npm,
 * PyPI and the people are read live. The last ones act: a tool is tapped where it stands in the
 * picture, a statement is composed and its dialog opened (nothing signed), and a config full of fake
 * secrets is pasted while every request the page makes is kept and searched for them.
 */
import { expect, type Locator, type Page } from '@playwright/test'
import { installMockWallet } from './mock-wallet'
import { onlySideWordsAreGreenOrRed } from './side-colours'
import { DRAWN_MAX, DRAWN_NARROW, SHARED_NARROW } from '../../src/lib/map-tools'
import { readable } from './readable'
import { hostsAsked, onlyOurHosts } from './outside-hosts'
import { parseItemAddress } from '../../src/lib/item-address'
import { toolAtomUri } from '../../src/lib/item-address'
import { LIST_MAX, listHref } from '../../src/lib/map-list'
import { SHARED_DRAWN_MAX } from '../../src/lib/map-share'
import { mapShareHref } from '../../src/lib/map-links'
import { distanceTo } from '../../src/lib/map-lines'
import { SVG_CACHE, SVG_CACHE_NEUTRAL } from '../../src/lib/map-svg'

/** What a phone's share sheet was handed, by a stand-in for the sheet: a test browser has none. */
type Handed = { text?: string; url?: string; files: Array<{ name: string; type: string; size: number }> }
declare global { interface Window { __handed?: Handed[] } }
interface MapShot {
  name: string
  url: string
  prepare?: (page: Page) => Promise<void>
  target?: (page: Page) => Promise<Locator>
  firstScreen?: boolean
  check?: (page: Page, project: string) => Promise<void>
}
const CAP = 20_000
const map = (q?: string) => (q ? `/map?q=${encodeURIComponent(q).replace(/%2F/g, '/')}` : '/map')

type Look = { running: boolean; frames: number; settled: boolean; nodes: Array<{ id: string; x: number; y: number; r: number }>; picked: { id: string; lines: string[]; x0: number; y0: number; x1: number; y1: number } | null; ring: string | null; names: Array<{ id: string; x0: number; y0: number; x1: number; y1: number }>; lines: Array<{ id: string; side: 'a' | 'b'; clear: boolean; points: Array<{ x: number; y: number }> }>; pairs: Array<readonly [string, string]> }
const look = (page: Page) => page.evaluate(() => (document.querySelector('[data-testid="map-picture"] canvas') as unknown as { mapLook(): Look }).mapLook())

/** The answer has arrived, and nothing in the picture is still on its way. */
async function ready(page: Page, state: string) {
  await expect(page.getByTestId('map-page')).toHaveAttribute('data-state', state, { timeout: CAP })
  if (await page.getByTestId('map-picture').count()) await expect.poll(async () => (await look(page)).settled, { timeout: CAP }).toBe(true)
}
const on = (state: string) => (page: Page) => ready(page, state)

/** True of every state: the page is no wider than the screen, one heading, no colour of a side where no side is meant. */
async function sound(page: Page) {
  expect(await page.evaluate((w) => document.documentElement.scrollWidth - w, page.viewportSize()!.width), 'the page is wider than the screen').toBeLessThanOrEqual(0)
  await expect(page.locator('h1')).toHaveCount(1)
  await onlySideWordsAreGreenOrRed(page)
}

const phone = (page: Page) => page.viewportSize()!.width < 1024
const narrow = (page: Page) => page.viewportSize()!.width < 640
/** The finding: the heading, and the line under it that says who has spoken (Etap 18). */
const finding = async (page: Page) => `${await page.getByTestId('map-heading').textContent()} ${await page.locator('[data-page-purpose]').textContent()}`
const finds = (page: Page, words: RegExp) => expect.poll(() => finding(page), { timeout: CAP }).toMatch(words)
/** Everything under the picture stands in rows: opened here, as a person opens them, so that what they say can be read. */
async function openRows(page: Page) {
  const rows = page.locator('[data-testid="map-page"] > [data-testid="card-rows"] > details')
  for (const row of await rows.all()) if (!(await row.evaluate((el) => (el as HTMLDetailsElement).open))) await row.locator('summary').first().click()
}
/** The first screen answers one question (Etap 18): the finding, the field, the picture and the question, with both answers, and nothing opened. */
async function firstScreenAnswers(page: Page, name: string) {
  expect(await page.locator('[data-testid="map-page"] > [data-testid="card-rows"] > details[open]').count(), 'no row is open by itself').toBe(0)
  await readable(page, name)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  const bottom = narrow(page) ? (await page.locator('nav.fixed').last().boundingBox())!.y : page.viewportSize()!.height
  for (const id of ['map-heading', 'map-form', 'map-picture', 'map-ask-question', ...(narrow(page) ? ['map-ask-trust', 'map-ask-against'] : [])]) {
    const box = (await page.getByTestId(id).first().boundingBox())!
    expect(box.y >= 0 && box.y + box.height <= bottom, `${id} is whole on the first screen (${Math.round(box.y + box.height)} of ${Math.round(bottom)})`).toBe(true)
  }
  // The legend is one line, and has only what is in this picture.
  const legend = page.getByTestId('map-legend')
  const tops = await legend.locator('li').evaluateAll((all) => [...new Set(all.map((li) => Math.round(li.getBoundingClientRect().top)))])
  expect(tops, 'the legend is one line').toHaveLength(1)
}
/** No line of "Yours" runs through a name that is not its own end's, or behind another tool. */
async function linesKeepClear(page: Page) {
  const { lines, names, nodes, pairs } = await look(page)
  expect(lines.length, 'the picture has lines').toBeGreaterThan(0)
  for (const l of lines) for (const n of names) {
    if (n.id === l.id || n.id === 'middle') continue
    const through = l.points.some((p) => p.x > n.x0 && p.x < n.x1 && p.y > n.y0 && p.y < n.y1)
    expect(l.clear && through, `the line to ${l.id} runs through the name of ${n.id}`).toBe(false)
  }
  // The short line of a family crosses no name but its own two ends'.
  for (const [from, to] of pairs) {
    const [a, b] = [from, to].map((id) => nodes.find((n) => n.id === id)!)
    for (const n of names) if (n.id !== from && n.id !== to) for (let i = 0; i <= 20; i++) {
      const [x, y] = [a.x + ((b.x - a.x) * i) / 20, a.y + ((b.y - a.y) * i) / 20]
      expect(x > n.x0 + 2 && x < n.x1 - 2 && y > n.y0 + 2 && y < n.y1 - 2, `the family line ${from} ${to} runs through the name of ${n.id}`).toBe(false)
    }
  }
  for (const [i, a] of names.entries()) for (const b of names.slice(i + 1)) expect(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1, `the names of ${a.id} and ${b.id} cover each other`).toBe(false)
}
/** Under the picture, over its legend: one question, about the tool with the ring, which is the panel's too. Answers that tool's address. */
async function asks(page: Page) {
  const ask = page.getByTestId('map-ask')
  const y = async (l: Locator) => (await l.boundingBox())!.y
  expect(await y(ask), 'it is under the picture').toBeGreaterThan(await y(page.locator('[data-testid="map-picture"] canvas')))
  expect(await y(ask), 'it is over the legend').toBeLessThan(await y(page.getByTestId('map-legend')))
  await expect(page.getByText(/^Say it for /)).toHaveCount(0)
  if (!(await ask.getByTestId('map-ask-question').count())) {
    await expect(ask).toHaveText('Tap a tool you’ve used.')
    return null
  }
  const panel = page.getByTestId('map-panel')
  const name = await panel.getByTestId('map-panel-name').innerText()
  await expect(ask.getByTestId('map-ask-question')).toHaveText(`Used ${name}? Did it work?`)
  await expect(ask).toContainText(/[Oo]r tap another tool\./)
  await expect(ask.getByTestId('map-ask-trust')).toHaveText('Trust: it worked')
  await expect(ask.getByTestId('map-ask-against')).toHaveText('Against: it didn’t')
  const address = (await ask.getAttribute('data-address'))!
  await expect(panel).toHaveAttribute('data-address', address)
  expect((await look(page)).ring, 'the ring').toBe(await panel.getAttribute('data-id'))
  return address
}
/** Every drawn tool in turn: after a tap the ring, the question and the panel name the same one, and no side is chosen. */
async function everyTapAsks(page: Page) {
  const ids = (await look(page)).nodes.map((n) => n.id)
  const asked = new Set<string>()
  for (const id of ids) {
    const canvas = page.locator('[data-testid="map-picture"] canvas')
    await canvas.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    // Where it stands now: a tap makes room for the picked name, and the page may have moved.
    const node = (await look(page)).nodes.find((n) => n.id === id)!
    // A tap on the tool that has the ring already opens it (map-inside.ts): the first one put forward is not tapped again.
    if ((await look(page)).ring !== id) await canvas.click({ position: { x: node.x, y: node.y } })
    await expect(page.getByTestId('map-panel')).toHaveAttribute('data-id', id)
    await expect.poll(async () => (await look(page)).ring).toBe(id)
    asked.add((await asks(page))!)
    await expect(page.getByTestId('map-ask-trust')).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByTestId('map-ask-question')).toBeInViewport({ ratio: 1 })
  }
  expect(asked.size, 'each tap asks about its own tool').toBe(ids.length)
}
const tapNamed = async (page: Page, address: string) => {
  const id = await page.locator(`[data-testid="map-row"][data-address="${address}"]`).evaluate((el) => (el as HTMLElement).dataset.id ?? '').catch(() => '')
  const node = (await look(page)).nodes.find((n) => n.id === id)
  if (!node) throw new Error(`not drawn: ${address}`)
  if ((await look(page)).ring !== id) await page.locator('[data-testid="map-picture"] canvas').click({ position: { x: node.x, y: node.y } })
  await expect(page.getByTestId('map-ask')).toHaveAttribute('data-address', address)
  await page.waitForTimeout(900)
}
/** Trust (or Against) under the picture: that side in the panel, "For what?" in sight, no context chosen, one number counted. */
async function answerUnderPicture(page: Page, side: 'trust' | 'against') {
  const address = await page.getByTestId('map-ask').getAttribute('data-address')
  const told: string[] = []
  page.on('request', (r) => { if (r.url().endsWith('/api/map/said')) told.push(r.postData() ?? '') })
  await page.getByTestId(`map-ask-${side}`).click()
  await expect(page.getByTestId('map-panel')).toHaveAttribute('data-address', address!)
  await expect(page.getByTestId('map-context')).toHaveValue('')
  await expect(page.getByTestId('registry-says').first()).toBeAttached({ timeout: CAP })
  await page.waitForTimeout(1_200)
  expect(told.sort(), 'numbers are counted, not which tool').toEqual(['{"from":"button"}', '{"from":"map"}'])
}
async function sideIsPicked(page: Page, side: 'trust' | 'against') {
  const other = side === 'trust' ? 'against' : 'trust'
  await expect(page.locator('label', { has: page.getByTestId('map-context') })).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('map-context')).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('map-context')).toHaveValue('')
  for (const where of ['map-ask', 'map-say']) {
    await expect(page.getByTestId(`${where}-${side}`)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId(`${where}-${other}`)).toHaveAttribute('aria-pressed', 'false')
  }
  await expect(page.getByTestId('attest-cta'), 'nothing to sign before a context is chosen').toHaveCount(0)
  // On a phone the panel shows the side chosen and a way to change it; it does not ask again.
  const change = page.getByTestId('map-say-change')
  if (!phone(page)) { await expect(change).toBeHidden(); return }
  await expect(page.getByTestId('map-say-' + other)).toBeHidden()
  await expect(page.getByText('Used it? Say if it worked.')).toBeHidden()
  await change.click()
  await expect(page.getByTestId(`map-ask-${other}`)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId(`map-say-${side}`)).toBeHidden()
}
/** No line of "What we share" passes behind a tool it does not go to: no closer than that tool's radius. */
async function linesGoRound(page: Page) {
  const { nodes, lines } = await look(page)
  expect(lines.length).toBeGreaterThan(nodes.length - 2)
  for (const l of lines) for (const n of nodes) {
    const end = n.id === l.id || Math.hypot(n.x - l.points[0].x, n.y - l.points[0].y) < 1
    if (end) continue
    const near = Math.min(...l.points.slice(1).map((p, i) => distanceTo(n, l.points[i], p)))
    expect(near, `the line from ${l.side} to ${l.id} and ${n.id}`).toBeGreaterThanOrEqual(n.r)
  }
}

/** `tools`: how many the heading, the picture and the list must agree on; null = the number moves with the repo, only the agreement is checked. */
const drawn = (heading: RegExp, more?: (page: Page, project: string) => Promise<void>) => async (page: Page, project: string) => {
  await sound(page)
  await finds(page, heading)
  await openRows(page)
  // What the main folder names, and what only the apps, packages or services add: the picture and the list have both.
  const [, main, added] = /(\d+) tools?\.(?: Its [A-Za-z0-9 ,./_-]+ add (\d+) more\.)?/.exec(await finding(page)) ?? []
  const n = Number(main) + Number(added ?? 0)
  // Several packages of one npm scope take one place in the picture (run 1d), so it can have fewer than the list.
  const inPicture = Number(await page.getByTestId('map-picture').getAttribute('data-drawn'))
  const most = narrow(page) ? DRAWN_NARROW : DRAWN_MAX
  expect(inPicture > 0 && inPicture <= Math.min(n, most), `${inPicture} of ${n} drawn`).toBe(true)
  if (inPicture < n) await expect(page.getByTestId('map-source')).toContainText(`${inPicture} ${inPicture === 1 ? 'is' : 'are'} in the picture`)
  if (n > inPicture) await page.getByTestId('map-show-all').click()
  await expect(page.getByTestId('map-row')).toHaveCount(n)
  // Etap 17: a repo's number is never bare. The line under the headline says what was read and what was not.
  if ((await page.getByTestId('map-page').getAttribute('data-state')) === 'repo') {
    await expect(page.getByTestId('map-read-line')).toHaveText(/^Read: its main folder.*Dev dependencies and optional extras are not counted\.$/)
  }
  await asks(page)
  if ((await page.getByTestId('map-page').getAttribute('data-view')) === 'yours') await linesKeepClear(page)
  await more?.(page, project)
}
/**
 * The first outside person's map (2026-12-30): what goes together by npm's word stands side by side with
 * nobody between, the panel says so, and the legend has a line for it. Read live from npm.
 */
async function familiesStandTogether(page: Page) {
  const npm = (name: string) => `npmjs.com/package/${name}`
  const idOf = (name: string) => page.locator(`[data-testid="map-row"][data-address="${npm(name)}"]`).evaluate((el) => (el as HTMLElement).dataset.id ?? '')
  const { nodes } = await look(page)
  let pairs = 0
  for (const [a, b] of [['react-chartjs-2', 'chart.js'], ['graphql-request', 'graphql'], ['wagmi', '@wagmi/connectors']]) {
    const [m, n] = await Promise.all([a, b].map(async (name) => { const id = await idOf(name); return nodes.find((x) => x.id === id)! }))
    // A phone's picture has nine tools (Etap 18): a pair whose second one is only in the list has no line there.
    if (narrow(page) && !(m && n)) continue
    pairs++
    expect(m && n, `${a} and ${b} are drawn`).toBeTruthy()
    for (const o of nodes) if (o !== m && o !== n) expect(distanceTo(o, m, n), `nobody between ${a} and ${b}`).toBeGreaterThan(o.r)
  }
  expect(pairs, 'pairs in the picture').toBeGreaterThan(0)
  await expect(page.getByTestId('map-legend').locator('[data-sign="family"]')).toHaveText('Go together')
  await expect(page.getByTestId('map-legend-words').locator('[data-sign="family"]')).toHaveText('A short line, side by side: they go together, by what npm says.')
  await tapNamed(page, npm('react-chartjs-2'))
  await expect(page.getByTestId('map-panel')).toContainText('Goes with chart.js (npm).')
  if (narrow(page)) return // viem, named by many, is only in the phone's list
  await tapNamed(page, npm('viem'))
  await expect(page.getByTestId('map-panel')).not.toContainText('Goes with')
}
/** What OpenClaw's picture must show (the owner's list, run 1d): its SDKs, MCP and browser tools, not its log library. */
export const OPENCLAW_PARTS = ['openai', '@anthropic-ai/sdk', '@google/genai', '@modelcontextprotocol/sdk', 'playwright-core', 'chrome-devtools-mcp']
async function drawsItsOwnParts(page: Page) {
  const rows = await page.getByTestId('map-row').evaluateAll((els) => els.slice(0, 12).map((el) => el.getAttribute('data-address') ?? ''))
  for (const name of OPENCLAW_PARTS) expect(rows.some((a) => a.endsWith(`/${name}`)), `${name} is among the first`).toBe(true)
}

// ── The same picture on the home page (run 1d) ───────────────────────────────

/** The moving picture has taken the still one's place, and nothing in it is on its way. */
export async function homeMapReady(page: Page) {
  const home = page.getByTestId('home-map')
  await expect(home, 'the three examples were read when the page was made').toHaveAttribute('data-status', 'read', { timeout: CAP })
  await expect(home).toHaveAttribute('data-moving', 'true', { timeout: CAP })
  await expect.poll(async () => (await look(page)).settled, { timeout: CAP }).toBe(true)
}

/**
 * The words are the server's own and the number is in them; a chip changes the map and moves nothing
 * else; the page asks nobody about the three; the picture rests off screen; a tap on a tool opens it.
 */
export async function homeMapActs(page: Page, project: string) {
  const html = await (await page.request.get('/')).text()
  const [, count] = /OpenClaw runs on <span[^>]*>(\d+) tools<\/span>\./.exec(html) ?? []
  expect(Number(count), 'the number is in the server’s HTML').toBeGreaterThan(0)
  expect(html).toContain('data-testid="home-map-still-phone"')
  await expect(page.getByTestId('home-map-runs')).toHaveText(`OpenClaw runs on ${count} tools.`)
  await expect(page.getByTestId('home-map-said')).toHaveText(/^(Nobody has said if they work\.|People have spoken about \d+ of them\.)$/)
  const drawnIds = (await look(page)).nodes.map((n) => n.id)
  for (const name of OPENCLAW_PARTS) expect(drawnIds.some((id) => id.endsWith(`/${name}`)), `${name} is drawn`).toBe(true)

  const asked: string[] = []
  page.on('request', (r) => { if (/api\.github|raw\.githubusercontent|npmjs\.org|pypi\.org|\/api\/map/.test(r.url())) asked.push(r.url()) })
  const below = () => page.getByTestId('story-config').evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY))
  const before = await below()
  for (const [name, runs] of [['Hermes Agent', /^Hermes Agent runs on \d+ tools\.$/], ['Claude Code Action', /^Claude Code Action runs on \d+ tools\.$/], ['OpenClaw', /^OpenClaw runs on \d+ tools\.$/]] as const) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByTestId('home-map-runs')).toHaveText(runs)
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true')
    expect(await below(), `${name}: nothing on the page moved`).toBe(before)
  }
  await expect.poll(async () => (await look(page)).settled, { timeout: CAP }).toBe(true)
  await restsOffScreen(page)
  expect(asked, 'a visitor asks nobody about the three').toEqual([])

  const canvas = page.locator('[data-testid="home-map-picture"] canvas')
  const node = (await look(page)).nodes.find((n) => n.id.endsWith('/playwright-core'))!
  await canvas.evaluate((el, y) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + y - 300, behavior: 'instant' }), node.y)
  const box = (await canvas.boundingBox())!
  if (project === 'mobile') await page.touchscreen.tap(box.x + node.x, box.y + node.y)
  else await page.mouse.click(box.x + node.x, box.y + node.y)
  await expect(page).toHaveURL(/\/map\?q=github\.com\/openclaw\/openclaw&tool=npmjs\.com\/package\/playwright-core$/, { timeout: CAP })
  await expect(page.getByTestId('map-panel'), 'the tool that was tapped is open').toContainText('playwright-core', { timeout: CAP })
}

/** Reduced motion: nothing is loaded over the still picture, and every tool in it is a link. */
export async function homeMapStill(page: Page) {
  await expect(page.getByTestId('home-map')).toHaveAttribute('data-moving', 'false')
  await expect(page.locator('[data-testid="home-map-picture"] canvas')).toHaveCount(0)
  const still = page.locator('[data-testid^="home-map-still-"]').filter({ visible: true })
  await expect(still).toHaveCount(1)
  expect(await still.locator('a').count()).toBe(DRAWN_MAX + 1)
  await expect(still.locator('a').nth(1)).toHaveAttribute('href', /^\/map\?q=github\.com\/openclaw\/openclaw&tool=/)
}

const says = (words: RegExp, more?: (page: Page) => Promise<void>) => async (page: Page) => {
  await sound(page)
  await expect(page.getByTestId('map-said')).toContainText(words)
  await openRows(page)
  await more?.(page)
}

/** Tap the n-th tool where it stands in the picture; the panel follows. */
async function tapTool(page: Page, project: string, n: number) {
  const canvas = page.locator('[data-testid="map-picture"] canvas')
  await canvas.scrollIntoViewIfNeeded()
  const box = (await canvas.boundingBox())!
  const node = (await look(page)).nodes[n]
  const [x, y] = [box.x + node.x, box.y + node.y]
  // One that has the ring already is chosen: another tap would open it.
  if ((await look(page)).ring !== node.id) await (project === 'mobile' ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
  await expect(page.getByTestId('map-panel')).toHaveAttribute('data-id', node.id)
}

const figmaItem = parseItemAddress('github.com/figma/mcp-server-guide')
const FIGMA = figmaItem.status === 'item' ? figmaItem.item.atomId : ''
/** The one tool on the list whose name used to be cut by the picture's bottom edge (the first outside tester, 2026-12-29), tapped where it stands. */
async function pickFigma(page: Page) {
  const { nodes } = await look(page)
  const at = nodes.findIndex((n) => n.id === FIGMA)
  expect(at, 'it is in the picture').toBeGreaterThanOrEqual(0)
  // It stands at the lower edge: brought clear of the phone's bottom bar before the tap, and the whole picture after it.
  const top = (y: number) => page.locator('[data-testid="map-picture"] canvas').evaluate((el, to) => {
    window.scrollBy({ top: el.getBoundingClientRect().top - to, behavior: 'instant' })
    return Math.round(el.getBoundingClientRect().top - to)
  }, y)
  await top(400 - nodes[at].y)
  await tapTool(page, page.viewportSize()!.width < 500 ? 'mobile' : 'desktop', at)
  await expect.poll(async () => (await look(page)).picked?.id, { timeout: CAP }).toBe(FIGMA)
  // The page's own smooth scroll to the panel goes on for a while: asked until the picture stays where it was put.
  await page.waitForTimeout(800)
  await expect.poll(async () => { await top(72); await page.waitForTimeout(250); return Math.abs(await top(72)) <= 1 }, { timeout: CAP, message: 'the picture stands under the header' }).toBe(true)
}
/** The picked name, in the page's own type, is whole and inside the picture. */
async function pickedIsWhole(page: Page, what: string) {
  const { picked } = await look(page)
  const size = await page.locator('[data-testid="map-picture"] canvas').evaluate((el) => ({ w: el.clientWidth, h: el.clientHeight }))
  expect(picked, `${what}: its name is written`).not.toBeNull()
  expect(picked!.x0 >= 0 && picked!.y0 >= 0 && picked!.x1 <= size.w && picked!.y1 <= size.h, `${what}: ${JSON.stringify(picked)} in ${size.w} x ${size.h}`).toBe(true)
  return picked!
}

/** It draws while it is seen and not after it is scrolled away. */
async function restsOffScreen(page: Page) {
  expect((await look(page)).running, 'on screen it is alive').toBe(true)
  // Since Etap 18 a page can be too short to leave its picture behind on a wide screen: room is lent under it for the check.
  await page.evaluate(() => { document.body.style.paddingBottom = '100vh'; window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }) })
  await expect.poll(async () => (await look(page)).running).toBe(false)
  await page.evaluate(() => { document.body.style.paddingBottom = ''; window.scrollTo({ top: 0, behavior: 'instant' }) })
}

// ── The pasted config: fake secrets everywhere a real one keeps them ──────────
const SECRETS = {
  key: 'sk-live-FAKEshotsSECRET1', header: 'Bearer-FAKEshotsSECRET2', path: 'FAKEshotsSECRET3path', query: 'FAKEshotsSECRET4query', pass: 'FAKEshotsSECRET5pass',
  arg: 'FAKEshotsSECRET6arg', folder: '/Users/me/FAKEshotsSECRET7', env: 'FAKESHOTSSECRET8_ENV', server: 'FAKEshotsSECRET9server', shell: 'FAKEshotsSECRET10name',
}
/** Two names that look private (Etap 17): the first is unticked before anything is sent, the second is left ticked. */
const UNTICKED = 'npmjs.com/package/@example-corp-private/secret-tool'
const TICKED_UNLISTED = 'npmjs.com/package/@other-private/thing'
const CONFIG = JSON.stringify({ mcpServers: {
  [SECRETS.server]: { command: 'npx', args: ['-y', '@playwright/mcp@latest', '--token', SECRETS.arg], env: { [SECRETS.env]: SECRETS.key } },
  hosted: { type: 'http', url: `https://mcp.context7.com/${SECRETS.path}/mcp?key=${SECRETS.query}`, headers: { Authorization: SECRETS.header } },
  other: { url: `https://me:${SECRETS.pass}@mcp.deepwiki.com/mcp` },
  files: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', SECRETS.folder] },
  mine: { command: `${SECRETS.folder}/bin/server`, args: [SECRETS.arg] },
  inHouse: { command: 'npx', args: ['-y', '@example-corp-private/secret-tool', '--token', SECRETS.arg] },
  inHouseToo: { command: 'npx', args: ['-y', '@other-private/thing'] },
  // Not read in full (Etap 20 A2): said by its name, on this screen only.
  [SECRETS.shell]: { command: 'bash', args: ['-c', `npx -y viem ${SECRETS.arg}`] },
} }, null, 2)

/** Everything the page sends, says and keeps, from before the text is in the box. */
const sent = new WeakMap<Page, string[]>()
function keep(page: Page): string[] {
  const out: string[] = []
  sent.set(page, out)
  page.on('request', (r) => { out.push(`${r.method()} ${r.url()} ${JSON.stringify(r.headers())} ${r.postData() ?? ''}`) })
  page.on('console', (m) => { out.push(`console ${m.text()}`) })
  return out
}
const paste = (page: Page) => page.getByTestId('map-paste')
async function openPaste(page: Page) {
  const row = page.getByTestId('map-paste-row')
  if (!(await row.evaluate((el) => (el as HTMLDetailsElement).open))) await page.getByTestId('map-paste-row-open').click()
}
/** The box as it stands before anything is typed: what it promises is what it does. */
async function pasteBoxPromise(page: Page) {
  await expect(paste(page)).toHaveAttribute('data-step', 'empty')
  await expect(page.getByTestId('map-paste-privacy')).toContainText('Only the addresses you see ticked here leave the page.')
  await expect(page.getByTestId('map-paste-read')).toBeDisabled()
}
/** Step 1: read here. The box is cleared, the addresses are listed with a tick each, and nothing is sent. */
async function pasteRead(page: Page) {
  const out = keep(page)
  await openPaste(page)
  await page.getByLabel('Your config').fill(CONFIG)
  const before = out.length
  await page.getByTestId('map-paste-read').click()
  await expect(paste(page)).toHaveAttribute('data-step', 'found')
  await expect(page.getByLabel('Your config')).toHaveCount(0)
  // One private name is unticked here; it must be in nothing the page ever sends.
  await page.locator(`[data-testid="map-paste-tick"][data-address="${UNTICKED}"]`).uncheck()
  await page.waitForTimeout(1_500)
  nothingSentYet.set(page, out.slice(before))
}
const nothingSentYet = new WeakMap<Page, string[]>()
async function pasteTicks(page: Page) {
  await expect(page.getByTestId('map-paste-tick')).toHaveCount(6)
  await expect(page.getByTestId('map-paste-count')).toHaveText(/^6 addresses found in your text\./)
  await expect(page.locator(`[data-testid="map-paste-tick"][data-address="${UNTICKED}"]`)).not.toBeChecked()
  await expect(page.locator(`[data-testid="map-paste-tick"][data-address="${TICKED_UNLISTED}"]`)).toBeChecked()
  await expect(page.getByTestId('map-paste-promise')).toHaveText('Only the addresses you see ticked here leave the page.')
  await expect(page.getByTestId('map-paste-look')).toHaveText('Look these up')
  // Where the ticked ones go is said before the button (run B): to us, and on to the registries.
  await expect(page.getByTestId('map-paste-where')).toHaveText('They go to AgentScore, which reads who spoke about them. It asks npm, PyPI, GitHub and OSV about each.')
  // No request before the click: nothing to our own API, and no address or secret in anything that did go out.
  const since = nothingSentYet.get(page)!
  expect(since.filter((r) => /\/api\//.test(r)), 'a request to our API before "Look these up"').toEqual([])
  for (const r of since) for (const word of ['playwright-mcp', 'example-corp', 'other-private', 'context7', 'deepwiki', 'FAKEshots']) expect(r.includes(word), `"${word}" left the page before "Look these up": ${r.slice(0, 160)}`).toBe(false)
  await expect(page).toHaveURL(/\/map$/)
  expect(await page.evaluate(() => JSON.stringify([document.cookie, { ...localStorage }, { ...sessionStorage }])), 'kept in the browser').not.toMatch(/example-corp|other-private|FAKEshots/)
}
/** Step 2: the ticked addresses are looked up, and only those. */
async function pasteLookUp(page: Page) {
  await pasteRead(page)
  await page.getByTestId('map-paste-look').click()
  await ready(page, 'pasted')
}
async function pastedStaysHere(page: Page) {
  await drawn(/^Your agent runs \d+ tools\./)(page, '')
  await expect(page.getByTestId('map-share'), 'a pasted text’s map stays on the person’s screen').toHaveCount(0)
  await expect(page.getByTestId('map-paste-left')).toHaveText('1 address you unticked was not sent, and is not drawn.')
  await expect(page.getByTestId('not-read-entry')).toHaveText(`${SECRETS.shell}: This runs something we could not read. Not checked.`)
  await expect(page.getByTestId('not-read-own')).toHaveText('1 server runs from your own computer. Not checked.')
  // Run B (lib/paste-rule.ts): a ticked address is sent to us, and we ask its registry about it, as the sentence
  // beside the ticks said. So its row no longer reads "Not looked up in a registry" (run A's rule, one switch away).
  await expect(page.locator(`[data-testid="map-row"][data-address="${TICKED_UNLISTED}"]`)).toBeVisible()
  await expect(page.locator(`[data-testid="map-row"][data-address="${TICKED_UNLISTED}"]`)).not.toContainText('Not looked up in a registry')
  await expect(page.locator(`[data-testid="map-row"][data-address="${UNTICKED}"]`)).toHaveCount(0)
  // Say something about one, too: its lookup is a request like any other.
  await page.getByTestId(phone(page) ? 'map-ask-trust' : 'map-say-trust').click()
  await page.getByTestId('map-context').selectOption({ index: 1 })
  await page.getByTestId('attest-cta').waitFor({ timeout: CAP })
  const kept = await page.evaluate(() => JSON.stringify([location.href, document.cookie, { ...localStorage }, { ...sessionStorage }, document.title]))
  const all = sent.get(page)!
  const everything = [...all, kept].join('\n')
  expect(everything, 'the tools were asked about').toContain('github.com/microsoft/playwright-mcp')
  for (const [what, secret] of Object.entries(SECRETS)) expect(everything.includes(secret), `the pasted ${what} left the box`).toBe(false)
  expect(everything).not.toContain('FAKEshots')
  // The unticked address is in no request, in no storage and not in the address.
  expect(everything.includes('example-corp'), 'the unticked address left the page').toBe(false)
  // The ticked ones left in exactly one request: the lookup, in its body.
  const withTicked = all.filter((r) => r.includes('other-private'))
  expect(withTicked).toHaveLength(1)
  expect(withTicked[0]).toMatch(/^POST http:\/\/[^/]+\/api\/map\/tools /)
  await expect(page).toHaveURL(/\/map$/)
  // Run 2: a config never gets a link, for its servers or its hosts: no button, and no line that offers one.
  for (const id of ['map-list-offer', 'map-list-confirm', 'map-list-make']) await expect(page.getByTestId(id)).toHaveCount(0)
  expect(everything).not.toContain('list=')
}

async function statement(page: Page, project: string) {
  await tapTool(page, project, 1)
  await page.getByTestId(phone(page) ? 'map-ask-trust' : 'map-say-trust').click()
  await page.getByTestId('map-context').selectOption('AI / Coding')
  await page.getByTestId('map-statement').getByTestId('attest-cta').waitFor({ timeout: CAP })
}

// ── Run 2: what two share, the picture for a README, a list as a map ──────────
const ATLAS = 'github.com/intuition-box/Atlas'
const OURS = 'github.com/Kryptoremontier/agentscore'
const VIEWPOINT = 'github.com/omni6nt/viewpoint'
const REACT = 'npmjs.com/package/react'
const sharedRows = (page: Page) => page.getByTestId('map-all').getByTestId('map-row')

/** The finding is the heading; the picture, the list and the message for the other side agree with it. */
const shares = (heading: RegExp, more?: (page: Page) => Promise<void>) => async (page: Page) => {
  await sound(page)
  await expect(page.getByTestId('map-heading')).toHaveText(heading)
  await openRows(page)
  const most = narrow(page) ? SHARED_NARROW : SHARED_DRAWN_MAX
  const n = Number(/share (\d+) tools?\./.exec((await page.getByTestId('map-heading').textContent()) ?? '')?.[1] ?? 0)
  const nodes = (await look(page)).nodes
  // Both middles, the shared tools with their names (18 at most), then each side's own as dots.
  expect(nodes.length, 'both middles are in the picture').toBeGreaterThanOrEqual(2 + Math.min(n, most))
  if (n > most) await expect(page.getByTestId('map-share-drawn')).toContainText(`${most} of the ${n}`)
  if (n === 0) {
    await expect(page.getByTestId('map-share-message')).toHaveCount(0)
    await expect(sharedRows(page)).toHaveCount(0)
  } else {
    // The comparison is over everything read: the list has every shared tool, whatever the picture has room for.
    if (await page.getByTestId('map-show-all').count()) await page.getByTestId('map-show-all').click()
    await expect(sharedRows(page)).toHaveCount(n)
    const text = (await page.getByTestId('map-share-text').textContent()) ?? ''
    expect(text).toMatch(n === 1 ? /^.+ and .+ run on the same tool: .+\. Did it work for you, and for what\?$/ : new RegExp(`^.+ and .+ run on the same ${n} tools: .+\\. Which of them worked for you, and for what\\?$`))
    expect(text.split(': ')[1].split(/\. (?:Which|Did)/)[0].split(', ').length, 'the first five tools, then how many more').toBeLessThanOrEqual(5)
    expect(text).not.toMatch(/uses? (us|agentscore)|agree|partner|endorse|recommend/i)
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
    await page.getByTestId('map-share-copy').click()
    await expect(page.getByTestId('map-share-copy')).toHaveAttribute('data-copied', '')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text)
  }
  await asks(page)
  await linesGoRound(page)
  await more?.(page)
}

/** The README block of a repo's map: the picture it shows is the one GET /map/<owner>/<repo>.svg answers. */
const readme = (repo: string, title: RegExp) => async (page: Page) => {
  const block = page.getByTestId('map-readme')
  await expect(block).toBeVisible()
  await expect(block.getByTestId('map-readme-line')).toHaveText(`[![What ${repo.split('/')[1]} runs on](https://agentscore-gilt.vercel.app/map/${repo}.svg)](https://agentscore-gilt.vercel.app/map?q=github.com/${repo})`)
  const res = await page.request.get(`/map/${repo}.svg`)
  const svg = await res.text()
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('image/svg+xml; charset=utf-8')
  expect(res.headers()['cache-control']).toBe(SVG_CACHE)
  expect(svg).toMatch(title)
  expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="760" height="200"/)
  expect(Buffer.byteLength(svg), 'about 10 KB at most').toBeLessThan(10_240)
  expect(svg).not.toMatch(/<script|<image|<a[\s>]|href|@import|@font-face|\son\w+=/i)
  // The picture in the block has loaded (it is the same address, with a mark so a new answer is seen).
  await block.locator('img').scrollIntoViewIfNeeded()
  await expect.poll(() => block.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(760)
}

const TWELVE = [
  'github.com/intuition-box/ARP', 'npmjs.com/package/viem', 'pypi.org/project/httpx', 'github.com/anthropics/skills?skill=pdf', 'github.com/modelcontextprotocol/servers',
  'npmjs.com/package/@modelcontextprotocol/sdk', 'pypi.org/project/mcp', 'github.com/microsoft/playwright-mcp', 'npmjs.com/package/zod', 'github.com/vercel/ai',
  'pypi.org/project/pydantic', 'npmjs.com/package/wagmi',
]
const FIVE = TWELVE.slice(0, 5)

/** A list's map: our heading, the maker's order, every tool in the ring, and what a list is not. */
const listed = (addresses: readonly string[], more?: (page: Page, project: string) => Promise<void>) => async (page: Page, project: string) => {
  await sound(page)
  const n = addresses.length
  await expect(page.getByTestId('map-heading')).toHaveText(n === 1 ? '1 tool on one map' : `${n} tools on one map`)
  await expect(page).toHaveURL((url) => `${url.pathname}${url.search}` === listHref(addresses))
  await openRows(page)
  // The order is the maker's: the rows stand as the link gives them, and nothing calls it a rank.
  expect(await page.getByTestId('map-row').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-address')))).toEqual([...addresses])
  await expect(page.getByTestId('map-list-order')).toHaveText('Under the picture they stand in the order the list gives them.')
  expect((await look(page)).nodes.length, 'every tool of the list is in the ring').toBe(n)
  await expect(page.getByTestId('map-list-not-verdict')).toContainText('A list is not a verdict. Anyone can make one.')
  await expect(page.getByTestId('map-list-not-verdict')).toContainText(/not affiliated/i)
  // Nobody spoke: a sentence, never a zero. And no tick, score or judgement anywhere on the page.
  for (const line of await page.getByTestId('map-row-people').allTextContents()) expect(line).not.toMatch(/\b0 people\b|^0\b/)
  const words = (await page.getByTestId('map-page').innerText()).replace(/Trusted for|trusts? it|people trust/gi, '')
  expect(words).not.toMatch(/\bverified\b|\btrusted\b|✓|✔|\brank(ed|ing)?\b|\bscore\b/i)
  await expect(page.getByTestId('map-readme')).toHaveCount(0)
  await asks(page)
  await more?.(page, project)
}

/** A caption as people post it: five links between their own words. Only the five addresses may ever leave. */
const CAPTION_WORDS = ['FAKEcaptionVerdict', 'FAKEcaptionOpinion', 'FAKEcaptionTitle']
const CAPTION = `${CAPTION_WORDS[2]}: the 5 tools I checked this week
1. https://github.com/intuition-box/ARP?token=${SECRETS.query} ${CAPTION_WORDS[1]}
2. https://www.npmjs.com/package/viem (great)
3. pypi.org/project/httpx
4) github.com/anthropics/skills?skill=pdf
5. https://github.com/modelcontextprotocol/servers#${SECRETS.key}
${CAPTION_WORDS[0]}: all five are fine.`

async function pasteCaption(page: Page) {
  const out: string[] = []
  sent.set(page, out)
  page.on('request', (r) => { out.push(`${r.url()} ${JSON.stringify(r.headers())} ${r.postData() ?? ''}`) })
  page.on('console', (m) => { out.push(`console ${m.text()}`) })
  await openPaste(page)
  await page.getByLabel('Your config').fill(CAPTION)
  await page.getByTestId('map-paste-read').click()
  // Etap 17: read here first. The five addresses are listed with a tick each, and nothing has been sent.
  await expect(paste(page)).toHaveAttribute('data-step', 'found')
  await expect(page.getByLabel('Your config')).toHaveCount(0)
  await expect(page.getByTestId('map-paste-tick')).toHaveCount(FIVE.length)
  expect(out.filter((r) => /\/api\//.test(r)), 'a request to our API before "Look these up"').toEqual([])
  await page.getByTestId('map-paste-look').click()
  await ready(page, 'pasted')
  // Before the person's click there is no link: the address is /map and nothing named a list.
  await expect(page).toHaveURL(/\/map$/)
  expect(out.join('\n')).not.toContain('/api/map/list')
  await page.getByTestId('map-list-offer').click()
  await expect(page.getByTestId('map-list-confirm')).toContainText('Anyone with the link sees these addresses.')
  expect(await page.getByTestId('map-list-goes').locator('li').allTextContents()).toEqual(FIVE)
  await expect(page).toHaveURL(/\/map$/)
}
async function captionBecomesALink(page: Page, project: string) {
  await page.getByTestId('map-list-make').click()
  await ready(page, 'list')
  await listed(FIVE)(page, project)
  const kept = await page.evaluate(() => JSON.stringify([location.href, document.cookie, { ...localStorage }, { ...sessionStorage }, document.title, document.body.innerText]))
  const everything = [...sent.get(page)!, kept].join('\n')
  expect(everything, 'the list was asked about').toContain('/api/map/list')
  for (const word of [...CAPTION_WORDS, SECRETS.query, SECRETS.key, 'great', 'all five']) expect(everything.includes(word), `"${word}" of the caption left the box`).toBe(false)
}

// ── Sharing a map (2026-12-30) ────────────────────────────────────────────────
const tall = (href: string) => `${href}&size=tall`
const toldOf = new WeakMap<Page, string[]>()
/** The button stands beside the question under the picture; pressed, the menu is whole on the screen (no sheet in this browser). */
async function openShareMenu(page: Page) {
  const told: string[] = []
  toldOf.set(page, told)
  page.on('request', (r) => { if (r.url().endsWith('/api/map/said')) told.push(r.postData() ?? '') })
  const button = page.getByTestId('map-share-open')
  await expect(button).toHaveText('Share')
  await expect(page.getByTestId('map-share-menu'), 'never open by itself').toHaveCount(0)
  await button.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const [b, q] = [(await button.boundingBox())!, (await page.getByTestId('map-ask-question').boundingBox())!]
  expect(Math.abs(b.y - q.y), 'beside the question').toBeLessThan(24)
  await button.click()
  await page.waitForTimeout(900)
}
/** `sentence`: with the map's own numbers in it, read off the page here, never typed. */
async function shareMenu(page: Page, sentence: string, href: string) {
  await sound(page)
  const url = `https://agentscore-gilt.vercel.app${href}`
  const menu = page.getByTestId('map-share-menu')
  await expect(menu).toBeInViewport({ ratio: 1 })
  if (phone(page)) {
    const [m, nav] = [(await menu.boundingBox())!, (await page.locator('nav.fixed').last().boundingBox())!]
    if (nav.y > 400) expect(m.y + m.height, 'not under the bottom bar').toBeLessThanOrEqual(nav.y)
  }
  const words = menu.getByTestId('map-share-words')
  await expect(words).toHaveValue(sentence)
  await expect(menu.getByTestId('map-share-url')).toHaveText(url)
  const parts = async (id: string) => { const u = new URL((await menu.getByTestId(id).getAttribute('href'))!); return [u.origin + u.pathname, u.searchParams.get('text'), u.searchParams.get('url')] }
  expect(await parts('map-share-x')).toEqual(['https://x.com/intent/post', sentence, url])
  expect(await parts('map-share-telegram')).toEqual(['https://t.me/share/url', sentence, url])
  // The person's own words are what goes, everywhere.
  await words.fill('I changed this & that')
  expect(await parts('map-share-x')).toEqual(['https://x.com/intent/post', 'I changed this & that', url])
  expect(await parts('map-share-telegram')).toEqual(['https://t.me/share/url', 'I changed this & that', url])
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
  const copied = async (id: string) => { await menu.getByTestId(id).click(); await expect(menu.getByTestId(id)).toHaveText('Copied'); return page.evaluate(() => navigator.clipboard.readText()) }
  expect(await copied('map-share-discord')).toBe(`I changed this & that\n${url}`)
  expect(await copied('map-share-copy-link')).toBe(url)
  const picture = menu.getByTestId('map-share-picture')
  await expect(picture).toHaveAttribute('download', /^map-[A-Za-z0-9._-]+\.png$/)
  const image = `/map/og${href.slice('/map'.length)}`
  await expect(picture).toHaveAttribute('href', page.viewportSize()!.width < 500 ? tall(image) : image)
  const file = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), picture.click()]).then(([d]) => d.suggestedFilename())
  expect(file).toMatch(/^map-.*\.png$/)
  expect(toldOf.get(page), 'a way each, and nothing about the map').toEqual(['{"from":"share-discord"}', '{"from":"share-link"}', '{"from":"share-picture"}'])
  await words.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(page.getByTestId('map-share-open')).toBeFocused()
}
/** The numbers as the page itself says them. */
const headingOf = async (page: Page) => (await page.getByTestId('map-heading').textContent()) ?? ''
async function yoursSentence(page: Page, name: string) {
  const tools = /runs on (\d+ tools?)\./.exec(await headingOf(page))![1]
  const rows = await page.getByTestId('map-row-people').allTextContents()
  const worked = rows.filter((r) => /trusts? it/.test(r)).length
  const spoken = rows.filter((r) => !/^Nobody has said/.test(r)).length
  return spoken === 0 ? `${name} runs on ${tools}. Nobody has said if they work. Used one?` : worked === spoken ? `${name} runs on ${tools}. ${worked} worked for someone. What does yours run on?` : null
}
/** A stand-in for the phone's sheet. `pictures`: does it take one? */
const withSheet = (pictures: boolean, state: string) => async (page: Page) => {
  await page.addInitScript((takes) => {
    window.__handed = []
    navigator.canShare = (d) => takes || !d?.files
    navigator.share = async (d) => { window.__handed!.push({ text: d?.text, url: d?.url, files: (d?.files ?? []).map((f) => ({ name: f.name, type: f.type, size: f.size })) }) }
  }, pictures)
  // Since Etap 18 the button is in sight on a phone's first screen, so its picture can be asked for before the map has settled.
  const picture = pictures && phone(page) ? page.waitForResponse((r) => r.url().includes('size=tall'), { timeout: 60_000 }) : null
  await page.reload({ waitUntil: 'domcontentloaded' })
  await ready(page, state)
  const button = page.getByTestId('map-share-open')
  await button.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await picture
  await button.click()
  await page.waitForTimeout(600)
}
/** On a phone: the sheet, once, with these. On a computer the menu opens whatever the browser has. */
const sheetGot = (pictures: boolean, sentence: string, href: string) => async (page: Page) => {
  if (page.viewportSize()!.width >= 500) { await expect(page.getByTestId('map-share-menu')).toBeVisible(); expect(await page.evaluate(() => window.__handed)).toEqual([]); return }
  await expect.poll(() => page.evaluate(() => window.__handed!.length)).toBe(1)
  const [got] = await page.evaluate(() => window.__handed!)
  const url = `https://agentscore-gilt.vercel.app${href}`
  if (pictures) {
    expect(got).toMatchObject({ text: `${sentence}\n${url}`, files: [{ type: 'image/png' }] })
    expect(got.url).toBeUndefined()
    expect(got.files[0].size).toBeGreaterThan(20_000)
  } else expect(got).toEqual({ text: sentence, url, files: [] })
  await expect(page.getByTestId('map-share-menu')).toHaveCount(0)
}

/**
 * The last step after a person's own statement, with a stand-in for the send (nothing signed, nothing on the
 * chain) and for what the indexer would answer a moment later: the tool lights up, and one line offers the map.
 */
const LIT = 'npmjs.com/package/react'
async function litByMe(page: Page) {
  let sent = false
  await installMockWallet(page, { standInSend: true })
  await page.route('**/api/items/pin', async (route) => {
    const { address } = route.request().postDataJSON() as { address: string }
    sent = true
    await route.fulfill({ json: { success: true, data: { uri: toolAtomUri(`https://${address}`) } } })
  })
  const light = (body: unknown): unknown => JSON.parse(JSON.stringify(body), (_, v) => (v && typeof v === 'object' && v.address === LIT && 'people' in v ? { ...v, people: { for: 1, against: 0 } } : v))
  for (const what of ['**/api/map/tools', '**/api/map/address?*']) await page.route(what, async (route) => {
    const res = await route.fetch()
    await route.fulfill({ response: res, json: sent ? light(await res.json()) : await res.json() })
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await ready(page, 'repo')
  await tapNamed(page, LIT)
  await page.getByTestId(phone(page) ? 'map-ask-trust' : 'map-say-trust').click()
  await page.getByTestId('map-context').selectOption('AI / Coding')
  await page.getByTestId('map-statement').getByTestId('attest-cta').click({ timeout: CAP })
  await page.getByTestId('connect-wallet-modal').getByTestId('connect-here').first().click()
  await expect(page.getByTestId('trust-cost')).toBeVisible({ timeout: 30_000 })
  await page.getByTestId('trust-dialog').locator('input[type="checkbox"]').check()
  await page.getByTestId('trust-sign').click()
  await expect(page.getByTestId('said-success')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('map-share-lit'), 'not before the map shows it lit').toHaveCount(0)
  await expect(page.getByTestId('map-share-lit')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('map-share-menu'), 'never opened by itself').toHaveCount(0)
  await page.getByTestId('trust-dialog-body').evaluate((el) => {
    const p = document.createElement('p')
    p.textContent = 'Stand-in: the harness answered the send and lit the tool. Nothing was signed and nothing is on the chain.'
    p.style.cssText = 'margin:8px 0;font-size:12px;color:#B5BDC6'
    el.append(p)
  })
}

export const MAP_SHOTS: MapShot[] = [
  // Sharing a map: the menu on a computer, and on a phone whose browser has no sheet; then the sheet, with a picture and without.
  { name: 'map-share-menu', url: map(VIEWPOINT), prepare: async (page) => { await ready(page, 'repo'); await openShareMenu(page) }, firstScreen: true, check: async (page) => {
    const sentence = await yoursSentence(page, 'viewpoint')
    expect(sentence).not.toBeNull()
    await shareMenu(page, sentence!, map(VIEWPOINT))
  } },
  { name: 'map-share-menu-two', url: mapShareHref(VIEWPOINT, OURS), prepare: async (page) => { await ready(page, 'share'); await openShareMenu(page) }, firstScreen: true, check: async (page) => {
    const n = /share (\d+) tools\./.exec(await headingOf(page))![1]
    await shareMenu(page, `viewpoint and agentscore run on the same ${n} tools.`, mapShareHref(VIEWPOINT, OURS))
  } },
  { name: 'map-share-menu-list', url: listHref(FIVE), prepare: async (page) => { await ready(page, 'list'); await openShareMenu(page) }, firstScreen: true, check: async (page) => shareMenu(page, `${await headingOf(page)}.`, listHref(FIVE)) },
  { name: 'map-share-sheet', url: mapShareHref(VIEWPOINT, OURS), prepare: withSheet(true, 'share'), firstScreen: true, check: async (page) => sheetGot(true, `viewpoint and agentscore run on the same ${/share (\d+) tools\./.exec(await headingOf(page))![1]} tools.`, mapShareHref(VIEWPOINT, OURS))(page) },
  { name: 'map-share-sheet-no-picture', url: map('github.com/intuition-box/Ontology'), prepare: withSheet(false, 'repo'), firstScreen: true, check: async (page) => {
    const sentence = await yoursSentence(page, 'Ontology')
    expect(sentence).not.toBeNull()
    await sheetGot(false, sentence!, map('github.com/intuition-box/Ontology'))(page)
  } },
  { name: 'standin-map-share-lit', url: map(VIEWPOINT), prepare: litByMe, firstScreen: true, check: async (page) => {
    await expect(page.getByTestId('map-share-lit')).toHaveText('Share the map it lit up')
    await page.getByTestId('map-share-lit').click()
    const words = page.getByTestId('trust-dialog').getByTestId('map-share-words')
    await expect(words).toHaveValue(/^viewpoint runs on \d+ tools\. 2 worked for someone\. What does yours run on\?$/)
    expect(await words.inputValue(), 'never the side they took').not.toMatch(/trust|against|\bI\b|\bmy\b/i)
  } },
  { name: 'map-whole', url: map(), prepare: on('whole'), check: async (page) => {
    await sound(page)
    await finds(page, /^\d+ tools people use\. People have spoken about \d+ of them\.$/)
    await expect(page.getByTestId('map-page')).toHaveAttribute('data-view', 'whole')
    // Before a tap no tool is put forward; after one, the same question as everywhere.
    expect(await asks(page)).toBeNull()
    await restsOffScreen(page)
    // Etap 17: no wallet action, so nobody outside is asked (outside-hosts.ts).
    await onlyOurHosts(page)
    expect(Object.keys(hostsAsked(page)).some((h) => /coinbase|walletconnect|web3modal/.test(h))).toBe(false)
  } },
  { name: 'map-picked-name', url: map(), prepare: async (page) => { await ready(page, 'whole'); await pickFigma(page) }, firstScreen: true, check: async (page, project) => {
    const picked = await pickedIsWhole(page, 'figma/mcp-server-guide')
    expect([picked.id, ...picked.lines]).toEqual([FIGMA, 'mcp-server-guide'])
    if (project === 'mobile') return // a finger scrolls the page: only a mouse drags
    const canvas = page.locator('[data-testid="map-picture"] canvas')
    await canvas.scrollIntoViewIfNeeded()
    for (const [toX, toY] of [[0, 0], [1, 1], [1, 0], [0, 1]]) {
      const box = (await canvas.boundingBox())!
      const node = (await look(page)).nodes.find((n) => n.id === FIGMA)!
      await page.mouse.move(box.x + node.x, box.y + node.y)
      await page.mouse.down()
      await page.mouse.move(box.x + 2 + toX * (box.width - 4), box.y + 2 + toY * (box.height - 4), { steps: 6 })
      await page.mouse.up()
      await expect.poll(async () => (await look(page)).settled, { timeout: CAP }).toBe(true)
      await pickedIsWhole(page, `dragged to the corner ${toX}, ${toY}`)
    }
  } },
  { name: 'map-one-tool', url: map('github.com/sindresorhus/p-limit'), prepare: on('repo'), check: drawn(/^p-limit runs on 1 tool\. Nobody has said if it works\.$/, readme('sindresorhus/p-limit', /<title>p-limit runs on 1 tool\. Used one\? Say if it worked<\/title>/)) },
  { name: 'map-seven-tools', url: map('github.com/intuition-box/Ontology'), prepare: on('repo'), check: drawn(/^Ontology runs on \d+ tools\. /, async (page) => {
    await expect(page.getByTestId('map-source')).toHaveText(/^\d+ tools from its package\.json\.$/)
  }) },
  { name: 'map-many-tools', url: map('github.com/intuition-box/Atlas'), prepare: on('repo'), check: drawn(/^Atlas runs on \d+ tools\. /) },
  { name: 'map-monorepo', url: map('github.com/intuition-box/DAO'), prepare: on('repo'), check: drawn(/^DAO runs on \d+ tools\. /, async (page) => {
    await expect(page.getByTestId('map-source')).toHaveText(/ from (?:\d+ of its files|its main folder, \d+ more from its [a-z ]+)\./)
    await page.getByTestId('map-files').locator('summary').click()
    await expect(page.getByTestId('map-files')).toContainText('packages/core/package.json')
  }) },
  // A repo whose whole tree GitHub's API answers with about 19 MB: read folder by folder (run 1b).
  { name: 'map-very-large-repo', url: map('github.com/openclaw/openclaw'), prepare: async (page) => { await ready(page, 'repo'); await firstScreenAnswers(page, 'map openclaw') }, check: drawn(/^openclaw runs on \d+ tools\. Its packages in [a-z/, ]+ add \d+ more\. (?:Nobody|People) /, async (page) => {
    // Etap 17: its pnpm-workspace.yaml names packages/*, ui and more; the line says how far the read got.
    await expect(page.getByTestId('map-read-line')).toHaveText(/^Read: its main folder, \d+ packages under packages\/.* Not read: its \d+ other folders \(/)
    await expect(page.getByTestId('map-own-packages')).toHaveText(/^\d+ packages by its own makers \(openclaw\) left out/)
    await expect(page.getByTestId('map-row').first().getByTestId('map-row-from')).toHaveText(/^In package\.json/)
    await drawsItsOwnParts(page)
    await expect(page.getByTestId('map-row').last().getByTestId('map-row-from')).toHaveText(/^In (?:packages|ui)\//)
    expect(await page.locator('[data-testid="map-row"][data-address*="@openclaw/"]').count(), 'its makers’ own packages').toBe(0)
  }) },
  { name: 'map-apps-apart', url: map('github.com/NousResearch/hermes-agent'), prepare: on('repo'), check: drawn(/^hermes-agent runs on \d+ tools\. Its packages in apps\/[a-z/, -]* add \d+ more\. (?:Nobody|People) /, async (page) => {
    // Etap 17: its pnpm-workspace.yaml also names ui-tui, ui-tui/packages/*, web and tests-js.
    await expect(page.getByTestId('map-read-line')).toHaveText(/^Read: its main folder, \d+ packages under apps\/, 1 package under ui-tui\/packages\/ and its folders /)
  }) },
  // Etap 17: a repo that declares where its packages are (`"workspaces": ["src/*"]`), asked by a link to one of its folders.
  { name: 'map-declared-workspaces', url: '/map?q=https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem', prepare: on('repo'), check: drawn(/^servers runs on 1 tool\. Its packages in src\/ add \d+ more\. (?:Nobody|People) /, async (page) => {
    await expect(page.getByTestId('map-read-line')).toHaveText('Read: its main folder and 7 packages under src/. Not read: its 2 other folders (docs and scripts). Dev dependencies and optional extras are not counted.')
    await expect(page.getByTestId('map-source')).toHaveText(/^1 tool from its main folder, \d+ more from its packages in src\/\./)
    await expect(page.getByTestId('map-whole-repo')).toHaveText('You asked about src/filesystem/ in modelcontextprotocol/servers. This is the map of the whole repo, not of that folder.')
    // The folder is in no link: the address holds the repo.
    await expect(page).toHaveURL(/\/map\?q=github\.com\/modelcontextprotocol\/servers$/)
    for (const name of ['express', 'zod', 'httpx']) expect(await page.locator(`[data-testid="map-row"][data-address$="/${name}"]`).count(), name).toBe(1)
  }) },
  // Etap 17: a repo that declares nothing. Its main folder is all that is read, and the line says how much is not.
  { name: 'map-declares-nothing', url: map('github.com/run-llama/llama_index'), prepare: on('repo'), check: drawn(/^llama_index runs on \d+ tools\. /, async (page) => {
    await expect(page.getByTestId('map-read-line')).toHaveText('Read: its main folder. Not read: its 7 other folders (docs, llama-dev, llama-index-core and 4 more). Dev dependencies and optional extras are not counted.')
  }) },
  { name: 'map-families', url: map('github.com/intuition-box/signal-finder'), prepare: on('repo'), check: drawn(/^signal-finder runs on \d+ tools\. /, familiesStandTogether) },
  { name: 'map-packages-one-tool', url: map('github.com/superagent-ai/grok-cli'), prepare: on('repo'), check: drawn(/^grok-cli runs on \d+ tools\. /, async (page) => { await expect(page.getByTestId('map-packages')).toHaveText(/^\d+ packages, \d+ tools: /) }) },
  { name: 'map-repo-missing', url: map('github.com/agentscore-harness/no-such-repo'), prepare: on('missing'), firstScreen: true, check: says(/^GitHub has no public repo at github\.com\/agentscore-harness\/no-such-repo\. Check the spelling\.$/) },
  { name: 'map-repo-no-files', url: map('github.com/octocat/Hello-World'), prepare: on('no-files'), firstScreen: true, check: says(/octocat\/Hello-World is there, and has none of the files we read\./) },
  { name: 'map-repo-no-tools', url: map('github.com/vercel/ms'), prepare: on('repo'), firstScreen: true, check: async (page) => {
    await sound(page)
    await finds(page, /^ms Its package\.json names no tools\.$/)
    await openRows(page)
    await expect(page.getByTestId('map-read-line')).toHaveText('Read: its main folder. Not read: its 2 other folders (assets and src). Dev dependencies and optional extras are not counted.')
    await readme('vercel/ms', /<title>ms names no tools in the files we read<\/title>/)(page)
  } },
  { name: 'map-github-silent', url: map('github.com/agentscore-harness/not-answering'), prepare: on('unread'), firstScreen: true, check: says(/^GitHub did not answer right now, so there is nothing to draw\. This does not mean it runs on nothing\./, async (page) => { await expect(page.getByTestId('map-retry')).toBeVisible() }) },
  { name: 'map-github-slow', url: map('github.com/agentscore-harness/slow-down'), prepare: on('slow'), firstScreen: true, check: says(/^GitHub asks us to slow down\. Try again in a few minutes\./, async (page) => { await expect(page.getByTestId('map-retry')).toBeVisible() }) },
  // GitHub's listing refused, as at its limit: the main folder's files are read by name (run 1c).
  { name: 'map-main-folder-only', url: map('github.com/huggingface/smolagents'), prepare: on('repo'), check: drawn(/^smolagents runs on \d+ tools\. /, async (page) => { await expect(page.getByTestId('map-main-only')).toHaveText('Only its main folder was read.') }) },
  { name: 'map-tools-in-lib', url: map('github.com/crewAIInc/crewAI'), prepare: on('repo'), check: drawn(/^crewAI runs on \d+ tools\. /, async (page) => { await expect(page.getByTestId('map-all-in-folders')).toHaveText('Its main folder names no tools, so the number counts what is named in its lib folder.'); await readme('crewAIInc/crewAI', /<title>crewAI runs on 40 tools\. /)(page) }) },
  { name: 'map-npm-package', url: map('npmjs.com/package/@playwright/mcp'), prepare: on('package'), check: drawn(/^playwright-mcp runs on \d+ tools?\. /, async (page) => { await expect(page.getByTestId('map-source')).toContainText(' from npm.') }) },
  { name: 'map-pypi-package', url: map('pypi.org/project/httpx'), prepare: on('package'), check: drawn(/^httpx runs on \d+ tools?\. /, async (page) => { await expect(page.getByTestId('map-source')).toHaveText(/ from PyPI\. Dev dependencies and optional extras are not counted\.$/) }) },
  { name: 'map-package-lists-nothing', url: map('npmjs.com/package/is-number'), prepare: on('package'), firstScreen: true, check: async (page) => { await sound(page); await finds(page, /^is-number It lists no tools\.$/) } },
  { name: 'map-mcp-server', url: map('https://mcp.deepwiki.com/mcp'), prepare: on('alone'), check: says(/so it stands alone here\./) },
  { name: 'map-website', url: map('https://example.com'), prepare: on('alone'), firstScreen: true, check: says(/^What it runs on is not public, so it stands alone here\. Know its repo\? Enter that\.$/) },
  { name: 'map-wallet', url: map('0x139219107C1eBE569f543C581b3B807Cf6740006'), prepare: on('person'), firstScreen: true, check: says(/A person, not a tool\./, async (page) => { await expect(page.getByTestId('map-person').getByRole('link')).toHaveAttribute('href', /^\/profile\/0x139219107C1eBE569f543C581b3B807Cf6740006$/) }) },
  { name: 'map-ens-name', url: map('ludarep.eth'), prepare: on('person'), firstScreen: true, check: says(/A person, not a tool\./, async (page) => { await expect(page.getByTestId('map-heading')).toHaveText('ludarep.eth') }) },
  // Etap 17: a bare name can be a package. The two readings are links; nothing is asked of a registry until one is chosen.
  { name: 'map-word', url: map('react'), prepare: on('nothing'), firstScreen: true, check: says(/^That is no address, and no agent on our list has this name or id\./, async (page) => {
    const readings = page.getByTestId('package-readings')
    await expect(readings).toContainText('“react” is a name, not an address. If you mean a package, which one?')
    await expect(readings.getByTestId('package-reading-npm')).toHaveAttribute('href', '/map?q=npmjs.com/package/react')
    await expect(readings.getByTestId('package-reading-pypi')).toHaveAttribute('href', '/map?q=pypi.org/project/react')
    await expect(readings).toContainText('Nothing is looked up until you choose one.')
    // Nothing the page sent names a registry address of it.
    expect(Object.keys(hostsAsked(page)).filter((h) => /npm|pypi/.test(h))).toEqual([])
  }) },
  // Etap 17: the paste box in its three states. Nothing leaves before "Look these up", and only what is ticked leaves after.
  { name: 'map-paste-box', url: map(), prepare: async (page) => { await ready(page, 'whole'); await openPaste(page) }, target: async (page) => paste(page), check: pasteBoxPromise },
  { name: 'map-paste-ticks', url: map(), prepare: async (page) => { await ready(page, 'whole'); await pasteRead(page) }, target: async (page) => paste(page), check: pasteTicks },
  { name: 'map-pasted-config', url: map(), prepare: async (page) => { await ready(page, 'whole'); await pasteLookUp(page) }, check: pastedStaysHere },
  // Run 2. What two share: two repos, a repo and a package, nothing in common, the same one twice, one that cannot be compared.
  { name: 'map-share', url: mapShareHref(ATLAS, OURS), prepare: on('share'), check: shares(/^Atlas and agentscore share \d+ tools\.$/, async (page) => {
    await expect(page.getByTestId('map-share-a')).toContainText(/^Atlas: /)
    await expect(page.getByTestId('map-share-b')).toContainText(/^agentscore: /)
    await expect(page.getByTestId('map-share-own')).toBeVisible()
    await expect(page.getByTestId('map-only-a')).toBeVisible()
    await expect(page.getByTestId('map-view-share')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('map-readme')).toHaveCount(0)
  }) },
  // Two real people's phone screenshots (2026-12-29): a stranger's repo, whose map asked nothing, and that repo with ours, where a line passed behind `react`.
  { name: 'map-asks', url: map(VIEWPOINT), prepare: async (page) => {
    await ready(page, 'repo')
    // Nobody has picked: the ring, the question and the panel are on the dark tool put forward, not on the first one somebody spoke about.
    const address = await asks(page)
    await expect(page.locator(`[data-testid="map-row"][data-address="${address}"]`).getByTestId('map-row-people')).toHaveText(/^Nobody has said anything /)
  }, firstScreen: true, check: async (page) => {
    await sound(page)
    await firstScreenAnswers(page, 'map viewpoint')
    for (const side of ['trust', 'against']) if (phone(page)) await expect(page.getByTestId(`map-ask-${side}`), 'on the same screen as the picture').toBeInViewport({ ratio: 1 })
    if (phone(page)) await expect(page.getByTestId('map-used-it'), 'the panel does not ask a second time').toBeHidden()
    await everyTapAsks(page)
  } },
  // The owner's own case (2026-12-30): viewpoint with ours, a tap on react, then Trust.
  { name: 'map-asks-tapped', url: mapShareHref(VIEWPOINT, OURS), prepare: async (page) => { await ready(page, 'share'); await tapNamed(page, REACT) }, firstScreen: true, check: async (page) => {
    expect(await asks(page)).toBe(REACT)
    await expect(page.getByTestId('map-ask-question')).toHaveText('Used react? Did it work?')
    // On a wide screen the panel stands beside the picture; on a phone the question under it is what the tap changed.
    if (phone(page)) await expect(page.getByTestId('map-ask-against')).toBeInViewport({ ratio: 1 })
    await onlySideWordsAreGreenOrRed(page)
  } },
  { name: 'map-asks-pressed', url: mapShareHref(VIEWPOINT, OURS), prepare: async (page) => { await ready(page, 'share'); await tapNamed(page, REACT); await answerUnderPicture(page, 'trust') }, firstScreen: true, check: async (page) => {
    await expect(page.getByTestId('map-panel')).toHaveAttribute('data-address', REACT)
    await onlySideWordsAreGreenOrRed(page)
    await sideIsPicked(page, 'trust')
  } },
  { name: 'map-share-lines', url: mapShareHref(VIEWPOINT, OURS), prepare: on('share'), check: shares(/^viewpoint and agentscore share \d+ tools\.$/, everyTapAsks) },
  { name: 'map-share-package', url: mapShareHref('npmjs.com/package/@rainbow-me/rainbowkit', OURS), prepare: on('share'), check: shares(/^.*rainbowkit and agentscore share \d+ tools?\.$/) },
  { name: 'map-share-nothing-in-common', url: mapShareHref('github.com/sindresorhus/p-limit', 'github.com/intuition-box/Ontology'), prepare: on('share'), check: shares(/^p-limit and Ontology share no tool that can be read\.$/) },
  { name: 'map-share-same-twice', url: mapShareHref(ATLAS, 'https://github.com/intuition-box/atlas'), prepare: on('share-same'), firstScreen: true, check: async (page) => {
    await sound(page)
    await expect(page.getByTestId('map-share-same')).toBeVisible()
    await expect(page.getByTestId('map-share-message')).toHaveCount(0)
  } },
  { name: 'map-share-not-readable', url: mapShareHref(ATLAS, 'https://mcp.deepwiki.com/mcp'), prepare: on('share-no'), firstScreen: true, check: async (page) => {
    await sound(page)
    await expect(page.getByTestId('map-share-no')).toBeVisible()
    await expect(page.getByTestId('map-share-message')).toHaveCount(0)
  } },
  // Run 2. A list of tools as a map: 1, 5 and 12 tools, a 13th refused, an address that is not one.
  { name: 'map-list-one', url: listHref(TWELVE.slice(0, 1)), prepare: on('list'), check: listed(TWELVE.slice(0, 1)) },
  { name: 'map-list-five', url: listHref(FIVE), prepare: on('list'), check: listed(FIVE, async (page, project) => {
    // A tap opens the same panel, with Trust and Against.
    await tapTool(page, project, 1)
    await asks(page)
    for (const side of ['trust', 'against']) await expect(page.getByTestId(`map-ask-${side}`)).toBeVisible()
  }) },
  { name: 'map-list-twelve', url: listHref(TWELVE), prepare: on('list'), check: listed(TWELVE) },
  { name: 'map-list-thirteenth-refused', url: `/map?list=${[...TWELVE, 'npmjs.com/package/react'].join(',')}`, prepare: on('list-many'), firstScreen: true, check: says(new RegExp(`^A list holds at most ${LIST_MAX} tools`), async (page) => {
    await expect(page.getByTestId('map-picture')).toHaveCount(0)
    await expect(page.getByTestId('map-row')).toHaveCount(0)
  }) },
  { name: 'map-list-not-an-address', url: `/map?list=${FIVE[0]},My best tools FAKElistTitle,example.com,${FIVE[1]},<b>FAKElistWord</b>`, prepare: on('list'), check: listed([FIVE[0], FIVE[1]], async (page) => {
    await expect(page.getByTestId('map-list-left')).toContainText('3')
    // What somebody wrote into a link is in no address and on no part of the page.
    expect(`${page.url()} ${await page.locator('body').innerText()} ${await page.title()}`).not.toMatch(/FAKElist|example\.com|My best/)
  }) },
  { name: 'map-pasted-caption', url: map(), prepare: async (page) => { await ready(page, 'whole'); await pasteCaption(page) }, check: captionBecomesALink },
  { name: 'map-list-confirm', url: map(), prepare: async (page) => { await ready(page, 'whole'); await pasteCaption(page) }, target: async (page) => page.getByTestId('map-list-confirm') },
  { name: 'check-several-addresses', url: `/check?q=${encodeURIComponent(`${FIVE[0]} ${FIVE[1]} ${FIVE[2]}`)}`, prepare: async (page) => { await page.getByTestId('check-several').waitFor({ timeout: CAP }) }, firstScreen: true, check: async (page) => {
    await expect(page.getByTestId('check-several-link')).toHaveAttribute('href', listHref(FIVE.slice(0, 3)))
  } },
  { name: 'map-statement', url: map('github.com/intuition-box/Ontology'), prepare: async (page) => { await ready(page, 'repo'); await statement(page, page.viewportSize()!.width < 500 ? 'mobile' : 'desktop') }, target: async (page) => page.getByTestId('map-panel'), check: async (page) => {
    const s = page.getByTestId('map-statement')
    await expect(s).toContainText('is skilled in')
    await expect(s).toContainText('You say it worked for you.')
    await onlySideWordsAreGreenOrRed(page)
  } },
  { name: 'map-dialog', url: map('github.com/intuition-box/Ontology'), prepare: async (page) => {
    await installMockWallet(page)
    await page.reload()
    await ready(page, 'repo')
    await statement(page, page.viewportSize()!.width < 500 ? 'mobile' : 'desktop')
    await page.getByTestId('map-statement').getByTestId('attest-cta').click()
    await page.getByTestId('connect-wallet-modal').getByTestId('connect-here').first().click()
    await expect(page.getByTestId('trust-cost').or(page.getByTestId('fee-unread')).first()).toBeVisible({ timeout: 30_000 })
  }, firstScreen: true, check: async (page) => {
    await expect(page.locator('.glass-card').filter({ has: page.getByTestId('trust-cost') }).first()).toContainText('AI / Coding')
  } },
]

/** Run 2: the README picture as GitHub shows it, on its light and its dark page (one PNG a repo; desktop only). */
export const SVG_PICTURES = [
  { name: 'svg-map-no-tools', repo: 'vercel/ms', title: /<title>ms names no tools in the files we read<\/title>/, cache: SVG_CACHE },
  { name: 'svg-map-one-tool', repo: 'sindresorhus/p-limit', title: /<title>p-limit runs on 1 tool\. /, cache: SVG_CACHE },
  { name: 'svg-map-forty-tools', repo: 'crewAIInc/crewAI', title: /<title>crewAI runs on 40 tools\. /, cache: SVG_CACHE },
  { name: 'svg-map-ours', repo: 'Kryptoremontier/agentscore', title: /<title>agentscore runs on \d+ tools\. /, cache: SVG_CACHE },
  // Nobody put it on the map: a picture that says so, and nothing is read for it.
  { name: 'svg-map-not-on-the-map', repo: 'agentscore-harness/never-put-on-the-map', title: /Not on the map yet/, cache: SVG_CACHE_NEUTRAL },
] as const
