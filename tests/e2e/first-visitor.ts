/**
 * The first visitor's walks (Etap 17, the owner's list of 2026-12-30): one continuous path on a phone, a picture at
 * every step. The fault they are for: a person does something and the page does not answer where they are looking.
 *
 * So nothing here scrolls for the person. A tap is a finger on the glass at the place where the thing stands, and it
 * is refused when that place is off the screen or under a bar; after every tap the thing that changed must be whole
 * in the visible part of the screen, and still be there a moment later (what loads above it must not push it away).
 * The only scroll is the one a person makes: down the home page to the picture, or to the button under it.
 */
import { expect, type Locator, type Page } from '@playwright/test'
import { installMockWallet } from './mock-wallet'

const CAP = 30_000
/** `of`: another page than the walk's own (a card in a new tab). */
type Picture = (step: string, of?: Page) => Promise<void>
export interface Walk { name: string; run: (page: Page, picture: Picture) => Promise<void> }

/** What keeps `el` from being seen whole: out of the screen, or something standing over it. null = it is all there. */
const hiddenBy = (el: Locator) => el.evaluate((node) => {
  const r = node.getBoundingClientRect()
  const at = `${Math.round(r.top)} to ${Math.round(r.bottom)} of ${window.innerHeight}`
  if (r.width === 0 || r.height === 0) return 'it is not drawn'
  if (r.top < 0 || r.bottom > window.innerHeight + 0.5 || r.left < -0.5 || r.right > document.documentElement.clientWidth + 0.5) return `it is off the screen (${at})`
  for (const fy of [0.02, 0.25, 0.5, 0.75, 0.98]) for (const fx of [0.05, 0.5, 0.95]) {
    const hit = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy)
    // A label's gap or a rounded corner answers with what the element stands in; a bar or a dialog is neither inside nor around it.
    if (hit && (node.contains(hit) || hit.contains(node))) continue
    return `<${hit?.tagName.toLowerCase()} class="${(hit?.getAttribute('class') ?? '').slice(0, 60)}"> stands over it (${at})`
  }
  return null
})

/** The thing that changed is whole in sight, and stays there. */
export async function inSight(el: Locator, what: string) {
  await expect(el, `${what} is on the page`).toBeVisible({ timeout: CAP })
  await expect.poll(() => hiddenBy(el), { timeout: 5_000, message: `${what} is whole in the visible part of the screen` }).toBeNull()
  await el.page().waitForTimeout(1_300)
  expect(await hiddenBy(el), `${what} is still in sight a moment later`).toBeNull()
}
/** A finger on the glass, where the thing stands: never a scroll first. */
async function tap(el: Locator, what: string) {
  expect(await hiddenBy(el), `${what} can be tapped where it is`).toBeNull()
  const box = (await el.boundingBox())!
  await el.page().touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
}

type Look = { settled: boolean; nodes: Array<{ id: string; x: number; y: number }> }
const look = (page: Page) => page.evaluate(() => (document.querySelector('canvas') as unknown as { mapLook(): Look }).mapLook())
const TOOL = 'playwright-core'
const CONTEXT = 'AI / Coding'

/** Home → a tool on the map → a side → a context → the button → the wallet dialog. The same for everybody. */
async function toTheWallet(page: Page, picture: Picture, side: 'trust' | 'against') {
  await expect(page.getByTestId('home-map')).toHaveAttribute('data-moving', 'true', { timeout: CAP })
  await picture('home')

  // The person scrolls to the picture and taps a tool in it.
  const canvas = page.locator('[data-testid="home-map-picture"] canvas')
  await expect.poll(async () => (await look(page)).settled, { timeout: CAP }).toBe(true)
  const node = (await look(page)).nodes.find((n) => n.id.endsWith(`/${TOOL}`))!
  await canvas.evaluate((el, y) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + y - 360, behavior: 'instant' }), node.y)
  const box = (await canvas.boundingBox())!
  await picture('home-map')
  await page.touchscreen.tap(box.x + node.x, box.y + node.y)

  // The tool is the one the map asks about, and the question is where the person looks.
  await expect(page.getByTestId('map-ask-question')).toHaveText(`Used ${TOOL}? Did it work?`, { timeout: CAP })
  await inSight(page.getByTestId('map-ask'), 'the question about the tool that was tapped')
  await picture('tool')

  await tap(page.getByTestId(`map-ask-${side}`), side)
  await inSight(page.locator('label', { has: page.getByTestId('map-context') }), '"For what?" with its list')
  await expect(page.getByTestId(`map-say-${side}`)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('map-context')).toHaveValue('')
  await picture(side)

  // A phone's own list of choices: opened by the tap, answered by a choice.
  await page.getByTestId('map-context').selectOption(CONTEXT)
  const statement = page.getByTestId('map-statement')
  const button = statement.getByTestId(side === 'trust' ? 'attest-cta' : 'against-cta')
  await expect(button).toBeVisible({ timeout: CAP })
  await inSight(statement, 'the whole statement with its button')
  await expect(statement).toContainText(TOOL)
  await expect(statement).toContainText(CONTEXT)
  await picture('statement')

  await tap(button, 'the statement’s button')
  const dialog = page.getByTestId('connect-wallet-modal').getByRole('dialog')
  await inSight(dialog, 'the wallet dialog')
  await expect(dialog).not.toContainText('Injected')
}

/** No wallet in the browser: the dialog says so first, and what to do; its button answers, and the dialog stays. */
async function noWallet(page: Page, picture: Picture) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await toTheWallet(page, picture, 'trust')
  const modal = page.getByTestId('connect-wallet-modal')
  await expect(modal).toHaveAttribute('data-state', 'no-wallet')
  await expect(modal.getByTestId('connect-here')).toHaveCount(0)
  await expect(modal.getByTestId('connect-no-wallet')).toContainText('No wallet in this browser. On a phone, open this page inside your wallet’s own browser')
  await inSight(modal.getByTestId('connect-no-wallet'), 'what to do without a wallet')
  // It is the first thing under the title, over the other ways.
  await expect(modal.getByTestId('connect-later-coinbaseWalletSDK')).toBeVisible()
  expect((await modal.getByTestId('connect-no-wallet').boundingBox())!.y).toBeLessThan((await modal.getByTestId('connect-later-coinbaseWalletSDK').boundingBox())!.y)
  await picture('no-wallet')
  const copy = modal.getByTestId('connect-copy-address')
  await tap(copy, 'the copy button')
  await expect(copy).toHaveText('Address copied')
  await inSight(copy, '"Address copied"')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url())
  await picture('address-copied')
}

/** A wallet that first says no, then yes: the dialog waits, says why, and what was chosen on the map is what is signed. */
const withWallet = (side: 'trust' | 'against') => async (page: Page, picture: Picture) => {
  await installMockWallet(page, { announce: 'Harness Wallet', refuseFirst: true, answerAfterMs: 1_500 })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === 'true')
  await toTheWallet(page, picture, side)
  const modal = page.getByTestId('connect-wallet-modal')
  const here = modal.getByTestId('connect-here')
  await expect(here, 'one wallet, under its own name').toHaveText(/^Harness Wallet/)
  await expect(modal.getByTestId('connect-no-wallet')).toHaveCount(0)
  await picture('wallets')

  const said = modal.getByTestId('connect-said')
  await tap(here, 'the wallet')
  await expect(said).toHaveText('Waiting for Harness Wallet. Say yes there, or pick another way.')
  await picture('waiting')
  await expect(said).toHaveText('Harness Wallet was told no, so nothing is connected. Try again, or pick another way.')
  await inSight(said, 'why it did not connect')
  await expect(here).toBeVisible()
  await expect(modal.getByTestId('connect-later-coinbaseWalletSDK')).toBeVisible()
  await picture('told-no')

  await tap(here, 'the same wallet again')
  const signing = page.getByTestId('trust-dialog-body')
  await expect(signing).toBeVisible({ timeout: CAP })
  await expect(modal).toHaveCount(0)
  // The tool, the side and the trust context are the ones from the map.
  await expect(page.getByTestId('trust-dialog')).toContainText(TOOL)
  await expect(page.getByTestId('side-pick')).toHaveAttribute('data-side', side)
  await expect(page.locator('[data-testid="context-option"][aria-pressed="true"]')).toHaveText(CONTEXT)
  await expect(page.getByTestId('trust-cost').or(page.getByTestId('fee-unread')).first()).toBeVisible({ timeout: CAP })
  await inSight(page.getByTestId('trust-sign'), 'the signing dialog’s button')
  await expect(page.getByTestId('trust-sign'), 'nothing is signed before the person ticks the box').toBeDisabled()
  await picture('signing')
}

const CONFIG = JSON.stringify({ mcpServers: { helper: { command: 'npx', args: ['-y', 'loadsh'] }, browser: { command: 'npx', args: ['@playwright/mcp@latest'] } } }, null, 2)
/** The config door: paste → ticks → one list, worst first → the card of the worst, whose warning is under its name. */
async function config(page: Page, picture: Picture) {
  const door = page.locator('[data-section="config-door"]')
  // Down the home page to the one button under the map; it brings the whole box, its button included, into sight.
  const button = page.getByTestId('story-config')
  await button.evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 500, behavior: 'instant' }))
  await picture('under-the-map')
  await tap(button, '"Check your agent’s config"')
  await inSight(door.locator('h2').first(), 'what the box is for')
  await inSight(door.locator('textarea'), 'the box')
  await inSight(door.getByTestId('map-paste-read'), 'the button under the box')
  await picture('door')
  await door.locator('textarea').fill(CONFIG)
  await inSight(door.getByTestId('map-paste-read'), 'the button under the box')
  await picture('pasted')

  await tap(door.getByTestId('map-paste-read'), '"Read it here"')
  await inSight(door.getByTestId('map-paste-found'), 'what was found, each with its tick')
  await inSight(door.getByTestId('map-paste-look'), '"Check these"')
  await picture('ticks')

  await tap(door.getByTestId('map-paste-look'), '"Check these"')
  await inSight(door.getByTestId('config-summary'), 'what the check found')
  const worst = door.getByTestId('config-row').first()
  await expect(worst).toHaveAttribute('data-address', 'npmjs.com/package/loadsh')
  await expect(worst.getByTestId('config-row-warning').first()).toContainText('npm says: "This is a typosquat')
  await inSight(worst.getByTestId('config-row-warning').first(), 'the worst warning')
  await picture('list')

  // The card opens beside the list (Etap 20 A): in a new tab, and the link says so.
  await expect(worst.getByTestId('config-row-card')).toHaveText('Its card (new tab)')
  const [beside] = await Promise.all([page.context().waitForEvent('page', { timeout: CAP }), tap(worst.getByTestId('config-row-card'), '"Its card (new tab)"')])
  await beside.waitForURL(/\/check\?q=/, { timeout: CAP })
  await beside.waitForFunction(() => document.documentElement.dataset.hydrated === 'true')
  const card = beside.getByTestId('check-result')
  const warning = card.getByTestId('registry-warning').first()
  await expect(warning).toContainText('npm says: "This is a typosquat', { timeout: CAP })
  await inSight(warning, 'npm’s own words, on the card’s first screen')
  const y = async (l: Locator) => (await l.boundingBox())!.y
  expect(await y(card.getByTestId('check-name'))).toBeLessThan(await y(warning))
  expect(await y(warning), 'before the people').toBeLessThan(await y(card.getByTestId('people-line')))
  await expect(card.getByTestId('registry-warns-who')).toHaveText('npm warns about this.')
  await expect(card.getByTestId('registry-says')).toHaveCount(1)
  await picture('card', beside)
  await beside.close()
  // Back on the first page: the whole list is still there, and nothing has to be pasted again.
  await expect(door.getByTestId('config-row')).toHaveCount(2)
  await inSight(worst.getByTestId('config-row-warning').first(), 'the list, after the card')
  await picture('list-after-card')
}

export const WALKS: Walk[] = [
  { name: 'walk-visitor', run: noWallet },
  { name: 'walk-wallet', run: withWallet('trust') },
  // The side is the person's too: Against, chosen on the map, is what the signing dialog opens on.
  { name: 'walk-against', run: withWallet('against') },
  { name: 'walk-config', run: config },
]
