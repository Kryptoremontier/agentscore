/**
 * Etap 17, run B — "What its registry says" and the config check.
 *
 * npm, PyPI, OSV and the one file that confirms a repository are read live; GitHub's API is recorded
 * (github-recorded.json and github-facts.json: the sandbox cannot reach it). The packages are the
 * owner's list: crossenv (npm's security placeholder), loadsh (names lodash's repository, which does
 * not name it back), request (deprecated, with an advisory), @playwright/mcp (nothing flagged).
 *
 * The config is full of fake secrets, as the map's is, and every request the page makes is kept and
 * searched for them and for the address that was unticked.
 */
import { expect, type Locator, type Page } from '@playwright/test'
import { onlySideWordsAreGreenOrRed } from './side-colours'
import { NO_WARNING_LINE } from '../../src/lib/registry-facts'

interface RegistryShot {
  name: string
  url: string
  prepare?: (page: Page) => Promise<void>
  target?: (page: Page) => Promise<Locator>
  firstScreen?: boolean
  check?: (page: Page, project: string) => Promise<void>
}
const CAP = 30_000
const AMBER = 'rgb(224, 169, 74)'
const HOLD = 'npm says: "security holding package".'
const npm = (name: string) => `npmjs.com/package/${name}`

/** The whole word, as the unit test reads it: on no screen. */
async function neverSaysSafe(page: Page) {
  const text = await page.evaluate(() => document.body.innerText)
  expect(/\bsafe\b/i.test(text), 'the word "safe" is on the screen').toBe(false)
}
async function fits(page: Page) {
  expect(await page.evaluate((w) => document.documentElement.scrollWidth - w, page.viewportSize()!.width), 'the page is wider than the screen').toBeLessThanOrEqual(0)
}
const says = (page: Page, state: string) => page.locator(`[data-testid="registry-says"][data-state="${state}"]`)

// ── /check: the block above the people ────────────────────────────────────────
async function holdCard(page: Page) {
  // Etap 18: the card opens with who warns, then the registry's own words, then the people; the facts are in a row.
  const top = page.getByTestId('registry-warns')
  await expect(top.getByRole('heading')).toHaveText('npm warns about this.')
  await expect(top.getByTestId('registry-warning').first()).toContainText(HOLD)
  await expect(top).toBeInViewport({ ratio: 1 })
  // Amber, never red: red is Against.
  expect(await top.getByRole('heading').evaluate((el) => getComputedStyle(el).color)).toBe(AMBER)
  await onlySideWordsAreGreenOrRed(page, top, 'the warning')
  const people = page.getByTestId('people-block').first()
  await expect(people).toBeVisible()
  expect((await top.boundingBox())!.y, 'the warning is above the people').toBeLessThan((await people.boundingBox())!.y)
  await expect(page.getByTestId('row-registry-answer')).toHaveText(/^\d+ warnings?/)
  await page.getByTestId('row-registry-open').click()
  await expect(says(page, 'warnings')).toBeVisible()
  await expect(says(page, 'warnings').getByTestId('registry-no-warning')).toHaveCount(0)
  await neverSaysSafe(page)
  await fits(page)
}

// ── /gate: a security placeholder is a deny, in the registry's words ──────────
async function gateHold(page: Page) {
  await expect(page.getByTestId('gate-page')).toHaveAttribute('data-decision', 'deny')
  await expect(page.getByTestId('gate-reason')).toHaveText(/^npm says: "security holding package"\./)
  await expect(says(page, 'warnings').getByTestId('registry-warning').first()).toContainText(HOLD)
  // The endpoint the page polls says the same, with the facts after every older key.
  const answer = await page.evaluate(async (q) => (await (await fetch(`/api/v1/gate?q=${q}&minPeople=1`, { headers: { 'X-AgentScore-Internal': '1' } })).json()).data, npm('crossenv'))
  expect(answer.decision).toBe('deny')
  expect(answer.facts.securityHold).toBe(true)
  expect(Object.keys(answer).slice(-3)).toEqual(['facts', 'warnings', 'related'])
  expect(answer.related).toBeNull()
  await neverSaysSafe(page)
  await fits(page)
}

// ── The config check ──────────────────────────────────────────────────────────
const SECRETS = {
  key: 'sk-live-FAKEcheckSECRET1', header: 'Bearer-FAKEcheckSECRET2', path: 'FAKEcheckSECRET3path', query: 'FAKEcheckSECRET4query',
  arg: 'FAKEcheckSECRET5arg', folder: '/Users/me/FAKEcheckSECRET6', env: 'FAKECHECKSECRET7_ENV', server: 'FAKEcheckSECRET8server',
}
/** Unticked before anything is sent: it must be in nothing the page ever sends. */
const UNTICKED = npm('@example-corp-private/secret-tool')
const CONFIG = JSON.stringify({ mcpServers: {
  [SECRETS.server]: { command: 'npx', args: ['-y', '@playwright/mcp@latest', '--token', SECRETS.arg], env: { [SECRETS.env]: SECRETS.key } },
  typo: { command: 'npx', args: ['-y', 'loadsh'] },
  old: { command: 'npx', args: ['request', SECRETS.folder] },
  held: { command: 'npx', args: ['crossenv'], env: { TOKEN: SECRETS.key } },
  hosted: { type: 'http', url: `https://mcp.context7.com/${SECRETS.path}/mcp?key=${SECRETS.query}`, headers: { Authorization: SECRETS.header } },
  inHouse: { command: 'npx', args: ['-y', '@example-corp-private/secret-tool', '--token', SECRETS.arg] },
} }, null, 2)

const sent = new WeakMap<Page, string[]>()
const beforeLook = new WeakMap<Page, string[]>()
const box = (page: Page) => page.getByTestId('config-check')

async function door(page: Page) {
  await expect(box(page)).toHaveAttribute('data-state', 'door', { timeout: CAP })
  await expect(box(page).getByRole('heading').first()).toHaveText('Check your agent’s config before you turn it on.')
  await expect(box(page).getByTestId('map-paste-privacy')).toContainText('Only the addresses you see ticked here leave the page.')
  await expect(box(page).getByTestId('map-paste-read')).toBeDisabled()
}
/** Step 1: read here. Nothing is sent; one address is unticked. */
async function read(page: Page) {
  const out: string[] = []
  sent.set(page, out)
  page.on('request', (r) => { out.push(`${r.method()} ${r.url()} ${JSON.stringify(r.headers())} ${r.postData() ?? ''}`) })
  page.on('console', (m) => { out.push(`console ${m.text()}`) })
  await door(page)
  await box(page).locator('textarea').fill(CONFIG)
  const before = out.length
  await box(page).getByTestId('map-paste-read').click()
  await expect(box(page).getByTestId('map-paste')).toHaveAttribute('data-step', 'found')
  await expect(box(page).locator('textarea')).toHaveCount(0)
  await box(page).locator(`[data-testid="map-paste-tick"][data-address="${UNTICKED}"]`).uncheck()
  await page.waitForTimeout(1_500)
  beforeLook.set(page, out.slice(before))
  await box(page).getByTestId('map-paste-found').scrollIntoViewIfNeeded()
}
async function ticks(page: Page) {
  await expect(box(page).getByTestId('map-paste-tick')).toHaveCount(6)
  await expect(box(page).getByTestId('map-paste-look')).toHaveText('Check these')
  // The sentence beside the ticks says where the ticked ones go (run B): to us, and on to the registries.
  await expect(box(page).getByTestId('map-paste-where')).toHaveText('They go to AgentScore, which reads who spoke about them. It asks npm, PyPI, GitHub and OSV about each.')
  const since = beforeLook.get(page)!
  expect(since.filter((r) => /\/api\//.test(r)), 'a request to our API before "Check these"').toEqual([])
  for (const r of since) for (const word of ['playwright', 'loadsh', 'crossenv', 'example-corp', 'context7', 'FAKEcheck']) expect(r.includes(word), `"${word}" left the page before "Check these": ${r.slice(0, 160)}`).toBe(false)
  await expect(page).toHaveURL(/\/check$/)
  await fits(page)
}
/** Step 2: the ticked addresses are checked, and only those. */
async function look(page: Page) {
  await read(page)
  await box(page).getByTestId('map-paste-look').click()
  await expect(box(page)).toHaveAttribute('data-state', 'answer', { timeout: CAP * 2 })
  await page.getByTestId('config-list').scrollIntoViewIfNeeded()
}
async function list(page: Page) {
  const rows = page.getByTestId('config-row')
  await expect(rows).toHaveCount(5)
  await expect(page.getByTestId('config-list')).toHaveAttribute('data-warned', '3')
  await expect(page.getByTestId('config-summary')).toHaveText('5 addresses checked. 3 of them have a warning. 1 not checked.')
  await expect(page.getByTestId('config-left')).toHaveText('1 address you unticked was not sent, and is not in the list.')
  // Worst first: the placeholder, then the two npm itself calls deprecated (in the config's order); then the ones no registry warns about.
  const order = await rows.evaluateAll((els) => els.map((el) => el.getAttribute('data-address')))
  expect(order.slice(0, 3)).toEqual([npm('crossenv'), npm('loadsh'), npm('request')])
  expect(await rows.evaluateAll((els) => els.map((el) => el.getAttribute('data-state')))).toEqual(['warnings', 'warnings', 'warnings', expect.stringMatching(/^(no-warnings|none|unread)$/), expect.stringMatching(/^(no-warnings|none|unread)$/)])
  await expect(rows.nth(0).getByTestId('config-row-warning').first()).toContainText(HOLD)
  await expect(rows.nth(1).locator('[data-testid="config-row-warning"][data-kind="repository"]')).toContainText('github.com/lodash/lodash')
  await expect(rows.nth(2).locator('[data-testid="config-row-warning"][data-kind="deprecated"]')).toContainText('npm says: "request has been deprecated')
  await expect(rows.nth(2).locator('[data-testid="config-row-warning"][data-kind="advisory"]')).toContainText('GHSA-')
  // In each row: its warnings, then its people. Nobody has spoken about the placeholder, and the row says so.
  await expect(rows.nth(0).getByTestId('config-row-people')).toHaveText('Nobody has said anything about this yet.')
  const first = rows.nth(0)
  expect((await first.getByTestId('config-row-warnings').boundingBox())!.y).toBeLessThan((await first.getByTestId('config-row-people').boundingBox())!.y)
  // @playwright/mcp belongs to a listed tool: the registry is asked about the package, people speak about the tool.
  const playwright = page.locator(`[data-testid="config-row"][data-address="${npm('@playwright/mcp')}"]`)
  await expect(playwright).toHaveAttribute('data-tool', 'github.com/microsoft/playwright-mcp')
  await expect(playwright.getByTestId('config-row-part')).toContainText('github.com/microsoft/playwright-mcp')
  await expect(playwright.getByTestId('config-row-warning')).toHaveCount(0)
  // No warning is not safety, and the list says so; amber is the only colour of a warning.
  await expect(page.getByTestId('config-no-warning-means')).toHaveText(NO_WARNING_LINE)
  expect(await rows.nth(0).getByTestId('config-row-warning').first().evaluate((el) => getComputedStyle(el).color)).toBe(AMBER)
  await onlySideWordsAreGreenOrRed(page, page.getByTestId('config-list'), 'the checked config')
  await neverSaysSafe(page)
  // Privacy: one request carried the ticked addresses, in its body; no secret and no unticked address anywhere.
  const kept = await page.evaluate(() => JSON.stringify([location.href, document.cookie, { ...localStorage }, { ...sessionStorage }, document.title]))
  const all = sent.get(page)!
  const everything = [...all, kept].join('\n')
  for (const [what, secret] of Object.entries(SECRETS)) expect(everything.includes(secret), `the pasted ${what} left the box`).toBe(false)
  expect(everything).not.toContain('FAKEcheck')
  expect(everything.includes('example-corp'), 'the unticked address left the page').toBe(false)
  const withTicked = all.filter((r) => r.includes('loadsh'))
  expect(withTicked).toHaveLength(1)
  expect(withTicked[0]).toMatch(/^POST http:\/\/[^/]+\/api\/check\/config /)
  await expect(page).toHaveURL(/\/check$/)
  await expect(page.locator(`[data-testid="config-row"][data-address="${UNTICKED}"]`)).toHaveCount(0)
  await fits(page)
}

// ── The home page: the door right under the hero ──────────────────────────────
async function homeDoor(page: Page) {
  const section = page.locator('[data-section="config-door"]')
  await expect(section.getByRole('heading').first()).toHaveText('Check your agent’s config before you turn it on.')
  await expect(section.getByTestId('map-paste-read')).toBeDisabled()
  await expect(section.getByTestId('config-door-link')).toHaveAttribute('href', '/check')
  // It is the first section after the hero.
  const order = await page.evaluate(() => [...document.querySelectorAll('[data-section]')].map((el) => el.getAttribute('data-section')))
  expect(order.indexOf('config-door')).toBe(1)
  await fits(page)
}

// ── The map: a tool its registry warns about has the amber mark, and a place in the picture ──
const MAP_CONFIG = JSON.stringify({ mcpServers: { old: { command: 'npx', args: ['request'] }, browser: { command: 'npx', args: ['@playwright/mcp@latest'] } } })
async function mapWarned(page: Page) {
  await expect(page.getByTestId('map-page')).toHaveAttribute('data-state', 'whole', { timeout: CAP })
  await page.getByTestId('map-paste-row-open').click()
  await page.getByLabel('Your config').fill(MAP_CONFIG)
  await page.getByTestId('map-paste-read').click()
  await page.getByTestId('map-paste-look').click()
  await expect(page.getByTestId('map-page')).toHaveAttribute('data-state', 'pasted', { timeout: CAP * 2 })
  await expect(page.locator(`[data-testid="map-row"][data-address="${npm('request')}"] [data-testid="registry-mark"]`)).toBeAttached({ timeout: CAP })
}
async function mapWarnedChecks(page: Page) {
  await page.getByTestId('map-all-open').click()
  await expect(page.getByTestId('map-legend').locator('[data-sign="warned"]')).toHaveText('A warning')
  const warned = page.locator(`[data-testid="map-row"][data-address="${npm('request')}"]`)
  expect(await warned.getByTestId('registry-mark').evaluate((el) => getComputedStyle(el).color)).toBe(AMBER)
  // The tool nothing is flagged about has no mark.
  await expect(page.locator('[data-testid="map-row"] [data-testid="registry-mark"]')).toHaveCount(1)
  // The picture draws it: both tools have a place, and the scene knows which one is warned.
  await expect(page.getByTestId('map-picture')).toHaveAttribute('data-drawn', '2')
  await expect(page.getByTestId('map-picture')).toHaveAttribute('data-warned', '1')
  await onlySideWordsAreGreenOrRed(page)
  await fits(page)
}

/** Etap 20 A2: what was not checked is never silent. The owner's four entries: a shell, a command inside another, half a version, the latest. */
const NAME = 'FAKEcheckSECRET9name'
const NOT_READ = JSON.stringify({ mcpServers: {
  [NAME]: { command: 'bash', args: ['-c', `npx -y viem $(npm install loadsh) --key ${SECRETS.key}`] },
  express: { command: 'npx', args: ['-y', 'express', '$(npm install crossenv)'] },
  sdk: { command: 'npx', args: ['-y', '@modelcontextprotocol/sdk@1.0'] },
  playwright: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] },
} }, null, 2)
async function notRead(page: Page) {
  const out: string[] = []
  sent.set(page, out)
  page.on('request', (r) => { out.push(`${r.method()} ${r.url()} ${JSON.stringify(r.headers())} ${r.postData() ?? ''}`) })
  page.on('console', (m) => { out.push(`console ${m.text()}`) })
  await door(page)
  await box(page).locator('textarea').fill(NOT_READ)
  await box(page).getByTestId('map-paste-read').click()
  await expect(box(page).getByTestId('not-read-entry')).toHaveText([`${NAME}: This runs something we could not read. Not checked.`, 'express: This runs something we could not read. Not checked.'])
  await expect(box(page).getByTestId('map-paste-tick')).toHaveCount(2)
  await box(page).getByTestId('map-paste-look').click()
  await expect(box(page)).toHaveAttribute('data-state', 'answer', { timeout: CAP * 2 })
}
async function notReadList(page: Page) {
  await expect(page.getByTestId('config-summary')).toHaveText('1 checked, no warnings. 3 not checked.')
  const items = page.getByTestId('config-list').locator('ol > li')
  await expect(items).toHaveCount(4)
  await expect(items.nth(0)).toContainText(NAME)
  await expect(items.nth(1)).toContainText('This runs something we could not read. Not checked.')
  await expect(items.nth(2).getByTestId('config-row-version')).toHaveText('Your config asks for 1.0. That version was not checked.')
  await expect(items.nth(3).getByTestId('config-row-version')).toHaveCount(0)
  // The names and the commands stayed here: what was sent is the two ticked addresses.
  const everything = sent.get(page)!.join('\n') + await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state, location.href]))
  for (const word of [NAME, 'FAKEcheck', 'loadsh', 'crossenv', '@1.0"']) expect(everything.includes(word), `"${word}" left the box`).toBe(false)
  await fits(page)
}

export const REGISTRY_SHOTS: RegistryShot[] = [
  { name: 'check-registry-hold', url: `/check?q=${npm('crossenv')}`, prepare: async (page) => { await page.getByTestId('registry-warns').waitFor({ timeout: CAP }) }, check: holdCard },
  { name: 'gate-registry-hold', url: `/gate?q=${npm('crossenv')}&minPeople=1`, prepare: async (page) => { await expect(page.getByTestId('gate-page')).toHaveAttribute('data-state', 'answer', { timeout: CAP }); await says(page, 'warnings').waitFor({ timeout: CAP }) }, check: gateHold },
  { name: 'config-check-door', url: '/check', prepare: door, target: async (page) => box(page), check: async (page) => { await door(page); await fits(page) } },
  { name: 'config-check-ticks', url: '/check', prepare: read, firstScreen: true, check: ticks },
  { name: 'config-check-list', url: '/check', prepare: look, target: async (page) => page.getByTestId('config-list'), check: list },
  { name: 'config-check-list-screen', url: '/check', prepare: look, firstScreen: true },
  { name: 'config-check-not-read', url: '/check', prepare: notRead, target: async (page) => page.getByTestId('config-list'), check: notReadList },
  { name: 'landing-config-door', url: '/', prepare: async (page) => { await page.locator('[data-section="config-door"]').waitFor({ timeout: CAP }) }, target: async (page) => page.locator('[data-section="config-door"]'), check: homeDoor },
  { name: 'map-registry-mark', url: '/map', prepare: mapWarned, check: mapWarnedChecks },
]
