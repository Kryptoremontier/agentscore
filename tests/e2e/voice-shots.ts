/**
 * Etap 20 A, the way from a post to a voice: the wallet dialog that says this is a test, the dialogs by keyboard, the
 * map that says what the card says, the version beside "No warnings", the addresses we do not read, and the gate's
 * answers about a package hidden in a command. The keys are pressed, never simulated by a click.
 */
import { expect, type Locator, type Page } from '@playwright/test'
import { installMockWallet, MOCK_ACCOUNT } from './mock-wallet'
import { onlySideWordsAreGreenOrRed } from './side-colours'

interface VoiceShot {
  name: string
  url: string
  prepare?: (page: Page) => Promise<void>
  target?: (page: Page) => Promise<Locator>
  firstScreen?: boolean
  check?: (page: Page, project: string) => Promise<void>
}
const CAP = 30_000
const npm = (name: string) => `npmjs.com/package/${name}`
const SERVER_GITHUB = npm('@modelcontextprotocol/server-github')
const SDK = npm('@modelcontextprotocol/sdk')
const AMBER = 'rgb(224, 169, 74)'

const fits = async (page: Page) => expect(await page.evaluate((w) => document.documentElement.scrollWidth - w, page.viewportSize()!.width), 'the page is wider than the screen').toBeLessThanOrEqual(0)
const ySort = async (first: Locator, then: Locator, what: string) => expect((await first.boundingBox())!.y, what).toBeLessThan((await then.boundingBox())!.y)

// ── The keys ──────────────────────────────────────────────────────────────────
/** Where the keyboard is, and whether that is inside the dialog. */
const focusIn = (page: Page) => page.evaluate(() => ({ inside: Boolean(document.activeElement?.closest('[role="dialog"]')), at: `${document.activeElement?.tagName} ${(document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '').trim().slice(0, 40)}` }))
/** Focus is in the dialog when it opens, stays there both ways round, Escape closes it, and focus is back on the button that opened it. */
async function keysStayIn(page: Page, dialog: Locator, openedBy: Locator, presses = 12) {
  await expect.poll(async () => (await focusIn(page)).inside, { timeout: 5_000, message: 'focus goes into the dialog when it opens' }).toBe(true)
  const seen = new Set<string>()
  for (let i = 0; i < presses; i++) {
    await page.keyboard.press(i < presses - 3 ? 'Tab' : 'Shift+Tab')
    const now = await focusIn(page)
    expect(now.inside, `press ${i + 1} left the dialog, for ${now.at}`).toBe(true)
    seen.add(now.at)
  }
  expect(seen.size, 'Tab moves between the controls').toBeGreaterThan(1)
  await page.keyboard.press('Escape')
  await expect(dialog, 'Escape closes it').toHaveCount(0, { timeout: 5_000 })
  await expect(openedBy, 'focus is back on the button that opened it').toBeFocused({ timeout: 5_000 })
}

// ── 8: the wallet dialog says this is a test ──────────────────────────────────
const modal = (page: Page) => page.getByTestId('connect-wallet-modal')
const headerButton = (page: Page) => page.getByRole('button', { name: 'Connect Wallet' }).filter({ visible: true }).first()
const opener = (by: 'trust' | 'against' | 'header') => (page: Page) => (by === 'header' ? headerButton(page) : page.getByTestId(by === 'trust' ? 'attest-cta' : 'against-cta').filter({ visible: true }).first())
const openWallets = (by: 'trust' | 'against' | 'header') => async (page: Page) => {
  const button = opener(by)(page)
  await expect(button).toBeEnabled({ timeout: CAP })
  await button.focus()
  await page.keyboard.press('Enter')
  await modal(page).getByTestId('connect-testnet').waitFor({ timeout: CAP })
  await page.waitForTimeout(500)
}
const walletsSayTest = (by: 'trust' | 'against' | 'header') => async (page: Page) => {
  const test = modal(page).getByTestId('connect-testnet')
  await expect(test).toContainText('Intuition’s testnet token, free from the Intuition Hub. Nothing here is real money.')
  await expect(test.getByTestId('connect-cost')).toHaveText('What does it cost?')
  await expect(test.getByTestId('connect-cost')).toHaveAttribute('href', '/how#what-does-it-cost')
  await expect(test.getByTestId('get-ttrust')).toHaveAttribute('target', '_blank')
  await ySort(test, modal(page).getByTestId('connect-later-coinbaseWalletSDK'), 'it stands above the wallets')
  await fits(page)
  await keysStayIn(page, modal(page), opener(by)(page))
}

// ── 9: Report a bug, and the search ───────────────────────────────────────────
const reportDialog = (page: Page) => page.getByTestId('report-bug-dialog')
const reportButton = (page: Page) => page.getByTestId('report-bug').filter({ visible: true }).first()
async function openReport(page: Page) {
  await reportButton(page).scrollIntoViewIfNeeded()
  await reportButton(page).focus()
  await page.keyboard.press('Enter')
  await reportDialog(page).waitFor({ timeout: CAP })
}
/** A stand-in for "a store is connected": the harness server has none. Nothing is ever sent from here. */
async function openReportForm(page: Page) {
  await page.route('**/api/feedback', (route) => route.abort())
  await page.route('**/api/feedback/status', (route) => route.fulfill({ json: { keeps: true } }))
  await installMockWallet(page, {})
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === 'true')
  await headerButton(page).click()
  await modal(page).getByTestId('connect-here').first().click({ timeout: CAP })
  await expect(page.getByTestId('wallet-button').first()).toBeVisible({ timeout: CAP })
  await openReport(page)
  await expect(reportDialog(page)).toHaveAttribute('data-keeps', 'true')
  await page.evaluate(() => { const note = document.createElement('p'); note.textContent = 'Stand-in: a store that keeps reports. Nothing is sent.'; note.style.cssText = 'position:fixed;top:0;left:0;z-index:999;background:#fff;color:#000;font-size:12px;padding:2px 6px'; document.body.append(note) })
}

const searchButton = (page: Page) => page.getByRole('button', { name: 'Search' }).filter({ visible: true }).first()

// ── 17 and 18: the map of server-github ───────────────────────────────────────
async function mapReady(page: Page) {
  await expect(page.getByTestId('map-page')).toHaveAttribute('data-state', 'package', { timeout: CAP })
  await expect.poll(() => page.evaluate(() => (document.querySelector('[data-testid="map-picture"] canvas') as unknown as { mapLook(): { settled: boolean } }).mapLook().settled), { timeout: CAP }).toBe(true)
}
async function mapSaysWhatTheCardSays(page: Page) {
  const line = page.getByTestId('map-middle-warning').first()
  await expect(line).toHaveText(/Deprecated\. npm says: "Archived and unmaintained; no security guarantees/)
  expect(await line.locator('li').evaluate((el) => getComputedStyle(el.querySelector('span, p') ?? el).color)).toBe(AMBER)
  await expect(line.locator('svg')).toHaveCount(1)
  await ySort(line, page.getByTestId('map-picture'), 'it stands above the tools')
  const nav = page.viewportSize()!.width < 640 ? (await page.locator('nav.fixed').last().boundingBox())!.y : page.viewportSize()!.height
  const box = (await line.boundingBox())!
  expect(box.y + box.height, 'the warning is whole on the first screen').toBeLessThanOrEqual(nav)
  await onlySideWordsAreGreenOrRed(page)
  await fits(page)
}
async function sdkSaysItsVersion(page: Page) {
  const row = page.getByTestId('map-row-registry')
  const asks = '@modelcontextprotocol/server-github asks for 1.0.1. That version was not checked'
  await expect(row).toContainText(asks, { timeout: CAP })
  const words = (await row.locator('summary').textContent())!
  // No warning is always about the latest version; a source that was not read is named, never clean.
  if (/No warnings/.test(words)) expect(words).toMatch(/No warnings for its latest version \(\d+\.\d+\.\d+\)/)
  else expect(words).toMatch(/\d+ warnings?|Couldn’t read/)
  await row.locator('summary').click()
  await expect(row.getByTestId('registry-version')).toHaveText(`${asks}.`)
  await row.scrollIntoViewIfNeeded()
  await fits(page)
}

// ── 7b: the gate on a command with a hidden package ───────────────────────────
const gate = (name: string, q: string, decision: string, reason: RegExp): VoiceShot => ({
  name: `gate-${name}`, url: `/gate?q=${encodeURIComponent(q)}&policy=warnings`, firstScreen: true,
  prepare: async (page) => { await expect(page.getByTestId('gate-page')).toHaveAttribute('data-state', 'answer', { timeout: CAP }) },
  check: async (page) => {
    await expect(page.getByTestId('gate-decision')).toHaveText(decision)
    await expect(page.getByTestId('gate-reason')).toHaveText(reason)
    await fits(page)
  },
})

const answersEmpty = (said: string, form: string): VoiceShot['prepare'] => async (page) => {
  const field = page.getByTestId(form).locator('input').first()
  await field.fill('   ')
  await field.press('Enter')
  await expect(page.getByTestId(said)).toHaveText('Type an address first.')
}

export const VOICE_SHOTS: VoiceShot[] = [
  ...(['trust', 'against', 'header'] as const).map((by): VoiceShot => ({ name: `connect-wallet-${by}`, url: `/check?q=${npm('viem')}`, prepare: openWallets(by), firstScreen: true, check: walletsSayTest(by) })),
  { name: 'report-bug-no-store', url: '/check', prepare: async (page) => { await openReport(page); await expect(reportDialog(page)).toHaveAttribute('data-keeps', 'false', { timeout: CAP }) }, firstScreen: true, check: async (page) => {
    // Said before a person writes: there is no box to write in.
    await expect(reportDialog(page).locator('textarea')).toHaveCount(0)
    await expect(reportDialog(page).getByTestId('report-bug-no-store').getByRole('link')).toHaveAttribute('href', 'https://github.com/Kryptoremontier/agentscore/issues/new')
    await keysStayIn(page, reportDialog(page), reportButton(page), 8)
  } },
  { name: 'standin-report-bug-form', url: '/check', prepare: openReportForm, firstScreen: true, check: async (page) => {
    const wallet = reportDialog(page).getByTestId('report-bug-wallet')
    await expect(wallet, 'the wallet’s address is the person’s choice').not.toBeChecked({ timeout: CAP })
    await expect(reportDialog(page).locator('#report-bug-sender')).toHaveValue('')
    await expect(reportDialog(page)).toContainText('We don’t keep your IP address.')
    expect(MOCK_ACCOUNT).toBeTruthy()
    await keysStayIn(page, reportDialog(page), reportButton(page))
  } },
  { name: 'search-by-keys', url: '/check', prepare: async (page) => { await searchButton(page).focus(); await page.keyboard.press('Enter'); await page.getByRole('dialog').waitFor({ timeout: CAP }); await page.waitForTimeout(1_000) }, firstScreen: true, check: async (page) => keysStayIn(page, page.getByRole('dialog'), searchButton(page)) },

  { name: 'map-server-github', url: `/map?q=${SERVER_GITHUB}`, prepare: mapReady, firstScreen: true, check: mapSaysWhatTheCardSays },
  { name: 'map-server-github-sdk', url: `/map?q=${SERVER_GITHUB}&tool=${SDK}`, prepare: mapReady, target: async (page) => page.getByTestId('map-panel'), check: sdkSaysItsVersion },
  { name: 'check-version-named', url: `/check?q=${encodeURIComponent('npx -y @modelcontextprotocol/sdk@1.0.1')}`, prepare: async (page) => { await page.getByTestId('check-result').waitFor({ timeout: CAP }) }, check: async (page) => {
    await expect(page.getByTestId('row-registry-answer')).toContainText('You asked for 1.0.1. That version was not checked', { timeout: CAP })
    await fits(page)
  } },

  { name: 'map-did-you-mean', url: '/map?q=openclaw', prepare: async (page) => { await page.getByTestId('map-did-you-mean').waitFor({ timeout: CAP }) }, firstScreen: true, check: async (page) => {
    await expect(page.getByTestId('map-did-you-mean')).toHaveText('Did you mean github.com/openclaw/openclaw?')
    await page.getByTestId('map-did-you-mean').click()
    await expect(page).toHaveURL(/\/map\?q=github\.com\/openclaw\/openclaw/)
    await expect(page.getByTestId('map-tools-are')).toHaveText('Tools here are the packages it depends on.', { timeout: CAP })
  } },
  { name: 'map-gitlab', url: '/map?q=gitlab.com/gitlab-org/gitlab', prepare: async (page) => { await expect(page.getByTestId('map-page')).toHaveAttribute('data-state', 'alone', { timeout: CAP }) }, firstScreen: true, check: async (page) => {
    await expect(page.getByTestId('map-said')).toHaveText('We read GitHub repos only for now.')
    await expect(page.locator('body')).not.toContainText('What it runs on is not public')
    await fits(page)
  } },
  { name: 'map-empty-field', url: '/map', prepare: answersEmpty('map-refused', 'map-form'), firstScreen: true },
  { name: 'landing-empty-field', url: '/', prepare: answersEmpty('story-map-refused', 'story-map'), firstScreen: true, check: async (page) => { await expect(page).toHaveURL(/\/$/) } },

  gate('alias', 'npx -y lodash@npm:crossenv', 'DENY', /security holding package/),
  // The page answers a command it will not ask about with the sentence alone; the endpoint's word for it is `unknown` (unearned-allow.test.ts).
  { name: 'gate-two-packages', url: `/gate?q=${encodeURIComponent('npx -y -p @playwright/mcp -p crossenv mcp')}&policy=warnings`, prepare: async (page) => { await page.getByTestId('gate-form').first().waitFor({ timeout: CAP }) }, firstScreen: true, check: async (page) => {
    await expect(page.locator('main').last()).toContainText('This command installs more than one package. Ask about each.')
    await expect(page.getByTestId('gate-decision')).toHaveCount(0)
    await fits(page)
  } },
  gate('tag', '@playwright/mcp@next', 'UNKNOWN', /next/),
]
