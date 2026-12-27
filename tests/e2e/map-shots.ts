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
import { DRAWN_MAX } from '../../src/lib/map-tools'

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

type Look = { running: boolean; frames: number; settled: boolean; nodes: Array<{ id: string; x: number; y: number; r: number }> }
const look = (page: Page) => page.evaluate(() => (document.querySelector('[data-testid="map-picture"] canvas') as unknown as { mapLook(): Look }).mapLook())

/** The answer has arrived, and nothing in the picture is still on its way. */
async function ready(page: Page, state: string) {
  await expect(page.getByTestId('map-page')).toHaveAttribute('data-state', state, { timeout: CAP })
  if (await page.getByTestId('map-picture').count()) await expect.poll(async () => (await look(page)).settled, { timeout: CAP }).toBe(true)
}
const on = (state: string) => (page: Page) => ready(page, state)

/** True of every state: the page is no wider than the screen, one heading, no colour of a side where no side is meant. */
async function sound(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'the page is wider than the screen').toBeLessThanOrEqual(0)
  await expect(page.locator('h1')).toHaveCount(1)
  await onlySideWordsAreGreenOrRed(page)
}

/** `tools`: how many the heading, the picture and the list must agree on; null = the number moves with the repo, only the agreement is checked. */
const drawn = (heading: RegExp, more?: (page: Page, project: string) => Promise<void>) => async (page: Page, project: string) => {
  await sound(page)
  await expect(page.getByTestId('map-heading')).toHaveText(heading)
  // What the main folder names, and what only the apps, packages or services add: the picture and the list have both.
  const [, main, added] = /(\d+) tools?\.(?: Its [a-z, ]+ add (\d+) more\.)?/.exec((await page.getByTestId('map-heading').textContent()) ?? '') ?? []
  const n = Number(main) + Number(added ?? 0)
  await expect(page.getByTestId('map-picture')).toHaveAttribute('data-drawn', String(Math.min(n, DRAWN_MAX)))
  if (n > DRAWN_MAX) {
    await expect(page.getByTestId('map-source')).toContainText(`${DRAWN_MAX} are in the picture`)
    await page.getByTestId('map-show-all').click()
  }
  await expect(page.getByTestId('map-row')).toHaveCount(n)
  await more?.(page, project)
}
const says = (words: RegExp, more?: (page: Page) => Promise<void>) => async (page: Page) => {
  await sound(page)
  await expect(page.getByTestId('map-said')).toContainText(words)
  await more?.(page)
}

/** Tap the n-th tool where it stands in the picture; the panel follows. */
async function tapTool(page: Page, project: string, n: number) {
  const canvas = page.locator('[data-testid="map-picture"] canvas')
  await canvas.scrollIntoViewIfNeeded()
  const box = (await canvas.boundingBox())!
  const node = (await look(page)).nodes[n]
  const [x, y] = [box.x + node.x, box.y + node.y]
  if (project === 'mobile') await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
  await expect(page.getByTestId('map-panel')).toHaveAttribute('data-id', node.id)
}

/** It draws while it is seen and not after it is scrolled away. */
async function restsOffScreen(page: Page) {
  expect((await look(page)).running, 'on screen it is alive').toBe(true)
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await expect.poll(async () => (await look(page)).running).toBe(false)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
}

// ── The pasted config: fake secrets everywhere a real one keeps them ──────────
const SECRETS = {
  key: 'sk-live-FAKEshotsSECRET1', header: 'Bearer-FAKEshotsSECRET2', path: 'FAKEshotsSECRET3path', query: 'FAKEshotsSECRET4query', pass: 'FAKEshotsSECRET5pass',
  arg: 'FAKEshotsSECRET6arg', folder: '/Users/me/FAKEshotsSECRET7', env: 'FAKESHOTSSECRET8_ENV', server: 'FAKEshotsSECRET9server',
}
const CONFIG = JSON.stringify({ mcpServers: {
  [SECRETS.server]: { command: 'npx', args: ['-y', '@playwright/mcp@latest', '--token', SECRETS.arg], env: { [SECRETS.env]: SECRETS.key } },
  hosted: { type: 'http', url: `https://mcp.context7.com/${SECRETS.path}/mcp?key=${SECRETS.query}`, headers: { Authorization: SECRETS.header } },
  other: { url: `https://me:${SECRETS.pass}@mcp.deepwiki.com/mcp` },
  files: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', SECRETS.folder] },
  mine: { command: `${SECRETS.folder}/bin/server`, args: [SECRETS.arg] },
} }, null, 2)

const sent = new WeakMap<Page, string[]>()
async function pasteConfig(page: Page) {
  const out: string[] = []
  sent.set(page, out)
  page.on('request', (r) => { out.push(`${r.url()} ${JSON.stringify(r.headers())} ${r.postData() ?? ''}`) })
  page.on('console', (m) => { out.push(`console ${m.text()}`) })
  await page.getByLabel('Your config').fill(CONFIG)
  await page.getByTestId('map-paste-read').click()
  await expect(page.getByLabel('Your config')).toHaveValue('')
  await ready(page, 'pasted')
}
async function pastedStaysHere(page: Page) {
  await drawn(/^Your agent runs \d+ tools\./)(page, '')
  // Say something about one, too: its lookup is a request like any other.
  await page.getByTestId('map-say-trust').click()
  await page.getByTestId('map-context').selectOption({ index: 1 })
  await page.getByTestId('attest-cta').waitFor({ timeout: CAP })
  const kept = await page.evaluate(() => JSON.stringify([location.href, document.cookie, { ...localStorage }, { ...sessionStorage }, document.title]))
  const everything = [...sent.get(page)!, kept].join('\n')
  expect(everything, 'the tools were asked about').toContain('github.com/microsoft/playwright-mcp')
  for (const [what, secret] of Object.entries(SECRETS)) expect(everything.includes(secret), `the pasted ${what} left the box`).toBe(false)
  expect(everything).not.toContain('FAKEshots')
  await expect(page).toHaveURL(/\/map$/)
}

async function statement(page: Page, project: string) {
  await tapTool(page, project, 1)
  await page.getByTestId('map-say-trust').click()
  await page.getByTestId('map-context').selectOption('AI / Coding')
  await page.getByTestId('map-statement').getByTestId('attest-cta').waitFor({ timeout: CAP })
}

export const MAP_SHOTS: MapShot[] = [
  { name: 'map-whole', url: map(), prepare: on('whole'), check: async (page) => {
    await sound(page)
    await expect(page.getByTestId('map-heading')).toHaveText(/^\d+ tools people use\. People have spoken about \d+ of them\.$/)
    await expect(page.getByTestId('map-page')).toHaveAttribute('data-view', 'whole')
    await restsOffScreen(page)
  } },
  { name: 'map-one-tool', url: map('github.com/sindresorhus/p-limit'), prepare: on('repo'), check: drawn(/^p-limit runs on 1 tool\. Nobody has said if it works\.$/) },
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
  { name: 'map-very-large-repo', url: map('github.com/openclaw/openclaw'), prepare: on('repo'), check: drawn(/^openclaw runs on \d+ tools\. Its packages add \d+ more\.$/, async (page) => {
    await expect(page.getByTestId('map-own-packages')).toHaveText(/^\d+ packages by its own makers \(openclaw\) left out/)
    await expect(page.getByTestId('map-row').first().getByTestId('map-row-from')).toHaveText('In package.json')
    await expect(page.getByTestId('map-row').last().getByTestId('map-row-from')).toContainText('In packages/')
    expect(await page.locator('[data-testid="map-row"][data-address*="@openclaw/"]').count(), 'its makers’ own packages').toBe(0)
  }) },
  { name: 'map-apps-apart', url: map('github.com/NousResearch/hermes-agent'), prepare: on('repo'), check: drawn(/^hermes-agent runs on \d+ tools\. Its apps add \d+ more\.$/) },
  { name: 'map-packages-one-tool', url: map('github.com/superagent-ai/grok-cli'), prepare: on('repo'), check: drawn(/^grok-cli runs on \d+ tools\. /, async (page) => { await expect(page.getByTestId('map-packages')).toHaveText(/^\d+ packages, \d+ tools: /) }) },
  { name: 'map-repo-missing', url: map('github.com/agentscore-harness/no-such-repo'), prepare: on('missing'), firstScreen: true, check: says(/^GitHub has no public repo at github\.com\/agentscore-harness\/no-such-repo\. Check the spelling\.$/) },
  { name: 'map-repo-no-files', url: map('github.com/octocat/Hello-World'), prepare: on('no-files'), firstScreen: true, check: says(/octocat\/Hello-World is there, and has none of the files we read\./) },
  { name: 'map-repo-no-tools', url: map('github.com/vercel/ms'), prepare: on('repo'), firstScreen: true, check: says(/^Its package\.json names no tools\.$/) },
  { name: 'map-github-silent', url: map('github.com/agentscore-harness/not-answering'), prepare: on('unread'), firstScreen: true, check: says(/^GitHub did not answer right now, so there is nothing to draw\. This does not mean it runs on nothing\./, async (page) => { await expect(page.getByTestId('map-retry')).toBeVisible() }) },
  { name: 'map-github-slow', url: map('github.com/agentscore-harness/slow-down'), prepare: on('slow'), firstScreen: true, check: says(/^GitHub asks us to slow down\. Try again in a few minutes\./, async (page) => { await expect(page.getByTestId('map-retry')).toBeVisible() }) },
  // GitHub's listing refused, as at its limit: the main folder's files are read by name (run 1c).
  { name: 'map-main-folder-only', url: map('github.com/huggingface/smolagents'), prepare: on('repo'), check: drawn(/^smolagents runs on \d+ tools\. /, async (page) => { await expect(page.getByTestId('map-main-only')).toHaveText('Only its main folder was read.') }) },
  { name: 'map-tools-in-lib', url: map('github.com/crewAIInc/crewAI'), prepare: on('repo'), check: drawn(/^crewAI runs on \d+ tools\. /, async (page) => { await expect(page.getByTestId('map-all-in-folders')).toHaveText('Its main folder names no tools, so the number counts what is named in its lib folder.') }) },
  { name: 'map-npm-package', url: map('npmjs.com/package/@playwright/mcp'), prepare: on('package'), check: drawn(/^playwright-mcp runs on \d+ tools?\. /, async (page) => { await expect(page.getByTestId('map-said')).toContainText(' from npm.') }) },
  { name: 'map-pypi-package', url: map('pypi.org/project/httpx'), prepare: on('package'), check: drawn(/^httpx runs on \d+ tools?\. /, async (page) => { await expect(page.getByTestId('map-source')).toHaveText(/ from PyPI\.$/) }) },
  { name: 'map-package-lists-nothing', url: map('npmjs.com/package/is-number'), prepare: on('package'), firstScreen: true, check: says(/^It lists no tools\.$/) },
  { name: 'map-mcp-server', url: map('https://mcp.deepwiki.com/mcp'), prepare: on('alone'), check: says(/so it stands alone here\./) },
  { name: 'map-website', url: map('https://example.com'), prepare: on('alone'), firstScreen: true, check: says(/^What it runs on is not public, so it stands alone here\. Know its repo\? Enter that\.$/) },
  { name: 'map-wallet', url: map('0x139219107C1eBE569f543C581b3B807Cf6740006'), prepare: on('person'), firstScreen: true, check: says(/A person, not a tool\./, async (page) => { await expect(page.getByTestId('map-person').getByRole('link')).toHaveAttribute('href', /^\/profile\/0x139219107C1eBE569f543C581b3B807Cf6740006$/) }) },
  { name: 'map-ens-name', url: map('ludarep.eth'), prepare: on('person'), firstScreen: true, check: says(/A person, not a tool\./, async (page) => { await expect(page.getByTestId('map-heading')).toHaveText('ludarep.eth') }) },
  { name: 'map-word', url: map('zq-nothing-here-xyz'), prepare: on('nothing'), firstScreen: true, check: says(/^That is no address, and no agent on our list has this name or id\./) },
  { name: 'map-pasted-config', url: map(), prepare: async (page) => { await ready(page, 'whole'); await pasteConfig(page) }, check: pastedStaysHere },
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
    await page.getByTestId('connect-wallet-modal').getByRole('button', { name: /Browser Wallet/ }).first().click()
    await expect(page.getByTestId('trust-cost').or(page.getByTestId('fee-unread')).first()).toBeVisible({ timeout: 30_000 })
  }, firstScreen: true, check: async (page) => {
    await expect(page.locator('.glass-card').filter({ has: page.getByTestId('trust-cost') }).first()).toContainText('AI / Coding')
  } },
]
