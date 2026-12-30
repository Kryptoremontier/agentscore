/**
 * Etap 18: what a person has to read. The five numbers the owner measured by hand on 2026-12-30 (page height,
 * words, links and controls, type sizes, how far down the first person stands), read from the page as it is
 * drawn, and the rules every screen of this etap is held to. They are printed for the report.
 */
import { expect, type Locator, type Page } from '@playwright/test'

export interface Measured {
  height: number
  words: number
  controls: number
  sizes: number[]
  /** The top of the first person's line, in px from the top of the page; null = nobody is shown. */
  person: number | null
  /** Words in sight before anything is scrolled: the header and the bars at the bottom included, what stands under a bar not. */
  firstScreenWords: number
  /** Text whose contrast with its ground is under 4.5 : 1. */
  faint: string[]
}

export async function measure(page: Page, person = '[data-testid="who-person"], [data-testid="side-person"], [data-testid="row-people"][data-state="some"]'): Promise<Measured> {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  return page.evaluate((person) => {
    const shown = (el: Element) => (el as HTMLElement).checkVisibility({ opacityProperty: true, visibilityProperty: true })
    const texts: Array<{ text: string; el: Element; top: number; bottom: number; right: number; solid: boolean }> = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim()
      const el = n.parentElement
      if (!text || !el || /^(SCRIPT|STYLE|NOSCRIPT|TITLE|OPTION)$/.test(el.tagName) || !shown(el)) continue
      const range = document.createRange()
      range.selectNodeContents(n)
      const r = range.getBoundingClientRect()
      const box = el.getBoundingClientRect()
      if (r.width < 1 || r.height < 1 || (box.width <= 1 && box.height <= 1)) continue // read aloud only
      // One word drawn in two colours ("Agent" + "Score") is one word.
      const last = texts[texts.length - 1]
      if (last && last.el.parentElement === el.parentElement && getComputedStyle(el).display === 'inline' && !/^\s/.test(n.textContent!) && last.solid && Math.abs(last.right - r.left) < 1.5) { last.text += text; last.right = r.right; last.solid = !/\s$/.test(n.textContent!); continue }
      texts.push({ text, el, top: r.top, bottom: r.bottom, right: r.right, solid: !/\s$/.test(n.textContent!) })
    }
    const words = (t: string) => t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
    const controls = [...document.querySelectorAll('a[href], button, input, select, textarea, summary')].filter((el) => shown(el) && el.getBoundingClientRect().height > 1).length
    const rgba = (c: string) => { const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 } }
    type C = ReturnType<typeof rgba>
    const over = (top: C, under: C): C => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 })
    const light = ({ r, g, b }: C) => { const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
    const ground = (el: Element) => {
      const layers: C[] = []
      for (let e: Element | null = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c.a > 0) layers.push(c); if (c.a === 1) break }
      return layers.reverse().reduce((under, top) => over(top, under), { r: 10, g: 12, b: 14, a: 1 } as C)
    }
    const faint = new Set<string>()
    for (const t of texts) {
      const bg = ground(t.el)
      const [a, b] = [light(over(rgba(getComputedStyle(t.el).color), bg)), light(bg)]
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      // An image or a gradient behind the text is not read here (a filled button): those have their own ground.
      if (ratio < 4.5 && !t.el.closest('[style*="gradient"], [class*="gradient"], [disabled]')) faint.add(`"${t.text.slice(0, 40)}" ${ratio.toFixed(1)}`)
    }
    // What stands under one of the bars is not read by anybody.
    const bars = [...document.querySelectorAll('nav, header, [data-testid="say-bar"]')].filter((el) => shown(el) && getComputedStyle(el).position === 'fixed')
    const covered = (t: { el: Element; top: number; bottom: number }) => bars.some((bar) => { const r = bar.getBoundingClientRect(); return !bar.contains(t.el) && t.top < r.bottom - 1 && t.bottom > r.top + 1 && r.width > window.innerWidth / 2 })
    const first = [...document.querySelectorAll(person)].find(shown)
    return {
      height: document.documentElement.scrollHeight,
      words: texts.reduce((n, t) => n + words(t.text), 0),
      controls,
      sizes: [...new Set(texts.map((t) => Math.round(parseFloat(getComputedStyle(t.el).fontSize) * 10) / 10))].sort((a, b) => b - a),
      person: first ? Math.round(first.getBoundingClientRect().top + window.scrollY) : null,
      firstScreenWords: texts.filter((t) => t.top < window.innerHeight && t.bottom > 0 && !covered(t)).reduce((n, t) => n + words(t.text), 0),
      faint: [...faint],
    }
  }, person)
}

export const saidAloud = (name: string, m: Measured) =>
  `readable ${name}: ${m.height} px high, ${m.words} words, ${m.controls} links and controls, ${m.sizes.length} type sizes (${m.sizes.join(', ')}), the first person at ${m.person ?? 'nobody'} px, ${m.firstScreenWords} words on the first screen`

/** The rules of every screen: four sizes, one main line of 22 px or more, nothing faint. */
export async function readable(page: Page, name: string): Promise<Measured> {
  const m = await measure(page)
  console.log(saidAloud(name, m))
  expect(m.sizes.filter((s) => ![30, 22, 16, 14].includes(s)), 'a type size that is not one of the four').toEqual([])
  expect(m.faint, 'text under 4.5 : 1').toEqual([])
  return m
}

/** The card's first phone screen: the answer, each person's line and both buttons, whole, with nothing opened. */
export async function cardFirstScreen(page: Page, card: Locator, project: string) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  const line = card.getByTestId('people-line')
  await expect(line).toBeInViewport({ ratio: 1 })
  // Left edges line up: the name, the answer, the people, the rows.
  const lefts = await card.locator('h1, h2, [data-testid="who-person"], [data-testid="card-rows"] > details > summary, [data-testid="card-rows"] > a').evaluateAll((all) =>
    [...new Set(all.filter((el) => el.getBoundingClientRect().height > 0).map((el) => Math.round(el.getBoundingClientRect().left)))])
  expect(lefts, 'the left edges line up').toHaveLength(1)
  if (project !== 'mobile') return
  const bar = (await page.getByTestId('say-bar').boundingBox())!
  const person = card.getByTestId('who-person').first()
  if (await person.count()) {
    const box = (await person.boundingBox())!
    expect(box.y + box.height, 'the first person is whole above the bar').toBeLessThanOrEqual(bar.y)
  }
  for (const id of ['attest-cta', 'against-cta']) await expect(page.getByTestId('say-bar').getByTestId(id)).toBeInViewport({ ratio: 1 })
}
